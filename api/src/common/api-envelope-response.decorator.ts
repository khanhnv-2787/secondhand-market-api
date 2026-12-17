import { applyDecorators, HttpStatus, Type } from '@nestjs/common';
import { ApiExtraModels, ApiResponse, getSchemaPath } from '@nestjs/swagger';

interface EnvelopeOptions {
  status?: HttpStatus;
  isArray?: boolean;
}

export function ApiEnvelopeResponse<T>(
  model: Type<T>,
  { status = HttpStatus.OK, isArray = false }: EnvelopeOptions = {},
) {
  const item = { $ref: getSchemaPath(model) };

  return applyDecorators(
    ApiExtraModels(model),
    ApiResponse({
      status,
      schema: {
        type: 'object',
        required: ['data', 'meta'],
        properties: {
          data: isArray ? { type: 'array', items: item } : item,
          meta: {
            type: 'object',
            required: ['requestedAt'],
            properties: {
              requestedAt: { type: 'string', format: 'date-time' },
            },
          },
        },
      },
    }),
  );
}
