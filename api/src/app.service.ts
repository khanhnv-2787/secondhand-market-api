import { Inject, Injectable } from '@nestjs/common';
import { CURRENCY, PRICE_LIMIT } from './pricing-config.providers';

export type PricingConfig = { currency: string; maxPrice: number };

@Injectable()
export class AppService {
  constructor(
    @Inject(CURRENCY) private readonly currency: string,
    @Inject(PRICE_LIMIT) private readonly priceLimit: number,
  ) {}

  getHello(): string {
    return 'Hello World!';
  }

  getPricingConfig(): PricingConfig {
    return { currency: this.currency, maxPrice: this.priceLimit };
  }
}
