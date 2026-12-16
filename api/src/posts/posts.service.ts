import { HttpStatus, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AppError } from '../common/app-error';
import { Category } from '../categories/category.entity';
import { CreatePostDto } from './dto/create-post.dto';
import { Post } from './post.entity';
import { PostStatus } from './post-status.enum';

@Injectable()
export class PostsService {
  constructor(
    @InjectRepository(Post)
    private readonly posts: Repository<Post>,
    @InjectRepository(Category)
    private readonly categories: Repository<Category>,
  ) {}

  findAll(): Promise<Post[]> {
    return this.posts.find({ order: { createdAt: 'DESC' } });
  }

  async findOne(id: string): Promise<Post> {
    const post = await this.posts.findOneBy({ id });
    if (!post) {
      throw new AppError(
        'POST_NOT_FOUND',
        'Không tìm thấy tin đăng',
        HttpStatus.NOT_FOUND,
      );
    }
    return post;
  }

  async create(dto: CreatePostDto, sellerId: string): Promise<Post> {
    if (!(await this.categories.existsBy({ id: dto.categoryId }))) {
      throw new AppError('CATEGORY_NOT_FOUND', 'Danh mục không tồn tại');
    }
    return this.posts.save(
      this.posts.create({
        title: dto.title,
        description: dto.description ?? null,
        price: String(dto.price),
        categoryId: dto.categoryId,
        sellerId,
        status: PostStatus.Available,
      }),
    );
  }
}
