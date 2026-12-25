import { ApiProperty } from '@nestjs/swagger';
import { OrderStatus } from '../order-status.enum';
import { OrderStatusHistory } from '../order-status-history.entity';

export class OrderStatusHistoryResponseDto {
  @ApiProperty({ example: '5e2a7c1d-3b4f-4a6e-9d8c-1f2e3d4c5b6a' })
  id!: string;

  @ApiProperty({ enum: OrderStatus, example: OrderStatus.Pending })
  fromStatus!: OrderStatus;

  @ApiProperty({ enum: OrderStatus, example: OrderStatus.Confirmed })
  toStatus!: OrderStatus;

  @ApiProperty({
    example: '7f1c0b9e-2a4d-4c1e-9b3a-1d2e3f4a5b6c',
    description: 'Dinh danh nguoi thuc hien',
  })
  actorId!: string;

  @ApiProperty({ example: '2026-12-23T03:00:00.000Z' })
  createdAt!: Date;

  static fromEntity(row: OrderStatusHistory): OrderStatusHistoryResponseDto {
    return {
      id: row.id,
      fromStatus: row.fromStatus,
      toStatus: row.toStatus,
      actorId: row.actorId,
      createdAt: row.createdAt,
    };
  }
}
