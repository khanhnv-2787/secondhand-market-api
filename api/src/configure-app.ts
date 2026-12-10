import { INestApplication, VersioningType } from '@nestjs/common';
import { AllExceptionsFilter } from './common/all-exceptions.filter';
import { setupSwagger } from './setup-swagger';

export function configureApp(
  app: INestApplication,
  options: { swagger: boolean },
): void {
  app.useGlobalFilters(new AllExceptionsFilter());
  app.enableVersioning({
    type: VersioningType.URI,
    defaultVersion: '1',
  });
  if (options.swagger) setupSwagger(app);
}
