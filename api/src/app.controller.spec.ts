import { Test, TestingModule } from '@nestjs/testing';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { CURRENCY, PRICE_LIMIT } from './pricing-config.providers';

describe('AppController', () => {
  let appController: AppController;

  beforeEach(async () => {
    const app: TestingModule = await Test.createTestingModule({
      controllers: [AppController],
      providers: [
        AppService,
        { provide: CURRENCY, useValue: 'VND' },
        { provide: PRICE_LIMIT, useValue: 2_500_000 },
      ],
    }).compile();

    appController = app.get<AppController>(AppController);
  });

  describe('root', () => {
    it('should return "Hello World!"', () => {
      expect(appController.getHello()).toBe('Hello World!');
    });
  });

  describe('pricing-config', () => {
    it('returns the injected currency and price limit', () => {
      expect(appController.getPricingConfig()).toEqual({
        currency: 'VND',
        maxPrice: 2_500_000,
      });
    });
  });
});
