import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module';
import { configureApp } from './../src/configure-app';

describe('AppController (e2e)', () => {
  let app: INestApplication<App>;

  beforeEach(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    configureApp(app, { swagger: true });
    await app.init();
  });

  it('/v1 (GET)', () => {
    return request(app.getHttpServer())
      .get('/v1')
      .expect(200)
      .expect('Hello World!');
  });

  it('/docs-json trả tài liệu OpenAPI, đường dẫn kèm tiền tố phiên bản', async () => {
    const res = await request(app.getHttpServer())
      .get('/docs-json')
      .expect(200);

    expect(res.body.info).toMatchObject({
      title: 'API san mua ban do cu',
      version: '1.0',
    });
    expect(Object.keys(res.body.paths)).toEqual(
      expect.arrayContaining(['/v1', '/v1/pricing-config']),
    );
    expect(res.body.paths['/v1/pricing-config'].get).toMatchObject({
      tags: ['app'],
      summary: 'Cau hinh gia',
    });
    for (const path of Object.keys(res.body.paths)) {
      expect(path).toMatch(/^\/v1(\/|$)/);
    }
  });

  it('lỗi theo cấu trúc lỗi chung', async () => {
    const { paths } = (await request(app.getHttpServer()).get('/docs-json'))
      .body;
    const errorSchema = { $ref: '#/components/schemas/ErrorResponseDto' };

    for (const path of ['/v1', '/v1/pricing-config']) {
      const responses = paths[path].get.responses;
      expect(Object.keys(responses)).toEqual(
        expect.arrayContaining(['200', '500']),
      );
      expect(responses['500'].content['application/json'].schema).toEqual(
        errorSchema,
      );
    }
    expect(
      paths['/v1/health'].get.responses['503'].content['application/json']
        .schema,
    ).toEqual(errorSchema);
  });

  it('ví dụ lỗi đúng ngữ cảnh, 200 có schema body', async () => {
    const { paths } = (await request(app.getHttpServer()).get('/docs-json'))
      .body;
    const json = (path: string, status: string) =>
      paths[path].get.responses[status].content['application/json'];

    expect(json('/v1/pricing-config', '500').example).toMatchObject({
      code: 'INTERNAL_SERVER_ERROR',
      message: 'Lỗi không xác định',
    });
    expect(json('/v1/health', '503').example).toMatchObject({
      code: 'SERVICE_UNAVAILABLE',
    });
    expect(json('/v1/pricing-config', '200').schema).toEqual({
      $ref: '#/components/schemas/PricingConfigDto',
    });
  });

  it('health công khai: không đòi token, không có 401', async () => {
    const health = (await request(app.getHttpServer()).get('/docs-json')).body
      .paths['/v1/health'].get;
    expect(health.security).toBeUndefined();
    expect(health.responses).not.toHaveProperty('401');
  });

  it('/docs trả giao diện Swagger UI', () => {
    return request(app.getHttpServer())
      .get('/docs')
      .expect(200)
      .expect('Content-Type', /html/);
  });

  afterEach(async () => {
    await app.close();
  });
});
