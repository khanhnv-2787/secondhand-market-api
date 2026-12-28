import { EntityManager } from 'typeorm';
import { User } from '../users/user.entity';
import { Review } from './review.entity';

/** Tính lại từ nguồn: luôn đúng, kể cả khi đánh giá bị xoá hay sửa. */
export async function recomputeRating(
  m: EntityManager,
  userId: string,
): Promise<void> {
  const row = await m
    .createQueryBuilder(Review, 'r')
    .select('COALESCE(AVG(r.rating), 0)', 'avg')
    .addSelect('COUNT(*)::int', 'count')
    .where('r.revieweeId = :userId', { userId })
    .getRawOne<{ avg: string; count: number }>();
  await m.update(
    User,
    { id: userId },
    { rating: Number(row?.avg).toFixed(1), reviewCount: row?.count ?? 0 },
  );
}

/** Cộng dồn: chi phí cố định, nhưng sai số làm tròn và dữ liệu bị xoá không được sửa. */
export function addToAverage(
  rating: string,
  count: number,
  stars: number,
): { rating: string; count: number } {
  return {
    rating: ((Number(rating) * count + stars) / (count + 1)).toFixed(1),
    count: count + 1,
  };
}
