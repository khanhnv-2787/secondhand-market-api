import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { map, Observable } from 'rxjs';

export interface Envelope<T> {
  data: T;
  meta: { requestedAt: string };
}

@Injectable()
export class TransformInterceptor<T> implements NestInterceptor<
  T,
  Envelope<T>
> {
  intercept(
    _ctx: ExecutionContext,
    next: CallHandler<T>,
  ): Observable<Envelope<T>> {
    const requestedAt = new Date().toISOString();
    return next.handle().pipe(map((data) => ({ data, meta: { requestedAt } })));
  }
}
