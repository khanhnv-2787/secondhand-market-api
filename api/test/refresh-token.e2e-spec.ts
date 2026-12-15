import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import { createHash } from 'node:crypto';
import request from 'supertest';
import { App } from 'supertest/types';
import { DataSource } from 'typeorm';
import { AppModule } from './../src/app.module';
import { configureApp } from './../src/configure-app';
import { User } from './../src/users/user.entity';
import { RefreshToken } from './../src/auth/refresh-token.entity';

const PASSWORD = 'matkhau123';
const DAY_MS = 24 * 60 * 60 * 1000;

describe('Refresh token (e2e)', () => {
  let app: INestApplication<App>;
  let dataSource: DataSource;
  let email: string;

  beforeAll(async () => {
    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(ThrottlerGuard)
      .useValue({ canActivate: () => true })
      .compile();

    app = moduleFixture.createNestApplication();
    configureApp(app, { swagger: false });
    await app.init();
    dataSource = app.get(DataSource);
  });

  beforeEach(async () => {
    email = `refresh-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`;
    await http()
      .post('/v1/auth/register')
      .send({ email, password: PASSWORD, displayName: 'R' })
      .expect(201);
  });

  afterAll(async () => {
    await dataSource
      .getRepository(User)
      .createQueryBuilder()
      .delete()
      .where('email LIKE :p', { p: 'refresh-%@example.com' })
      .execute();
    await app.close();
  });

  const http = () => request(app.getHttpServer());
  const login = async () =>
    (
      await http()
        .post('/v1/auth/login')
        .send({ email, password: PASSWORD })
        .expect(200)
    ).body as { accessToken: string; refreshToken: string };
  const refresh = (refreshToken: unknown) =>
    http().post('/v1/auth/refresh').send({ refreshToken });
  const logout = (refreshToken: unknown) =>
    http().post('/v1/auth/logout').send({ refreshToken });
  const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');
  const findStored = (token: string) =>
    dataSource
      .getRepository(RefreshToken)
      .findOneByOrFail({ tokenHash: sha256(token) });

  describe('login', () => {
    it('trả refresh token 64 ký tự hex', async () => {
      const { accessToken, refreshToken } = await login();

      expect(accessToken).toEqual(expect.any(String));
      expect(refreshToken).toMatch(/^[0-9a-f]{64}$/);
    });

    it('DB chỉ lưu hash, hạn 7 ngày', async () => {
      const { refreshToken } = await login();

      const stored = await findStored(refreshToken);
      expect(stored.tokenHash).not.toBe(refreshToken);
      expect(stored.revokedAt).toBeNull();
      const ttl = stored.expiresAt.getTime() - Date.now();
      expect(ttl).toBeGreaterThan(7 * DAY_MS - 60_000);
      expect(ttl).toBeLessThanOrEqual(7 * DAY_MS);
    });
  });

  describe('POST /v1/auth/refresh', () => {
    it('cấp cặp token mới, dùng được', async () => {
      const old = await login();

      const res = await refresh(old.refreshToken).expect(200);

      expect(res.body.refreshToken).toMatch(/^[0-9a-f]{64}$/);
      expect(res.body.refreshToken).not.toBe(old.refreshToken);
      await http()
        .get('/v1/auth/me')
        .set('Authorization', `Bearer ${res.body.accessToken}`)
        .expect(200);
    });

    it('token cũ bị thu hồi', async () => {
      const old = await login();
      await refresh(old.refreshToken).expect(200);

      expect((await findStored(old.refreshToken)).revokedAt).not.toBeNull();
    });

    it('dùng lại token cũ: 401', async () => {
      const old = await login();
      await refresh(old.refreshToken).expect(200);

      const res = await refresh(old.refreshToken).expect(401);
      expect(res.body.code).toBe('INVALID_REFRESH_TOKEN');
    });

    it('hai request cùng token: chỉ một thành công', async () => {
      const { refreshToken } = await login();

      const results = await Promise.all([
        refresh(refreshToken),
        refresh(refreshToken),
      ]);

      expect(results.map((r) => r.status).sort((a, b) => a - b)).toEqual([
        200, 401,
      ]);
    });

    it('token hết hạn: 401', async () => {
      const { refreshToken } = await login();
      await dataSource
        .getRepository(RefreshToken)
        .update(
          { tokenHash: sha256(refreshToken) },
          { expiresAt: new Date(Date.now() - 1000) },
        );

      const res = await refresh(refreshToken).expect(401);
      expect(res.body.code).toBe('INVALID_REFRESH_TOKEN');
    });

    it('token không tồn tại: 401', async () => {
      const res = await refresh('a'.repeat(64)).expect(401);
      expect(res.body.code).toBe('INVALID_REFRESH_TOKEN');
    });

    it('thiếu refreshToken: 400', async () => {
      await refresh(undefined).expect(400);
    });
  });

  describe('POST /v1/auth/logout', () => {
    it('204, sau đó không refresh được', async () => {
      const { refreshToken } = await login();

      await logout(refreshToken).expect(204);

      const res = await refresh(refreshToken).expect(401);
      expect(res.body.code).toBe('INVALID_REFRESH_TOKEN');
    });

    it('token không tồn tại: vẫn 204', async () => {
      await logout('a'.repeat(64)).expect(204);
    });
  });
});
