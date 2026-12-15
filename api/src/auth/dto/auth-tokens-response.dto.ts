import { ApiProperty } from '@nestjs/swagger';

export class AuthTokensResponseDto {
  @ApiProperty({ example: 'eyJhbGciOiJIUzI1NiJ9.eyJpZCI6Ii4uLiJ9.sig' })
  accessToken!: string;

  @ApiProperty({ example: '9f2c...e81a' })
  refreshToken!: string;
}
