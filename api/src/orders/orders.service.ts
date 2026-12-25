import { HttpStatus, Injectable } from '@nestjs/common';
import { DataSource, In, QueryFailedError } from 'typeorm';
import { AppError } from '../common/app-error';
import { ErrorCode } from '../common/error-codes';
import { Paginated } from '../common/paginated-result';
import { PaginationQueryDto } from '../common/pagination-query.dto';
import { Post } from '../posts/post.entity';
import { PostStatus } from '../posts/post-status.enum';
import { notOrderParty, orderNotFound } from './order-errors';
import { Order } from './order.entity';
import { OrderStatusHistory } from './order-status-history.entity';
import { ACTIVE_ORDER_STATUSES, OrderStatus } from './order-status.enum';

@Injectable()
export class OrdersService {
  constructor(private readonly dataSource: DataSource) {}

  async findMine(
    buyerId: string,
    q: PaginationQueryDto,
  ): Promise<Paginated<Order>> {
    const [items, total] = await this.dataSource
      .getRepository(Order)
      .findAndCount({
        where: { buyerId },
        order: { createdAt: 'DESC', id: 'DESC' },
        skip: (q.page - 1) * q.limit,
        take: q.limit,
      });
    return Paginated.of(items, total, q);
  }

  async findOneForParty(orderId: string, userId: string): Promise<Order> {
    const order = await this.dataSource.getRepository(Order).findOne({
      where: { id: orderId },
      relations: { post: true },
    });
    if (!order) throw orderNotFound();
    if (userId !== order.buyerId && userId !== order.post.sellerId) {
      throw notOrderParty('Bạn không được xem đơn này');
    }
    return order;
  }

  async findHistoryForParty(
    orderId: string,
    userId: string,
  ): Promise<OrderStatusHistory[]> {
    await this.findOneForParty(orderId, userId);
    return this.dataSource.getRepository(OrderStatusHistory).find({
      where: { orderId },
      order: { createdAt: 'ASC', id: 'ASC' },
    });
  }

  async place(
    postId: string,
    buyerId: string,
    idempotencyKey?: string,
  ): Promise<Order> {
    try {
      return await this.reserve(postId, buyerId, idempotencyKey);
    } catch (err) {
      if (isUniqueViolation(err, ACTIVE_ORDER_INDEX)) {
        throw activeOrderExists();
      }
      if (idempotencyKey && isUniqueViolation(err, IDEMPOTENCY_INDEX)) {
        const existing = await this.dataSource.manager.findOneByOrFail(Order, {
          buyerId,
          idempotencyKey,
        });
        return replayFor(existing, postId);
      }
      throw err;
    }
  }

  private reserve(
    postId: string,
    buyerId: string,
    idempotencyKey?: string,
  ): Promise<Order> {
    return this.dataSource.transaction(async (manager) => {
      const post = await manager.findOne(Post, {
        where: { id: postId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!post) {
        throw new AppError(
          ErrorCode.POST_NOT_FOUND,
          'Không tìm thấy tin đăng',
          HttpStatus.BAD_REQUEST,
        );
      }
      if (idempotencyKey) {
        const existing = await manager.findOneBy(Order, {
          buyerId,
          idempotencyKey,
        });
        if (existing) return replayFor(existing, postId);
      }
      if (post.sellerId === buyerId) {
        throw new AppError(
          ErrorCode.QT1_SELF_PURCHASE,
          'Không tự mua đồ của mình (QT1)',
          HttpStatus.BAD_REQUEST,
        );
      }
      if (post.status !== PostStatus.Available) {
        throw new AppError(
          ErrorCode.QT2_NOT_AVAILABLE,
          'Tin không còn ở trạng thái available (QT2)',
          HttpStatus.CONFLICT,
        );
      }
      const hasActiveOrder = await manager.existsBy(Order, {
        postId,
        status: In(ACTIVE_ORDER_STATUSES),
      });
      if (hasActiveOrder) throw activeOrderExists();

      const order = await manager.save(
        manager.create(Order, {
          postId,
          buyerId,
          amount: post.price,
          status: OrderStatus.Pending,
          idempotencyKey: idempotencyKey ?? null,
        }),
      );
      post.status = PostStatus.Reserved;
      await manager.save(post);
      return order;
    });
  }
}

const UNIQUE_VIOLATION = '23505';
const ACTIVE_ORDER_INDEX = 'uq_orders_active_post';
const IDEMPOTENCY_INDEX = 'uq_orders_buyer_idempotency_key';

function isUniqueViolation(err: unknown, constraint: string): boolean {
  if (!(err instanceof QueryFailedError)) return false;
  const driverError = err.driverError as { code?: string; constraint?: string };
  return (
    driverError.code === UNIQUE_VIOLATION &&
    driverError.constraint === constraint
  );
}

/** Cùng khoá chỉ được trả lại đơn cũ khi yêu cầu vẫn là cho đúng tin đó. */
function replayFor(existing: Order, postId: string): Order {
  if (existing.postId !== postId) {
    throw new AppError(
      ErrorCode.IDEMPOTENCY_KEY_REUSED,
      'Idempotency-Key đã dùng cho một tin khác',
      HttpStatus.UNPROCESSABLE_ENTITY,
    );
  }
  return existing;
}

function activeOrderExists(): AppError {
  return new AppError(
    ErrorCode.QT3_ORDER_EXISTS,
    'Tin đã có đơn đang hoạt động (QT3)',
    HttpStatus.CONFLICT,
  );
}
