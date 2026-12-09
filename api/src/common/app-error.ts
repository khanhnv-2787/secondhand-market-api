import { HttpException, HttpStatus } from '@nestjs/common';

/**
 * @example throw new AppError('POST_NOT_FOUND', 'Khong co tin dang p99', HttpStatus.NOT_FOUND);
 */
export class AppError extends HttpException {
  constructor(
    readonly code: string,
    message: string,
    status: HttpStatus = HttpStatus.BAD_REQUEST,
  ) {
    super({ code, message }, status);
  }
}
