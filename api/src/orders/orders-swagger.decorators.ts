import { applyDecorators } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOperation,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { ApiEnvelopeResponse } from '../common/api-envelope-response.decorator';
import { ErrorCode } from '../common/error-codes';
import { ErrorResponseDto, errorExample } from '../common/error-response.dto';
import { OrderResponseDto } from './dto/order-response.dto';

export function ApiOrderTransition(summary: string) {
  return applyDecorators(
    ApiBearerAuth(),
    ApiOperation({ summary }),
    ApiEnvelopeResponse(OrderResponseDto),
    ApiBadRequestResponse({
      type: ErrorResponseDto,
      description: 'id khong phai uuid',
    }),
    ApiUnauthorizedResponse({ type: ErrorResponseDto }),
    ApiForbiddenResponse({
      type: ErrorResponseDto,
      description: 'NOT_ORDER_PARTY: khong phai ben duoc lam hanh dong nay',
    }),
    ApiOrderNotFound(),
    ApiConflictResponse({
      type: ErrorResponseDto,
      description: 'QT4_INVALID_TRANSITION',
      example: errorExample(
        ErrorCode.QT4_INVALID_TRANSITION,
        'Khong the complete don dang o pending (QT4)',
        '/v1/orders/{id}/complete',
      ),
    }),
  );
}

export function ApiOrderPartyErrors() {
  return applyDecorators(
    ApiBadRequestResponse({
      type: ErrorResponseDto,
      description: 'id khong phai uuid',
    }),
    ApiUnauthorizedResponse({ type: ErrorResponseDto }),
    ApiForbiddenResponse({
      type: ErrorResponseDto,
      description:
        'NOT_ORDER_PARTY: khong phai nguoi mua hay nguoi ban cua don',
    }),
    ApiOrderNotFound(),
  );
}

function ApiOrderNotFound() {
  return ApiNotFoundResponse({
    type: ErrorResponseDto,
    example: errorExample(
      ErrorCode.ORDER_NOT_FOUND,
      'Khong tim thay don mua',
      '/v1/orders/3b9d6c1e-8f2a-4e5b-9c7d-0a1b2c3d4e5f',
    ),
  });
}
