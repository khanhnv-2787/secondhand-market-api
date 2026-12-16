import { ApiProperty } from '@nestjs/swagger';
import { Category } from './category.entity';

export class CategoryResponseDto {
  @ApiProperty({ example: '1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d' })
  id!: string;

  @ApiProperty({ example: 'Xe cộ' })
  name!: string;

  static fromEntity(category: Category): CategoryResponseDto {
    return { id: category.id, name: category.name };
  }
}
