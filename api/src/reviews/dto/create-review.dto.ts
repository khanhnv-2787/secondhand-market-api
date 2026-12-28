import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export const REVIEW_COMMENT_MAX_LENGTH = 500;

export class CreateReviewDto {
  @ApiProperty({
    format: 'uuid',
    example: '9c1d2e3f-4a5b-4c6d-8e7f-0a1b2c3d4e5f',
  })
  @IsUUID()
  orderId!: string;

  @ApiProperty({ minimum: 1, maximum: 5, example: 5 })
  @IsInt()
  @Min(1)
  @Max(5)
  stars!: number;

  @ApiPropertyOptional({
    maxLength: REVIEW_COMMENT_MAX_LENGTH,
    example: 'Hang dung mo ta, giao nhanh',
  })
  @IsOptional()
  @IsString()
  @MaxLength(REVIEW_COMMENT_MAX_LENGTH)
  comment?: string;
}
