import { ApiProperty } from '@nestjs/swagger';
import { IsUUID } from 'class-validator';

export class CreateOrderDto {
  @ApiProperty({
    format: 'uuid',
    example: '3b9d6c1e-8f2a-4e5b-9c7d-0a1b2c3d4e5f',
  })
  @IsUUID()
  postId!: string;
}
