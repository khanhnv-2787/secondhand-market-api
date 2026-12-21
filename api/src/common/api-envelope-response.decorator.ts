import { applyDecorators, HttpStatus, Type } from '@nestjs/common';
import { ApiExtraModels, ApiResponse, getSchemaPath } from '@nestjs/swagger';

interface EnvelopeOptions {
  status?: HttpStatus;
  isArray?: boolean;
  paginated?: boolean;
}

const PAGE_FIELDS = ['page', 'limit', 'total', 'totalPages'];

export function ApiEnvelopeResponse<T>(
  model: Type<T>,
  {
    status = HttpStatus.OK,
    isArray = false,
    paginated = false,
  }: EnvelopeOptions = {},
) {
  const item = { $ref: getSchemaPath(model) };
  const pageProps = paginated
    ? Object.fromEntries(PAGE_FIELDS.map((f) => [f, { type: 'integer' }]))
    : {};

  return applyDecorators(
    ApiExtraModels(model),
    ApiResponse({
      status,
      schema: {
        type: 'object',
        required: ['data', 'meta'],
        properties: {
          data: isArray || paginated ? { type: 'array', items: item } : item,
          meta: {
            type: 'object',
            required: ['requestedAt', ...(paginated ? PAGE_FIELDS : [])],
            properties: {
              requestedAt: { type: 'string', format: 'date-time' },
              ...pageProps,
            },
          },
        },
      },
    }),
  );
}
