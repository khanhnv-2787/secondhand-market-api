import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import { JwtService } from '@nestjs/jwt';
import request from 'supertest';
import { App } from 'supertest/types';
import { DataSource } from 'typeorm';
import { AppModule } from './../src/app.module';
import { configureApp } from './../src/configure-app';
import { User } from './../src/users/user.entity';

const PASSWORD = 'matkhau123';

describe('Auth (e2e)', () => {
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

  beforeEach(() => {
    email = `user-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`;
  });

  afterAll(async () => {
    await dataSource
      .getRepository(User)
      .createQueryBuilder()
      .delete()
      .where('email LIKE :p', { p: 'user-%@example.com' })
      .execute();
    await app.close();
  });

  const http = () => request(app.getHttpServer());
  const register = (body: Record<string, unknown>) =>
    http().post('/v1/auth/register').send(body);
  const login = (body: Record<string, unknown>) =>
    http().post('/v1/auth/login').send(body);
  const registerDefault = () =>
    register({ email, password: PASSWORD, displayName: 'Khanh' });
  const loginToken = async () =>
    (await login({ email, password: PASSWORD }).expect(200)).body
      .accessToken as string;

  describe('POST /v1/auth/register', () => {
    it('đăng ký thành công', async () => {
      const res = await registerDefault().expect(201);

      expect(res.body).toMatchObject({
        email,
        displayName: 'Khanh',
        role: 'member',
      });
      expect(res.body.id).toEqual(expect.any(String));
      expect(res.body).not.toHaveProperty('passwordHash');
      expect(JSON.stringify(res.body)).not.toContain('$2b$');
    });

    it('mật khẩu được băm', async () => {
      await registerDefault().expect(201);

      const user = await dataSource
        .getRepository(User)
        .findOneByOrFail({ email });
      expect(user.passwordHash).not.toBe(PASSWORD);
      expect(user.passwordHash).toMatch(/^\$2b\$10\$.{53}$/);
    });

    it('gửi kèm role: 400', async () => {
      const res = await register({
        email,
        password: PASSWORD,
        displayName: 'Khanh',
        role: 'admin',
      }).expect(400);

      expect(res.body.message).toBe('property role should not exist');
    });

    it('email trùng: 409', async () => {
      await registerDefault().expect(201);

      const res = await register({
        email: email.toUpperCase(),
        password: PASSWORD,
        displayName: 'Khac',
      }).expect(409);
      expect(res.body.code).toBe('EMAIL_TAKEN');
    });

    it('đăng ký song song cùng email: một 201, một 409', async () => {
      const [a, b] = await Promise.all([registerDefault(), registerDefault()]);

      expect([a.status, b.status].sort((x, y) => x - y)).toEqual([201, 409]);
      expect([a.body.code, b.body.code]).toContain('EMAIL_TAKEN');
    });

    it('mật khẩu có dấu đúng 72 byte: 201', async () => {
      await register({
        email,
        password: 'ă'.repeat(36),
        displayName: 'Khanh',
      }).expect(201);
    });

    it('mật khẩu có dấu 40 ký tự nhưng 80 byte: 400', async () => {
      const res = await register({
        email,
        password: 'ă'.repeat(40),
        displayName: 'Khanh',
      }).expect(400);
      expect(res.body.code).toBe('BAD_REQUEST');
    });

    it.each([
      [
        'email sai',
        { email: 'khong-phai-email', password: PASSWORD, displayName: 'A' },
      ],
      [
        'mật khẩu ngắn',
        { email: 'user-x@example.com', password: '1234567', displayName: 'A' },
      ],
      [
        'mật khẩu dài',
        {
          email: 'user-x@example.com',
          password: 'a'.repeat(73),
          displayName: 'A',
        },
      ],
      [
        'thiếu displayName',
        { email: 'user-x@example.com', password: PASSWORD },
      ],
    ])('%s: 400', async (_label, body) => {
      const res = await register(body).expect(400);
      expect(res.body.code).toBe('BAD_REQUEST');
    });
  });

  describe('POST /v1/auth/login', () => {
    it('đăng nhập thành công', async () => {
      const created = (await registerDefault().expect(201)).body;

      const token = await loginToken();
      const payload = app.get(JwtService).decode(token);
      expect(payload).toMatchObject({
        id: created.id,
        email,
        role: 'member',
      });
      expect(payload.exp - payload.iat).toBe(15 * 60);
      expect(payload).not.toHaveProperty('passwordHash');
    });

    it('mật khẩu 72 byte thêm ký tự phía sau: không đăng nhập được', async () => {
      const password = 'a'.repeat(72);
      await register({ email, password, displayName: 'Khanh' }).expect(201);

      const res = await login({ email, password: `${password}x` });
      expect(res.status).not.toBe(200);
    });

    it('sai email hoặc mật khẩu: cùng lỗi', async () => {
      await registerDefault().expect(201);

      const wrongPassword = await login({
        email,
        password: 'sai-mat-khau',
      }).expect(401);
      const wrongEmail = await login({
        email: 'user-khong-ton-tai@example.com',
        password: PASSWORD,
      }).expect(401);

      for (const res of [wrongPassword, wrongEmail]) {
        expect(res.body).toMatchObject({
          code: 'INVALID_CREDENTIALS',
          message: 'Email hoặc mật khẩu sai',
        });
      }
    });

    it('thiếu password: 400', async () => {
      await login({ email }).expect(400);
    });
  });

  describe('GET /v1/auth/me', () => {
    it('token hợp lệ: 200', async () => {
      await registerDefault().expect(201);
      const token = await loginToken();

      const res = await http()
        .get('/v1/auth/me')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);

      expect(res.body).toMatchObject({ email, role: 'member' });
      expect(res.body).not.toHaveProperty('passwordHash');
    });

    it('không có token: 401', async () => {
      const res = await http().get('/v1/auth/me').expect(401);
      expect(res.body.code).toBe('MISSING_TOKEN');
    });

    it('token bị sửa: 401', async () => {
      await registerDefault().expect(201);
      const [header, payload, signature] = (await loginToken()).split('.');
      const forged = Buffer.from(
        JSON.stringify({
          ...JSON.parse(Buffer.from(payload, 'base64url').toString()),
          role: 'admin',
        }),
      ).toString('base64url');

      const res = await http()
        .get('/v1/auth/me')
        .set('Authorization', `Bearer ${header}.${forged}.${signature}`)
        .expect(401);
      expect(res.body.code).toBe('INVALID_TOKEN');
    });

    it('token sai khóa: 401', async () => {
      const token = await app
        .get(JwtService)
        .signAsync({ id: 'x', email, role: 'admin' }, { secret: 'khoa-gia' });

      const res = await http()
        .get('/v1/auth/me')
        .set('Authorization', `Bearer ${token}`)
        .expect(401);
      expect(res.body.code).toBe('INVALID_TOKEN');
    });

    it('token hết hạn: 401', async () => {
      const created = (await registerDefault().expect(201)).body;
      const token = await app
        .get(JwtService)
        .signAsync(
          { id: created.id, email, role: 'member' },
          { expiresIn: -10 },
        );

      const res = await http()
        .get('/v1/auth/me')
        .set('Authorization', `Bearer ${token}`)
        .expect(401);
      expect(res.body.code).toBe('INVALID_TOKEN');
    });

    it('không phải Bearer: 401', async () => {
      await registerDefault().expect(201);
      const token = await loginToken();

      await http()
        .get('/v1/auth/me')
        .set('Authorization', `Basic ${token}`)
        .expect(401);
    });
  });
});
