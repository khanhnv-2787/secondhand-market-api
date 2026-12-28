import { HttpStatus, Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { AppError } from '../common/app-error';
import { ErrorCode } from '../common/error-codes';
import { Post } from '../posts/post.entity';
import { notOrderParty, orderNotFound } from './order-errors';
import { Order } from './order.entity';
import { OrderStatusHistory } from './order-status-history.entity';
import {
  ORDER_ACTORS,
  ORDER_TRANSITIONS,
  OrderAction,
} from './order-transitions';

@Injectable()
export class OrderTransitionsService {
  constructor(private readonly dataSource: DataSource) {}

  transition(
    orderId: string,
    userId: string,
    action: OrderAction,
  ): Promise<Order> {
    return this.dataSource.transaction(async (manager) => {
      const found = await manager.findOneBy(Order, { id: orderId });
      if (!found) throw orderNotFound();
      const post = await manager.findOneOrFail(Post, {
        where: { id: found.postId },
        withDeleted: true,
        lock: { mode: 'pessimistic_write' },
      });
      const order = await manager.findOneOrFail(Order, {
        where: { id: orderId },
        lock: { mode: 'pessimistic_write' },
      });

      if (!canAct(action, userId, post.sellerId, order.buyerId)) {
        throw notOrderParty(`Bạn không được ${action} đơn này`);
      }
      const rule = ORDER_TRANSITIONS[action];
      if (!rule.from.includes(order.status)) {
        throw new AppError(
          ErrorCode.QT4_INVALID_TRANSITION,
          `Không thể ${action} đơn đang ở ${order.status} (QT4)`,
          HttpStatus.CONFLICT,
        );
      }

      const fromStatus = order.status;
      order.status = rule.to;
      await manager.save(order);
      await manager.insert(OrderStatusHistory, {
        orderId,
        fromStatus,
        toStatus: rule.to,
        actorId: userId,
      });
      if (rule.postStatus) {
        post.status = rule.postStatus;
        await manager.save(post);
      }
      return order;
    });
  }
}

function canAct(
  action: OrderAction,
  userId: string,
  sellerId: string,
  buyerId: string,
): boolean {
  const party = ORDER_ACTORS[action];
  const isSeller = userId === sellerId;
  const isBuyer = userId === buyerId;
  if (party === 'seller') return isSeller;
  if (party === 'buyer') return isBuyer;
  return isSeller || isBuyer;
}
