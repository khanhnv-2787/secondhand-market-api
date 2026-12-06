import { Logger } from '@nestjs/common';
import { Repository } from 'typeorm';
import { Category } from '../entities/category.entity';
import {
  DEFAULT_CATEGORY_NAMES,
  CategorySeedService,
} from './category-seed.service';

describe('CategorySeedService', () => {
  let categories: { exists: jest.Mock; insert: jest.Mock };
  let service: CategorySeedService;
  let logSpy: jest.SpyInstance;
  let errorSpy: jest.SpyInstance;

  beforeEach(() => {
    categories = { exists: jest.fn(), insert: jest.fn() };
    service = new CategorySeedService(
      categories as unknown as Repository<Category>,
    );
    logSpy = jest.spyOn(Logger.prototype, 'log').mockImplementation();
    errorSpy = jest.spyOn(Logger.prototype, 'error').mockImplementation();
  });

  afterEach(() => jest.restoreAllMocks());

  it('seeds the four default categories', () => {
    expect(DEFAULT_CATEGORY_NAMES).toEqual([
      'Xe co',
      'Do dien tu',
      'Noi that',
      'Sach',
    ]);
  });

  describe('onModuleInit', () => {
    it('inserts the default categories when the table is empty', async () => {
      categories.exists.mockResolvedValue(false);

      await service.onModuleInit();

      expect(categories.insert).toHaveBeenCalledTimes(1);
      expect(categories.insert).toHaveBeenCalledWith(
        DEFAULT_CATEGORY_NAMES.map((name) => ({ name })),
      );
    });

    it('does not insert again when categories already exist', async () => {
      categories.exists.mockResolvedValue(true);

      await service.onModuleInit();

      expect(categories.insert).not.toHaveBeenCalled();
    });

    it('logs and swallows a failure while reading the table', async () => {
      categories.exists.mockRejectedValue(
        new Error('relation "categories" does not exist'),
      );

      await expect(service.onModuleInit()).resolves.toBeUndefined();

      expect(categories.insert).not.toHaveBeenCalled();
      expect(errorSpy).toHaveBeenCalledWith(
        expect.stringContaining('relation "categories" does not exist'),
        expect.anything(),
      );
    });

    it('logs and swallows a failure while inserting', async () => {
      categories.exists.mockResolvedValue(false);
      categories.insert.mockRejectedValue(new Error('duplicate key value'));

      await expect(service.onModuleInit()).resolves.toBeUndefined();

      expect(errorSpy).toHaveBeenCalledWith(
        expect.stringContaining('duplicate key value'),
        expect.anything(),
      );
    });

    it('logs a non-Error rejection instead of crashing', async () => {
      categories.exists.mockRejectedValue('connection reset');

      await expect(service.onModuleInit()).resolves.toBeUndefined();

      expect(errorSpy).toHaveBeenCalledWith(
        expect.stringContaining('connection reset'),
        expect.anything(),
      );
    });
  });

  describe('onModuleDestroy', () => {
    it('logs a line on shutdown', () => {
      service.onModuleDestroy();

      expect(logSpy).toHaveBeenCalledWith(
        expect.stringContaining('shutting down'),
      );
    });
  });
});
