import { Logger } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Category } from '../entities/category.entity';
import { CategoriesModule } from './categories.module';
import {
  DEFAULT_CATEGORY_NAMES,
  CategorySeedService,
} from './category-seed.service';

describe('CategoriesModule', () => {
  let categories: { exists: jest.Mock; insert: jest.Mock };

  async function createModule() {
    return Test.createTestingModule({ imports: [CategoriesModule] })
      .overrideProvider(getRepositoryToken(Category))
      .useValue(categories)
      .compile();
  }

  beforeEach(() => {
    categories = {
      exists: jest.fn().mockResolvedValue(false),
      insert: jest.fn().mockResolvedValue(undefined),
    };
    jest.spyOn(Logger.prototype, 'log').mockImplementation();
    jest.spyOn(Logger.prototype, 'error').mockImplementation();
  });

  afterEach(() => jest.restoreAllMocks());

  it('provides CategorySeedService with the Category repository', async () => {
    const moduleRef = await createModule();

    expect(moduleRef.get(CategorySeedService)).toBeInstanceOf(
      CategorySeedService,
    );
  });

  it('seeds categories when the application initialises', async () => {
    const moduleRef = await createModule();

    expect(categories.insert).not.toHaveBeenCalled();
    await moduleRef.init();

    expect(categories.insert).toHaveBeenCalledWith(
      DEFAULT_CATEGORY_NAMES.map((name) => ({ name })),
    );
    await moduleRef.close();
  });

  it('runs onModuleDestroy when the application closes', async () => {
    const moduleRef = await createModule();
    await moduleRef.init();
    const destroySpy = jest.spyOn(
      moduleRef.get(CategorySeedService),
      'onModuleDestroy',
    );

    await moduleRef.close();

    expect(destroySpy).toHaveBeenCalledTimes(1);
  });
});
