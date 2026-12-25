export enum OrderStatus {
  Pending = 'pending',
  Confirmed = 'confirmed',
  Completed = 'completed',
  Cancelled = 'cancelled',
}

export const ACTIVE_ORDER_STATUSES = [
  OrderStatus.Pending,
  OrderStatus.Confirmed,
];
