import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { map, Observable } from 'rxjs';
import { PageMeta, Paginated } from './paginated-result';

export interface Envelope<T> {
  data: T;
  meta: { requestedAt: string } & Partial<PageMeta>;
}

@Injectable()
export class TransformInterceptor implements NestInterceptor<
  unknown,
  Envelope<unknown>
> {
  intercept(
    _ctx: ExecutionContext,
    next: CallHandler<unknown>,
  ): Observable<Envelope<unknown>> {
    const requestedAt = new Date().toISOString();
    return next
      .handle()
      .pipe(
        map((result) =>
          result instanceof Paginated
            ? { data: result.items, meta: { requestedAt, ...result.meta } }
            : { data: result, meta: { requestedAt } },
        ),
      );
  }
}
