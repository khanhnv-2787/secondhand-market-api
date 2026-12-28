import { HttpStatus, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, IsNull, Repository } from 'typeorm';
import { RefreshToken } from '../auth/refresh-token.entity';
import { AppError } from '../common/app-error';
import { ErrorCode } from '../common/error-codes';
import { Post } from '../posts/post.entity';
import { User } from '../users/user.entity';

@Injectable()
export class AdminService {
  constructor(
    @InjectRepository(Post) private readonly posts: Repository<Post>,
    @InjectRepository(User) private readonly users: Repository<User>,
    private readonly dataSource: DataSource,
  ) {}

  async findPost(id: string): Promise<Post> {
    const post = await this.posts.findOne({ where: { id }, withDeleted: true });
    if (!post) throw postNotFound();
    return post;
  }

  async removePost(id: string): Promise<void> {
    if (!(await this.posts.existsBy({ id }))) throw postNotFound();
    await this.posts.softDelete({ id });
  }

  async lockUser(id: string): Promise<User & { lockedAt: Date }> {
    const user = await this.users.findOneBy({ id });
    if (!user) {
      throw new AppError(
        ErrorCode.USER_NOT_FOUND,
        'Không tìm thấy người dùng',
        HttpStatus.NOT_FOUND,
      );
    }
    await this.dataSource.transaction(async (m) => {
      if (!user.lockedAt) {
        await m.update(User, { id }, { lockedAt: () => 'now()' });
      }
      await m.update(
        RefreshToken,
        { userId: id, revokedAt: IsNull() },
        { revokedAt: () => 'now()' },
      );
    });
    return (await this.users.findOneByOrFail({ id })) as User & {
      lockedAt: Date;
    };
  }
}

function postNotFound(): AppError {
  return new AppError(
    ErrorCode.POST_NOT_FOUND,
    'Không tìm thấy tin đăng',
    HttpStatus.NOT_FOUND,
  );
}
