import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module';
import { configureApp } from './../src/configure-app';

describe('Rate limiting (e2e)', () => {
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

  const http = () => request(app.getHttpServer());
  const login = () =>
    http()
      .post('/v1/auth/login')
      .send({ email: 'khong-co@example.com', password: 'matkhau123' });

  it('login: 3 lần/10s, lần 4 bị 429', async () => {
    for (let i = 0; i < 3; i++) await login().expect(401);

    const res = await login().expect(429);
    expect(res.body.code).toBe('TOO_MANY_REQUESTS');
    expect(Number(res.headers['retry-after-short'])).toBeGreaterThan(0);
  });

  it('route thường: 10 lần/10s, lần 11 bị 429', async () => {
    for (let i = 0; i < 10; i++) await http().get('/v1').expect(200);

    await http().get('/v1').expect(429);
  });

  it('đếm cả request bị 401 (chặn dò token)', async () => {
    for (let i = 0; i < 10; i++) await http().get('/v1/auth/me').expect(401);

    await http().get('/v1/auth/me').expect(429);
  });

  it('health check: không giới hạn', async () => {
    for (let i = 0; i < 15; i++) await http().get('/v1/health').expect(200);
  });
});
