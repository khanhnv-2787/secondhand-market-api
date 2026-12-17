import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ErrorCode } from './error-codes';

export class ErrorResponseDto {
  @ApiProperty({
    example: ErrorCode.POST_NOT_FOUND,
    description: 'Ma loi UPPER_SNAKE, client so khop truong nay',
  })
  code!: string;

  @ApiProperty({ example: 'Khong co tin dang p99' })
  message!: string;

  @ApiPropertyOptional({
    description: 'Body goc cua loi khi no khong co code rieng',
  })
  details?: unknown;

  @ApiProperty({ example: '/v1/posts/p99' })
  path!: string;

  @ApiProperty({ example: '2026-12-09T03:00:00.000Z' })
  timestamp!: string;
}

export function errorExample(
  code: ErrorCode,
  message: string,
  path: string,
  details?: unknown,
) {
  return {
    code,
    message,
    ...(details !== undefined && { details }),
    path,
    timestamp: '2026-12-09T03:00:00.000Z',
  };
}
