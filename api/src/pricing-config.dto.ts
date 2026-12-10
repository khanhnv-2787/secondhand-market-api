import { ApiProperty } from '@nestjs/swagger';

export class PricingConfigDto {
  @ApiProperty({ example: 'VND', description: 'Don vi tien te' })
  currency!: string;

  @ApiProperty({
    example: 100000000,
    description: 'Gia toi da',
  })
  maxPrice!: number;
}
