import { Test } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import {
  pricingConfigProviders,
  CURRENCY,
  DEFAULT_PRICE_LIMIT,
  parsePriceLimit,
  PRICE_LIMIT,
} from './pricing-config.providers';

describe('parsePriceLimit', () => {
  it('falls back to the default when MAX_PRICE is missing', () => {
    expect(parsePriceLimit(undefined)).toBe(100_000_000);
    expect(DEFAULT_PRICE_LIMIT).toBe(100_000_000);
  });

  it('falls back to the default when MAX_PRICE is empty', () => {
    expect(parsePriceLimit('')).toBe(DEFAULT_PRICE_LIMIT);
    expect(parsePriceLimit('   ')).toBe(DEFAULT_PRICE_LIMIT);
  });

  it('converts the string from .env to a number', () => {
    expect(parsePriceLimit('5000000')).toBe(5_000_000);
  });

  it.each(['abc', '0', '-1', '1.5', '12abc'])(
    'rejects an invalid value "%s" instead of silently using NaN',
    (raw) => {
      expect(() => parsePriceLimit(raw)).toThrow('MAX_PRICE');
    },
  );
});

describe('pricingConfigProviders', () => {
  async function resolve(maxPrice: string | undefined) {
    const moduleRef = await Test.createTestingModule({
      providers: [
        ...pricingConfigProviders,
        { provide: ConfigService, useValue: { get: () => maxPrice } },
      ],
    }).compile();
    return {
      currency: moduleRef.get<string>(CURRENCY),
      priceLimit: moduleRef.get<number>(PRICE_LIMIT),
    };
  }

  it('provides CURRENCY as "VND"', async () => {
    expect((await resolve(undefined)).currency).toBe('VND');
  });

  it('provides PRICE_LIMIT from MAX_PRICE via ConfigService', async () => {
    expect((await resolve('2500000')).priceLimit).toBe(2_500_000);
  });

  it('provides the default PRICE_LIMIT when MAX_PRICE is not set', async () => {
    expect((await resolve(undefined)).priceLimit).toBe(100_000_000);
  });
});
