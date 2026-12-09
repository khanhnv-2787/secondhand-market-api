import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Request, Response } from 'express';

const GENERIC_MESSAGE = 'Loi khong xac dinh';

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const res = ctx.getResponse<Response>();
    const req = ctx.getRequest<Request>();

    const status =
      exception instanceof HttpException
        ? exception.getStatus()
        : HttpStatus.INTERNAL_SERVER_ERROR;

    let code: string = HttpStatus[status] ?? 'INTERNAL_ERROR';
    let message = GENERIC_MESSAGE;
    let details: unknown;

    if (exception instanceof HttpException) {
      const body = exception.getResponse();
      if (typeof body === 'string') {
        message = body;
      } else {
        const b = body as Record<string, unknown>;
        if (typeof b.code === 'string') code = b.code;
        else details = body;

        if (Array.isArray(b.message)) message = b.message.join('; ');
        else if (typeof b.message === 'string') message = b.message;
        else message = exception.message;
      }
    }

    const logLine = `${req.method} ${req.url} -> ${status} ${code}`;
    if (status >= 500) {
      this.logger.error(logLine, (exception as Error)?.stack);
      message = GENERIC_MESSAGE;
    } else {
      this.logger.warn(logLine);
    }

    res.status(status).json({
      code,
      message,
      ...(details !== undefined && { details }),
      path: req.url,
      timestamp: new Date().toISOString(),
    });
  }
}
