import { ApiProperty } from '@nestjs/swagger';
import { Order } from '../order.entity';
import { OrderStatus } from '../order-status.enum';

export class OrderResponseDto {
  @ApiProperty({ example: '9c1d2e3f-4a5b-4c6d-8e7f-0a1b2c3d4e5f' })
  id!: string;

  @ApiProperty({ example: '3b9d6c1e-8f2a-4e5b-9c7d-0a1b2c3d4e5f' })
  postId!: string;

  @ApiProperty({ example: '7f1c0b9e-2a4d-4c1e-9b3a-1d2e3f4a5b6c' })
  buyerId!: string;

  @ApiProperty({ example: 1500000, description: 'Gia tin tai thoi diem mua' })
  amount!: number;

  @ApiProperty({ enum: OrderStatus, example: OrderStatus.Pending })
  status!: OrderStatus;

  @ApiProperty({ example: '2026-12-23T03:00:00.000Z' })
  createdAt!: Date;

  static fromEntity(order: Order): OrderResponseDto {
    return {
      id: order.id,
      postId: order.postId,
      buyerId: order.buyerId,
      amount: Number(order.amount),
      status: order.status,
      createdAt: order.createdAt,
    };
  }
}
