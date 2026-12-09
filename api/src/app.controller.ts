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

@ApiTags('app')
@ApiInternalServerErrorResponse({
  description: 'Loi he thong',
  type: ErrorResponseDto,
  example: errorExample('INTERNAL_SERVER_ERROR', 'Loi khong xac dinh', '/v1'),
})
@Controller({ version: '1' })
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
