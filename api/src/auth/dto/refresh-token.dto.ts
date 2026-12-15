import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString } from 'class-validator';

export class RefreshTokenDto {
  @ApiProperty({ example: '9f2c...e81a' })
  @IsString()
  @IsNotEmpty()
  refreshToken!: string;
}
