import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import request from 'supertest';
import { App } from 'supertest/types';
import { DataSource } from 'typeorm';
import { AppModule } from './../src/app.module';
import { configureApp } from './../src/configure-app';

const PASSWORD = 'matkhau123';
const EMAIL_PREFIX = 'app-e2e-';

describe('Luồng xác thực và đặt mua (e2e)', () => {
  let app: INestApplication<App>;
  let dataSource: DataSource;
  const stamp = Date.now();
  const sellerEmail = `${EMAIL_PREFIX}ban-${stamp}@example.com`;
  const buyerEmail = `${EMAIL_PREFIX}mua-${stamp}@example.com`;
  let tokenBan: string;
  let tokenMua: string;
  let categoryId: string;
  let postId: string;

  const http = () => request(app.getHttpServer());

  const login = (email: string, password = PASSWORD) =>
    http().post('/v1/auth/login').send({ email, password });

  const placeOrder = (token: string) =>
    http()
      .post('/v1/orders')
      .set('Authorization', `Bearer ${token}`)
      .send({ postId });

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(ThrottlerGuard)
      .useValue({ canActivate: () => true })
      .compile();

    app = moduleRef.createNestApplication();
    configureApp(app, { swagger: false });
    await app.init();
    dataSource = app.get(DataSource);
  });

  afterAll(async () => {
    const users = 'SELECT id FROM users WHERE email LIKE $1';
    const pattern = [`${EMAIL_PREFIX}%`];
    await dataSource.query(
      `DELETE FROM orders WHERE buyer_id IN (${users})`,
      pattern,
    );
    await dataSource.query(
      `DELETE FROM posts WHERE seller_id IN (${users})`,
      pattern,
    );
    await dataSource.query('DELETE FROM users WHERE email LIKE $1', pattern);
    await app.close();
  });

  it('đăng ký hai tài khoản', async () => {
    for (const [email, displayName] of [
      [sellerEmail, 'Nguoi ban'],
      [buyerEmail, 'Nguoi mua'],
    ]) {
      const res = await http()
        .post('/v1/auth/register')
        .send({ email, password: PASSWORD, displayName })
        .expect(201);
      expect(res.body).toMatchObject({ email, role: 'member' });
      expect(res.body).not.toHaveProperty('passwordHash');
    }
  });

  it('đăng ký trùng email trả 409', async () => {
    const res = await http()
      .post('/v1/auth/register')
      .send({ email: sellerEmail, password: PASSWORD, displayName: 'Trung' })
      .expect(409);
    expect(res.body.code).toBe('EMAIL_TAKEN');
  });

  it('đăng nhập sai mật khẩu trả 401', async () => {
    const res = await login(sellerEmail, 'sai-mat-khau').expect(401);
    expect(res.body.code).toBe('INVALID_CREDENTIALS');
  });

  it('đăng nhập đúng trả token ba phần', async () => {
    tokenBan = (await login(sellerEmail).expect(200)).body.accessToken;
    tokenMua = (await login(buyerEmail).expect(200)).body.accessToken;

    for (const token of [tokenBan, tokenMua]) {
      expect(token.split('.')).toHaveLength(3);
    }
  });

  it('gọi endpoint cần token mà không gửi token trả 401', async () => {
    await http().post('/v1/posts').send({}).expect(401);
  });

  it('tạo tin giá âm trả 400 (QT5)', async () => {
    categoryId = (await http().get('/v1/categories').expect(200)).body.data[0]
      .id;

    const res = await http()
      .post('/v1/posts')
      .set('Authorization', `Bearer ${tokenBan}`)
      .send({ title: 'Xe dap cu', price: -1, categoryId })
      .expect(400);
    expect(res.body.message).toBe('price must not be less than 1');
  });

  it('tạo tin hợp lệ', async () => {
    const res = await http()
      .post('/v1/posts')
      .set('Authorization', `Bearer ${tokenBan}`)
      .send({ title: 'Xe dap cu', price: 1500000, categoryId })
      .expect(201);
    expect(res.body.data).toMatchObject({
      price: 1500000,
      status: 'available',
    });
    postId = res.body.data.id;
  });

  it('người bán tự đặt mua trả 400 (QT1)', async () => {
    const res = await placeOrder(tokenBan).expect(400);
    expect(res.body.code).toBe('QT1_SELF_PURCHASE');
  });

  it('người mua đặt mua thành công, tin chuyển sang reserved', async () => {
    const res = await placeOrder(tokenMua).expect(201);
    expect(res.body.data).toMatchObject({
      postId,
      amount: 1500000,
      status: 'pending',
    });

    const post = await http().get(`/v1/posts/${postId}`).expect(200);
    expect(post.body.data.status).toBe('reserved');
  });

  it('đặt mua lần hai trả 409 (QT2)', async () => {
    const res = await placeOrder(tokenMua).expect(409);
    expect(res.body.code).toBe('QT2_NOT_AVAILABLE');
  });
});
