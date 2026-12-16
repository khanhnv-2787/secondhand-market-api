import {
  CanActivate,
  ExecutionContext,
  HttpStatus,
  Injectable,
  ParseUUIDPipe,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AppError } from '../common/app-error';
import { ErrorCode } from '../common/error-codes';
import { UserRole } from '../users/user-role.enum';
import {
  POST_POLICY_KEY,
  PostPolicy,
  type PostRequest,
} from './post-policy.decorator';
import { PostsService } from './posts.service';

const DENIED_MESSAGE: Record<PostPolicy, string> = {
  [PostPolicy.Owner]: 'Chỉ chủ tin mới sửa được tin này',
  [PostPolicy.OwnerOrAdmin]:
    'Chỉ chủ tin hoặc quản trị viên mới xoá được tin này',
};

@Injectable()
export class PostPolicyGuard implements CanActivate {
  private readonly uuidPipe = new ParseUUIDPipe();

  constructor(
    private readonly reflector: Reflector,
    private readonly posts: PostsService,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const policy = this.reflector.getAllAndOverride<PostPolicy>(
      POST_POLICY_KEY,
      [ctx.getHandler(), ctx.getClass()],
    );
    if (!policy) return true;

    const req = ctx.switchToHttp().getRequest<PostRequest>();
    const id = await this.uuidPipe.transform(req.params.id, {
      type: 'param',
      data: 'id',
    });
    const post = await this.posts.findOne(id as string);
    req.post = post;

    const isOwner = post.sellerId === req.user.id;
    const isAdmin = req.user.role === UserRole.Admin;
    const ok = policy === PostPolicy.Owner ? isOwner : isOwner || isAdmin;
    if (!ok) {
      throw new AppError(
        ErrorCode.NOT_POST_OWNER,
        DENIED_MESSAGE[policy],
        HttpStatus.FORBIDDEN,
      );
    }
    return true;
  }
}
