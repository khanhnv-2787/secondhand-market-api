import { Controller, Get } from '@nestjs/common';
import { AppService } from './app.service';
import type { PricingConfig } from './app.service';

@Controller()
export class AppController {
  constructor(private readonly appService: AppService) {}

  @Get()
  getHello(): string {
    return this.appService.getHello();
  }

  @Get('pricing-config')
  getPricingConfig(): PricingConfig {
    return this.appService.getPricingConfig();
  }
}
