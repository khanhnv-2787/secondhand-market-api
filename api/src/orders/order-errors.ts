import { HttpStatus } from '@nestjs/common';
import { AppError } from '../common/app-error';
import { ErrorCode } from '../common/error-codes';

export function orderNotFound(): AppError {
  return new AppError(
    ErrorCode.ORDER_NOT_FOUND,
    'Không tìm thấy đơn mua',
    HttpStatus.BAD_REQUEST,
  );
}

export function notOrderParty(message: string): AppError {
  return new AppError(ErrorCode.NOT_ORDER_PARTY, message, HttpStatus.FORBIDDEN);
}
