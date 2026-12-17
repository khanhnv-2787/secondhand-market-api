import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export const MAX_PRICE = 999_999_999;

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export class CreatePostDto {
  @ApiProperty({ example: 'Xe dap cu', maxLength: 200 })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  title!: string;

  @ApiPropertyOptional({ example: 'Con tot, it su dung' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  description?: string;

  @ApiProperty({
    example: 120000,
    minimum: 1,
    maximum: MAX_PRICE,
    description: 'Gia (VND)',
  })
  @IsInt()
  @Min(1)
  @Max(MAX_PRICE)
  price!: number;

  @ApiProperty({
    format: 'uuid',
    example: '7f1c0b9e-2a4d-4c1e-9b3a-1d2e3f4a5b6c',
  })
  @IsUUID()
  categoryId!: string;
}
