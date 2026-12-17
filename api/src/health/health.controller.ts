import { Controller, Get, UseFilters } from '@nestjs/common';
import {
  ApiOperation,
  ApiServiceUnavailableResponse,
  ApiTags,
} from '@nestjs/swagger';
import { ErrorResponseDto, errorExample } from '../common/error-response.dto';
import {
  HealthCheck,
  HealthCheckService,
  TypeOrmHealthIndicator,
} from '@nestjs/terminus';
import {
  HEALTH_DOWN_MESSAGE,
  HealthCheckExceptionFilter,
} from './health-check-exception.filter';
import { Public } from '../auth/public.decorator';
import { SkipThrottle } from '@nestjs/throttler';
import { SKIP_RATE_LIMIT } from '../common/rate-limits';
import { ErrorCode } from '../common/error-codes';

const DB_PING_TIMEOUT_MS = 2000;

@ApiTags('health')
@Public()
@SkipThrottle(SKIP_RATE_LIMIT)
@UseFilters(HealthCheckExceptionFilter)
@Controller('health')
export class HealthController {
  constructor(
    private readonly health: HealthCheckService,
    private readonly db: TypeOrmHealthIndicator,
  ) {}

  @Get()
  @ApiServiceUnavailableResponse({
    description: 'Loi he thong',
    type: ErrorResponseDto,
    example: errorExample(
      ErrorCode.SERVICE_UNAVAILABLE,
      HEALTH_DOWN_MESSAGE,
      '/v1/health',
      {
        status: 'error',
        info: {},
        error: { database: { status: 'down' } },
        details: { database: { status: 'down' } },
      },
    ),
  })
  @HealthCheck()
  @ApiOperation({ summary: 'Kiem tra san sang' })
  check() {
    return this.health.check([
      () => this.db.pingCheck('database').withTimeout(DB_PING_TIMEOUT_MS),
    ]);
  }
}
