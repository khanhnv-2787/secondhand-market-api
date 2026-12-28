import { ApiProperty } from '@nestjs/swagger';
import { Review } from '../review.entity';

export class ReviewResponseDto {
  @ApiProperty({ example: '5e6f7a8b-9c0d-4e1f-8a2b-3c4d5e6f7a8b' })
  id!: string;

  @ApiProperty({ example: '9c1d2e3f-4a5b-4c6d-8e7f-0a1b2c3d4e5f' })
  orderId!: string;

  @ApiProperty({ example: '7f1c0b9e-2a4d-4c1e-9b3a-1d2e3f4a5b6c' })
  reviewerId!: string;

  @ApiProperty({
    example: '2b3c4d5e-6f7a-4b8c-9d0e-1f2a3b4c5d6e',
    description: 'Nguoi ban cua tin, server tu suy ra',
  })
  revieweeId!: string;

  @ApiProperty({ minimum: 1, maximum: 5, example: 5 })
  stars!: number;

  @ApiProperty({ type: String, nullable: true, example: 'Hang dung mo ta' })
  comment!: string | null;

  @ApiProperty({ example: '2026-12-28T03:00:00.000Z' })
  createdAt!: Date;

  static fromEntity(review: Review): ReviewResponseDto {
    return {
      id: review.id,
      orderId: review.orderId,
      reviewerId: review.reviewerId,
      revieweeId: review.revieweeId,
      stars: review.rating,
      comment: review.comment,
      createdAt: review.createdAt,
    };
  }
}
