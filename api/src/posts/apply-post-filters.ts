import { SelectQueryBuilder } from 'typeorm';
import { QueryPostsDto } from './dto/query-posts.dto';
import { Post } from './post.entity';

export function applyPostFilters(
  qb: SelectQueryBuilder<Post>,
  q: Partial<QueryPostsDto>,
): SelectQueryBuilder<Post> {
  if (q.categoryId) {
    qb.andWhere('post.categoryId = :cid', { cid: q.categoryId });
  }
  if (q.minPrice !== undefined) {
    qb.andWhere('post.price >= :min', { min: q.minPrice });
  }
  if (q.maxPrice !== undefined) {
    qb.andWhere('post.price <= :max', { max: q.maxPrice });
  }
  return qb;
}
