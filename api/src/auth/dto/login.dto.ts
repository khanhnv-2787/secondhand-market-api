import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsByteLength, IsNotEmpty, IsString } from 'class-validator';
import { normalizeEmail, PASSWORD_MAX_BYTES } from './register.dto';

export class LoginDto {
  @ApiProperty({ example: 'abc@example.com' })
  @Transform(normalizeEmail)
  @IsString()
  @IsNotEmpty()
  email!: string;

  @ApiProperty({ example: 'matkhau123' })
  @IsString()
  @IsNotEmpty()
  @IsByteLength(0, PASSWORD_MAX_BYTES, {
    message: `password tối đa ${PASSWORD_MAX_BYTES} byte`,
  })
  password!: string;
}
