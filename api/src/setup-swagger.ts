import { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';

export function setupSwagger(app: INestApplication): void {
  const config = new DocumentBuilder()
    .setTitle('API san mua ban do cu')
    .setDescription('REST API cho mini-project')
    .setVersion('1.0')
    .addTag('auth', 'Dang ky, dang nhap, nguoi dung hien tai')
    .addTag('categories', 'Danh muc')
    .addTag('posts', 'Tin dang')
    .addTag('orders', 'Don mua')
    .addTag('health', 'Kiem tra tinh trang he thong')
    .addTag('app', 'Thong tin chung cua API')
    .addBearerAuth()
    .build();

  const doc = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('docs', app, doc);
}
