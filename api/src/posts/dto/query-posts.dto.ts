import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { IsNotLessThanField } from '../../common/is-not-less-than-field.validator';
import { MAX_PRICE } from './create-post.dto';

export const POST_SORT_FIELDS = ['createdAt', 'price'] as const;
export const SORT_ORDERS = ['ASC', 'DESC'] as const;
export const MAX_PAGE = 10_000;

export class QueryPostsDto {
  @ApiPropertyOptional({ minimum: 1, maximum: MAX_PAGE, default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_PAGE)
  page: number = 1;

  @ApiPropertyOptional({ minimum: 1, maximum: 50, default: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit: number = 20;

  @ApiPropertyOptional({ maxLength: 100, description: 'Tim trong tieu de' })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MaxLength(100)
  q?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  categoryId?: string;

  @ApiPropertyOptional({ minimum: 0, maximum: MAX_PRICE })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(MAX_PRICE)
  minPrice?: number;

  @ApiPropertyOptional({
    minimum: 0,
    maximum: MAX_PRICE,
    description: 'Phai lon hon hoac bang minPrice',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(MAX_PRICE)
  @IsNotLessThanField('minPrice')
  maxPrice?: number;

  @ApiPropertyOptional({ enum: POST_SORT_FIELDS, default: 'createdAt' })
  @IsOptional()
  @IsIn(POST_SORT_FIELDS)
  sortBy: (typeof POST_SORT_FIELDS)[number] = 'createdAt';

  @ApiPropertyOptional({ enum: SORT_ORDERS, default: 'DESC' })
  @IsOptional()
  @IsIn(SORT_ORDERS)
  order: (typeof SORT_ORDERS)[number] = 'DESC';
}
