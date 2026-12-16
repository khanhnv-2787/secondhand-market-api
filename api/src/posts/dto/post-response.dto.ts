import { ApiProperty } from '@nestjs/swagger';
import { Post } from '../post.entity';
import { PostStatus } from '../post-status.enum';

export class PostResponseDto {
  @ApiProperty({ example: '3b9d6c1e-8f2a-4e5b-9c7d-0a1b2c3d4e5f' })
  id!: string;

  @ApiProperty({ example: 'Xe dap cu' })
  title!: string;

  @ApiProperty({ example: 'Con tot, it su dung', nullable: true })
  description!: string | null;

  @ApiProperty({ example: 1500000 })
  price!: number;

  @ApiProperty({ enum: PostStatus, example: PostStatus.Available })
  status!: PostStatus;

  @ApiProperty({ example: '7f1c0b9e-2a4d-4c1e-9b3a-1d2e3f4a5b6c' })
  sellerId!: string;

  @ApiProperty({ example: '1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d' })
  categoryId!: string;

  @ApiProperty({ example: '2026-12-16T03:00:00.000Z' })
  createdAt!: Date;

  static fromEntity(post: Post): PostResponseDto {
    return {
      id: post.id,
      title: post.title,
      description: post.description,
      price: Number(post.price),
      status: post.status,
      sellerId: post.sellerId,
      categoryId: post.categoryId,
      createdAt: post.createdAt,
    };
  }
}
