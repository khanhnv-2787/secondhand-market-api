import {
  createParamDecorator,
  ExecutionContext,
  SetMetadata,
} from '@nestjs/common';
import type { AuthenticatedRequest } from '../auth/jwt-auth.guard';
import { Post } from './post.entity';

export enum PostPolicy {
  Owner = 'owner',
  OwnerOrAdmin = 'ownerOrAdmin',
}

export const POST_POLICY_KEY = 'postPolicy';

export type PostRequest = AuthenticatedRequest & { post: Post };

export const RequirePostPolicy = (policy: PostPolicy) =>
  SetMetadata(POST_POLICY_KEY, policy);

export const LoadedPost = createParamDecorator(
  (_: unknown, ctx: ExecutionContext) =>
    ctx.switchToHttp().getRequest<PostRequest>().post,
);
