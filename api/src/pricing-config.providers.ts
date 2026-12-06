import { Provider } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export const CURRENCY = 'CURRENCY';
export const PRICE_LIMIT = 'PRICE_LIMIT';
export const DEFAULT_PRICE_LIMIT = 100000000;

export function parsePriceLimit(raw: string | undefined): number {
  if (raw === undefined || raw.trim() === '') return DEFAULT_PRICE_LIMIT;

  const value = Number(raw);
  if (!Number.isSafeInteger(value) || value <= 0) {
    throw new Error(`MAX_PRICE must be a positive integer, got "${raw}"`);
  }
  return value;
}

export const pricingConfigProviders: Provider[] = [
  { provide: CURRENCY, useValue: 'VND' },
  {
    provide: PRICE_LIMIT,
    inject: [ConfigService],
    useFactory: (config: ConfigService) =>
      parsePriceLimit(config.get<string>('MAX_PRICE')),
  },
];
