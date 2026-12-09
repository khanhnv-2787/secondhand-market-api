import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { pricingConfigProviders } from './pricing-config.providers';
import { CategoriesModule } from './categories/categories.module';
import { HealthModule } from './health/health.module';
import { validateEnv } from './config/validate-env';
import { createDatabaseOptions } from './database/database-options';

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
    CategoriesModule,
    HealthModule,
  ],
  controllers: [AppController],
  providers: [AppService, ...pricingConfigProviders],
})
export class AppModule {}
