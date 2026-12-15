import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module';
import { configureApp } from './configure-app';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  const config = app.get(ConfigService);
  configureApp(app, {
    swagger: config.get<string>('SWAGGER_ENABLED') === 'true',
    corsOrigins: (config.get<string>('CORS_ORIGINS') ?? '')
      .split(',')
      .map((origin) => origin.trim())
      .filter(Boolean),
  });
  const trustProxyHops = Number(config.get('TRUST_PROXY_HOPS') ?? 0);
  if (trustProxyHops > 0) app.set('trust proxy', trustProxyHops);
  app.enableShutdownHooks();
  await app.listen(process.env.PORT ?? 3000);
}
void bootstrap();
