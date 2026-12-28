import { HttpStatus, Injectable } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { AppError } from '../common/app-error';
import { ErrorCode } from '../common/error-codes';
import { Paginated } from '../common/paginated-result';
import { PaginationQueryDto } from '../common/pagination-query.dto';
import { isUniqueViolation } from '../common/is-unique-violation';
import { orderNotFound } from '../orders/order-errors';
import { Order } from '../orders/order.entity';
import { OrderStatus } from '../orders/order-status.enum';
import { User } from '../users/user.entity';
import { recomputeRating } from './reputation-score';
import { CreateReviewDto } from './dto/create-review.dto';
import { REVIEW_ORDER_UNIQUE } from './review-constraints';
import { Review } from './review.entity';

@Injectable()
export class ReviewsService {
  constructor(private readonly dataSource: DataSource) {}

  async findReceived(
    userId: string,
    q: PaginationQueryDto,
  ): Promise<Paginated<Review>> {
    if (!(await this.dataSource.getRepository(User).existsBy({ id: userId }))) {
      throw new AppError(
        ErrorCode.USER_NOT_FOUND,
        'Không tìm thấy người dùng',
        HttpStatus.NOT_FOUND,
      );
    }
    const [items, total] = await this.dataSource
      .getRepository(Review)
      .findAndCount({
        where: { revieweeId: userId },
        order: { createdAt: 'DESC', id: 'DESC' },
        skip: (q.page - 1) * q.limit,
        take: q.limit,
      });
    return Paginated.of(items, total, q);
  }

  async create(dto: CreateReviewDto, reviewerId: string): Promise<Review> {
    try {
      return await this.dataSource.transaction((m) =>
        this.createInTransaction(m, dto, reviewerId),
      );
    } catch (err) {
      if (isUniqueViolation(err, REVIEW_ORDER_UNIQUE)) throw alreadyReviewed();
      throw err;
    }
  }

  private async createInTransaction(
    m: EntityManager,
    dto: CreateReviewDto,
    reviewerId: string,
  ): Promise<Review> {
    const order = await m.findOne(Order, {
      where: { id: dto.orderId },
      relations: { post: true },
      withDeleted: true,
    });
    if (!order) throw orderNotFound();
    if (order.buyerId !== reviewerId) {
      throw new AppError(
        ErrorCode.NOT_ORDER_BUYER,
        'Chỉ người mua trong đơn này mới được đánh giá',
        HttpStatus.FORBIDDEN,
      );
    }
    if (order.status !== OrderStatus.Completed) {
      throw new AppError(
        ErrorCode.QT6_ORDER_NOT_COMPLETED,
        'Chỉ đánh giá được khi đơn đã completed (QT6)',
        HttpStatus.CONFLICT,
      );
    }

    const revieweeId = order.post.sellerId;
    await m.findOne(User, {
      where: { id: revieweeId },
      lock: { mode: 'pessimistic_write' },
    });
    if (await m.existsBy(Review, { orderId: order.id })) {
      throw alreadyReviewed();
    }
    const review = await m.save(
      m.create(Review, {
        orderId: order.id,
        reviewerId,
        revieweeId,
        rating: dto.stars,
        comment: dto.comment ?? null,
      }),
    );
    await recomputeRating(m, revieweeId);
    return review;
  }
}

function alreadyReviewed(): AppError {
  return new AppError(
    ErrorCode.QT6_ALREADY_REVIEWED,
    'Đơn này đã được đánh giá (QT6)',
    HttpStatus.CONFLICT,
  );
}
