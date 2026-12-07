import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Category } from './category.entity';

export const DEFAULT_CATEGORY_NAMES = [
  'Xe cộ',
  'Đồ điện tử',
  'Nội thất',
  'Sách',
];

@Injectable()
export class CategorySeedService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(CategorySeedService.name);

  constructor(
    @InjectRepository(Category)
    private readonly categories: Repository<Category>,
  ) {}

  async onModuleInit(): Promise<void> {
    try {
      const hasCategories = await this.categories.exists();
      if (hasCategories) {
        this.logger.log('Categories already seeded, skipping');
        return;
      }

      await this.categories.insert(
        DEFAULT_CATEGORY_NAMES.map((name) => ({ name })),
      );
      this.logger.log(`Seeded ${DEFAULT_CATEGORY_NAMES.length} categories`);
    } catch (error) {
      const err = error instanceof Error ? error : new Error(String(error));
      this.logger.error(`Seed failed: ${err.message}`, err.stack);
    }
  }

  onModuleDestroy(): void {
    this.logger.log('CategorySeedService shutting down');
  }
}
