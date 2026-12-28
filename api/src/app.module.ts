import { Module } from '@nestjs/common';
import { ThrottlerModule } from '@nestjs/throttler';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { pricingConfigProviders } from './pricing-config.providers';
import { CategoriesModule } from './categories/categories.module';
import { HealthModule } from './health/health.module';
import { AdminModule } from './admin/admin.module';
import { AuthModule } from './auth/auth.module';
import { OrdersModule } from './orders/orders.module';
import { PostsModule } from './posts/posts.module';
import { ReviewsModule } from './reviews/reviews.module';
import { UsersModule } from './users/users.module';
import { validateEnv } from './config/validate-env';
import { createDatabaseOptions } from './database/database-options';
import { DEFAULT_RATE_LIMIT } from './common/rate-limits';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validate: validateEnv,
    }),
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) =>
        createDatabaseOptions((key) => config.get<string>(key)),
    }),
    ThrottlerModule.forRoot({ throttlers: [DEFAULT_RATE_LIMIT] }),
    CategoriesModule,
    HealthModule,
    UsersModule,
    AuthModule,
    PostsModule,
    OrdersModule,
    ReviewsModule,
    AdminModule,
  ],
  controllers: [AppController],
  providers: [AppService, ...pricingConfigProviders],
})
export class AppModule {}
