import {
  Column,
  CreateDateColumn,
  DeleteDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { User } from '../users/user.entity';
import { Category } from '../categories/category.entity';
import { Order } from '../orders/order.entity';
import { PostStatus } from './post-status.enum';

@Entity('posts')
@Index('idx_posts_created_at_id', ['createdAt', 'id'])
@Index('idx_posts_category_created_at_id', ['categoryId', 'createdAt', 'id'])
export class Post {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 200 })
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Index('idx_posts_price')
  @Column({ type: 'numeric', precision: 12, scale: 0 })
  price: string;

  @Column({ type: 'enum', enum: PostStatus, enumName: 'post_status' })
  status: PostStatus;

  @Column({ name: 'seller_id', type: 'uuid' })
  sellerId: string;

  @ManyToOne(() => User, (user) => user.posts)
  @JoinColumn({ name: 'seller_id' })
  seller: User;

  @Column({ name: 'category_id', type: 'uuid' })
  categoryId: string;

  @ManyToOne(() => Category, (category) => category.posts)
  @JoinColumn({ name: 'category_id' })
  category: Category;

  @OneToMany(() => Order, (order) => order.post)
  orders: Order[];

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @DeleteDateColumn({ name: 'deleted_at', type: 'timestamptz' })
  deletedAt: Date | null;
}
