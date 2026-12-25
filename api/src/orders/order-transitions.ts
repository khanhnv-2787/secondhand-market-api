import { PostStatus } from '../posts/post-status.enum';
import { OrderStatus } from './order-status.enum';

export const ORDER_ACTIONS = ['confirm', 'complete', 'cancel'] as const;

export type OrderAction = (typeof ORDER_ACTIONS)[number];

export const ORDER_TRANSITIONS: Record<
  OrderAction,
  { from: OrderStatus[]; to: OrderStatus; postStatus?: PostStatus }
> = {
  confirm: { from: [OrderStatus.Pending], to: OrderStatus.Confirmed },
  complete: {
    from: [OrderStatus.Confirmed],
    to: OrderStatus.Completed,
    postStatus: PostStatus.Sold,
  },
  cancel: {
    from: [OrderStatus.Pending, OrderStatus.Confirmed],
    to: OrderStatus.Cancelled,
    postStatus: PostStatus.Available,
  },
};

export type OrderParty = 'seller' | 'buyer' | 'both';

export const ORDER_ACTORS: Record<OrderAction, OrderParty> = {
  confirm: 'seller',
  complete: 'buyer',
  cancel: 'both',
};
