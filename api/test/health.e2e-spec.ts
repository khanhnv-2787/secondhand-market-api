import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { DataSource } from 'typeorm';
import { AppModule } from './../src/app.module';
import { configureApp } from './../src/configure-app';

describe('Health check (e2e)', () => {
  let app: INestApplication<App>;

  beforeEach(async () => {
    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    configureApp(app, { swagger: false });
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  it('DB còn sống: 200, status ok', async () => {
    const res = await request(app.getHttpServer())
      .get('/v1/health')
      .expect(200);

    expect(res.body).toMatchObject({
      status: 'ok',
      info: { database: { status: 'up' } },
    });
  });

  it('DB mất kết nối: 503, chi tiết nằm trong details', async () => {
    await app.get(DataSource).destroy();

    const res = await request(app.getHttpServer())
      .get('/v1/health')
      .expect(503);

    expect(res.body).toMatchObject({
      code: 'SERVICE_UNAVAILABLE',
      message: 'Hệ thống chưa sẵn sàng',
      details: {
        status: 'error',
        error: { database: { status: 'down' } },
      },
    });
  });
});
