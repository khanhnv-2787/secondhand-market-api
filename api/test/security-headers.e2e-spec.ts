import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module';
import { configureApp } from './../src/configure-app';

const ALLOWED_ORIGIN = 'http://localhost:5173';

describe('Header bảo mật và CORS (e2e)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    configureApp(app, { swagger: false, corsOrigins: [ALLOWED_ORIGIN] });
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  const http = () => request(app.getHttpServer());
  const preflight = (origin: string) =>
    http()
      .options('/v1/auth/login')
      .set('Origin', origin)
      .set('Access-Control-Request-Method', 'POST');

  it('có header bảo mật của helmet', async () => {
    const res = await http().get('/v1').expect(200);

    expect(res.headers['content-security-policy']).toBeDefined();
    expect(res.headers['strict-transport-security']).toBeDefined();
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-frame-options']).toBe('SAMEORIGIN');
    expect(res.headers['x-powered-by']).toBeUndefined();
  });

  it('preflight từ nguồn được phép: 204 kèm Allow-Origin', async () => {
    const res = await preflight(ALLOWED_ORIGIN).expect(204);

    expect(res.headers['access-control-allow-origin']).toBe(ALLOWED_ORIGIN);
    expect(res.headers['access-control-allow-credentials']).toBe('true');
  });

  it('preflight từ nguồn lạ: không có Allow-Origin', async () => {
    const res = await preflight('http://evil.example.com');

    expect(res.headers['access-control-allow-origin']).toBeUndefined();
  });
});
