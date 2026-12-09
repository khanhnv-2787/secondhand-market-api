import { Controller, Get } from '@nestjs/common';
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

const DB_PING_TIMEOUT_MS = 2000;

@ApiTags('health')
@Controller({ path: 'health', version: '1' })
export class HealthController {
  constructor(
    private readonly health: HealthCheckService,
    private readonly db: TypeOrmHealthIndicator,
  ) {}

  @Get()
  @ApiServiceUnavailableResponse({
    description: 'Mot chi bao hong; ket qua kiem tra nam trong details',
    type: ErrorResponseDto,
    example: errorExample(
      'SERVICE_UNAVAILABLE',
      'Loi khong xac dinh',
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
