import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpStatus,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { buildErrorResponseBody } from '../common/build-error-response-body';
import { ErrorCode } from '../common/error-codes';

export const HEALTH_DOWN_MESSAGE = 'Hệ thống chưa sẵn sàng';

@Catch(ServiceUnavailableException)
export class HealthCheckExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HealthCheckExceptionFilter.name);

  catch(exception: ServiceUnavailableException, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const res = ctx.getResponse<Response>();
    const req = ctx.getRequest<Request>();

    this.logger.error(`${req.method} ${req.url} -> 503 SERVICE_UNAVAILABLE`);
    res
      .status(HttpStatus.SERVICE_UNAVAILABLE)
      .json(
        buildErrorResponseBody(
          req,
          ErrorCode.SERVICE_UNAVAILABLE,
          HEALTH_DOWN_MESSAGE,
          exception.getResponse(),
        ),
      );
  }
}
