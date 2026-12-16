import {
  INestApplication,
  ValidationPipe,
  VersioningType,
} from '@nestjs/common';
import helmet from 'helmet';
import { AllExceptionsFilter } from './common/all-exceptions.filter';
import { setupSwagger } from './setup-swagger';

export function configureApp(
  app: INestApplication,
  options: { swagger: boolean; corsOrigins?: string[] },
): void {
  app.use(helmet());
  app.enableCors({ origin: options.corsOrigins ?? [], credentials: true });
  app.useGlobalFilters(new AllExceptionsFilter());
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
  app.enableVersioning({
    type: VersioningType.URI,
    defaultVersion: '1',
  });
  if (options.swagger) setupSwagger(app);
}
