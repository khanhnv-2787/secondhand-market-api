import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { User } from '../users/user.entity';
import { Post } from '../posts/post.entity';
import { OrderStatus } from './order-status.enum';

@Entity('orders')
@Index('idx_orders_buyer_created_at_id', ['buyerId', 'createdAt', 'id'])
@Index('uq_orders_active_post', ['postId'], {
  unique: true,
  where: `"status" IN ('pending', 'confirmed')`,
})
@Index('uq_orders_buyer_idempotency_key', ['buyerId', 'idempotencyKey'], {
  unique: true,
})
export class Order {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'buyer_id', type: 'uuid' })
  buyerId: string;

  @ManyToOne(() => User, (user) => user.orders)
  @JoinColumn({ name: 'buyer_id' })
  buyer: User;

  @Column({ name: 'post_id', type: 'uuid' })
  postId: string;

  @ManyToOne(() => Post, (post) => post.orders)
  @JoinColumn({ name: 'post_id' })
  post: Post;

  @Column({ type: 'numeric', precision: 12, scale: 0 })
  amount: string;

  @Column({
    type: 'enum',
    enum: OrderStatus,
    enumName: 'order_status',
    default: OrderStatus.Pending,
  })
  status: OrderStatus;

  @Column({
    name: 'idempotency_key',
    type: 'varchar',
    length: 100,
    nullable: true,
  })
  idempotencyKey: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
