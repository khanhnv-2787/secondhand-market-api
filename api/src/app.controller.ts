import { Controller, Get } from '@nestjs/common';
import {
  ApiInternalServerErrorResponse,
  ApiOkResponse,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { AppService } from './app.service';
import { PricingConfigDto } from './pricing-config.dto';
import { ErrorResponseDto, errorExample } from './common/error-response.dto';
import { GENERIC_MESSAGE } from './common/all-exceptions.filter';
import { Public } from './auth/public.decorator';
import { ErrorCode } from './common/error-codes';

@ApiTags('app')
@Public()
@ApiInternalServerErrorResponse({
  description: 'Loi he thong',
  type: ErrorResponseDto,
  example: errorExample(
    ErrorCode.INTERNAL_SERVER_ERROR,
    GENERIC_MESSAGE,
    '/v1',
  ),
})
@Controller()
export class AppController {
  constructor(private readonly appService: AppService) {}

  @Get()
  @ApiOperation({ summary: 'Api hello' })
  @ApiResponse({ status: 200, description: 'Hello World!' })
  getHello(): string {
    return this.appService.getHello();
  }

  @Get('pricing-config')
  @ApiOperation({ summary: 'Cau hinh gia' })
  @ApiOkResponse({
    description: 'Tra ve currency va maxPrice',
    type: PricingConfigDto,
  })
  getPricingConfig(): PricingConfigDto {
    return this.appService.getPricingConfig();
  }
}
