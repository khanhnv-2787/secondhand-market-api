import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import request from 'supertest';
import { App } from 'supertest/types';
import { DataSource } from 'typeorm';
import { AppModule } from './../src/app.module';
import { configureApp } from './../src/configure-app';
import { Category } from './../src/categories/category.entity';

const PASSWORD = 'matkhau123';
const EMAIL_PREFIX = 'admin-e2e-';
const MISSING_ID = '00000000-0000-4000-8000-000000000000';

type Account = { id: string; email: string; token: string };

describe('Admin (e2e)', () => {
  let app: INestApplication<App>;
  let dataSource: DataSource;
  let admin: Account;
  let member: Account;
  let buyer: Account;
  let categoryId: string;

  const http = () => request(app.getHttpServer());
  const login = (email: string, password = PASSWORD) =>
    http().post('/v1/auth/login').send({ email, password });

  const signUp = async (name: string, role?: string): Promise<Account> => {
    const email = `${EMAIL_PREFIX}${name}-${Date.now()}@example.com`;
    await http()
      .post('/v1/auth/register')
      .send({ email, password: PASSWORD, displayName: name })
      .expect(201);
    if (role) {
      await dataSource.query('UPDATE users SET role = $1 WHERE email = $2', [
        role,
        email,
      ]);
    }
    const token = (await login(email).expect(200)).body.accessToken as string;
    const [{ id }] = await dataSource.query<{ id: string }[]>(
      'SELECT id FROM users WHERE email = $1',
      [email],
    );
    return { id, email, token };
  };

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

    admin = await signUp('admin', 'admin');
    member = await signUp('member');
    buyer = await signUp('buyer');
    categoryId = (await dataSource.getRepository(Category).findOneByOrFail({}))
      .id;
  });

  afterAll(async () => {
    const users = 'SELECT id FROM users WHERE email LIKE $1';
    const orders = `SELECT id FROM orders WHERE buyer_id IN (${users})`;
    const pattern = [`${EMAIL_PREFIX}%`];
    await dataSource.query(
      `DELETE FROM reviews WHERE order_id IN (${orders})`,
      pattern,
    );
    await dataSource.query(
      `DELETE FROM order_status_history WHERE order_id IN (${orders})`,
      pattern,
    );
    await dataSource.query(
      `DELETE FROM orders WHERE buyer_id IN (${users})`,
      pattern,
    );
    await dataSource.query(
      `DELETE FROM posts WHERE seller_id IN (${users})`,
      pattern,
    );
    await dataSource.query(
      `DELETE FROM refresh_tokens WHERE user_id IN (${users})`,
      pattern,
    );
    await dataSource.query('DELETE FROM users WHERE email LIKE $1', pattern);
    await app.close();
  });

  const createPost = async (title = 'Dien thoai cu') =>
    (
      await http()
        .post('/v1/posts')
        .set('Authorization', `Bearer ${member.token}`)
        .send({ title, price: 2000000, categoryId })
        .expect(201)
    ).body.data.id as string;

  const placeOrder = (postId: string) =>
    http()
      .post('/v1/orders')
      .set('Authorization', `Bearer ${buyer.token}`)
      .send({ postId });

  const removePost = (postId: string, token?: string) => {
    const req = http().delete(`/v1/admin/posts/${postId}`);
    return token ? req.set('Authorization', `Bearer ${token}`) : req;
  };

  const lockUser = (userId: string, token?: string) => {
    const req = http().patch(`/v1/admin/users/${userId}/lock`);
    return token ? req.set('Authorization', `Bearer ${token}`) : req;
  };

  const deletedAtOf = async (postId: string) =>
    (
      await dataSource.query<{ deleted_at: Date | null }[]>(
        'SELECT deleted_at FROM posts WHERE id = $1',
        [postId],
      )
    )[0]?.deleted_at;

  const lockedAtOf = async (userId: string) =>
    (
      await dataSource.query<{ locked_at: Date | null }[]>(
        'SELECT locked_at FROM users WHERE id = $1',
        [userId],
      )
    )[0].locked_at;

  describe('ranh giới quyền', () => {
    it('member gỡ tin trả 403 FORBIDDEN_ROLE, tin còn nguyên', async () => {
      const postId = await createPost();

      const res = await removePost(postId, member.token).expect(403);

      expect(res.body.code).toBe('FORBIDDEN_ROLE');
      expect(await deletedAtOf(postId)).toBeNull();
    });

    it('member khoá tài khoản trả 403 FORBIDDEN_ROLE, tài khoản không bị khoá', async () => {
      const victim = await signUp('victim-by-member');

      const res = await lockUser(victim.id, member.token).expect(403);

      expect(res.body.code).toBe('FORBIDDEN_ROLE');
      expect(await lockedAtOf(victim.id)).toBeNull();
    });

    it.each<[string, () => request.Test]>([
      ['gỡ tin', () => removePost(MISSING_ID)],
      ['khoá tài khoản', () => lockUser(MISSING_ID)],
    ])('%s không có token trả 401', async (_name, call) => {
      await call().expect(401);
    });
  });

  describe('DELETE /v1/admin/posts/:id', () => {
    it('admin gỡ tin: 204, tin vẫn còn trong DB và có mốc deleted_at', async () => {
      const postId = await createPost();

      await removePost(postId, admin.token).expect(204);

      expect(await deletedAtOf(postId)).toBeInstanceOf(Date);
    });

    it('tin đã gỡ: xem chi tiết 404, không còn trong danh sách, không đặt mua được', async () => {
      const tag = `Go${Date.now()}`;
      const postId = await createPost(`Tin vi pham ${tag}`);

      await removePost(postId, admin.token).expect(204);

      await http().get(`/v1/posts/${postId}`).expect(404);
      const list = await http().get('/v1/posts').query({ q: tag }).expect(200);
      expect(list.body.data).toEqual([]);
      const order = await placeOrder(postId).expect(400);
      expect(order.body.code).toBe('POST_NOT_FOUND');
    });

    it('tin đã có đơn vẫn gỡ được; đơn cũ vẫn xem và hủy được', async () => {
      const postId = await createPost();
      const orderId = (await placeOrder(postId).expect(201)).body.data
        .id as string;

      await removePost(postId, admin.token).expect(204);

      await http()
        .get(`/v1/orders/${orderId}`)
        .set('Authorization', `Bearer ${buyer.token}`)
        .expect(200);
      const cancel = await http()
        .patch(`/v1/orders/${orderId}/cancel`)
        .set('Authorization', `Bearer ${buyer.token}`)
        .expect(200);
      expect(cancel.body.data.status).toBe('cancelled');
    });

    it('giao dịch xong rồi tin mới bị gỡ: người mua vẫn đánh giá được', async () => {
      const postId = await createPost();
      const orderId = (await placeOrder(postId).expect(201)).body.data
        .id as string;
      for (const [action, token] of [
        ['confirm', member.token],
        ['complete', buyer.token],
      ]) {
        await http()
          .patch(`/v1/orders/${orderId}/${action}`)
          .set('Authorization', `Bearer ${token}`)
          .expect(200);
      }
      await removePost(postId, admin.token).expect(204);

      const res = await http()
        .post('/v1/reviews')
        .set('Authorization', `Bearer ${buyer.token}`)
        .send({ orderId, stars: 4 })
        .expect(201);

      expect(res.body.data.revieweeId).toBe(member.id);
    });

    it.each<[string, () => Promise<string>]>([
      ['không tồn tại', () => Promise.resolve(MISSING_ID)],
      [
        'đã gỡ trước đó',
        async () => {
          const postId = await createPost();
          await removePost(postId, admin.token).expect(204);
          return postId;
        },
      ],
    ])('tin %s trả 404 POST_NOT_FOUND', async (_case, makeId) => {
      const res = await removePost(await makeId(), admin.token).expect(404);

      expect(res.body.code).toBe('POST_NOT_FOUND');
    });

    it('id không phải uuid trả 400', () =>
      removePost('khong-phai-uuid', admin.token).expect(400));
  });

  describe('GET /v1/admin/posts/:id', () => {
    const getAdminPost = (postId: string, token: string) =>
      http()
        .get(`/v1/admin/posts/${postId}`)
        .set('Authorization', `Bearer ${token}`);

    it('admin đọc được tin đã gỡ, kèm mốc deletedAt', async () => {
      const postId = await createPost();
      await removePost(postId, admin.token).expect(204);

      const res = await getAdminPost(postId, admin.token).expect(200);

      expect(res.body.data).toMatchObject({ id: postId });
      expect(new Date(res.body.data.deletedAt as string)).toEqual(
        await deletedAtOf(postId),
      );
    });

    it('tin chưa gỡ có deletedAt là null', async () => {
      const postId = await createPost();

      const res = await getAdminPost(postId, admin.token).expect(200);

      expect(res.body.data.deletedAt).toBeNull();
    });

    it('member gọi trả 403 FORBIDDEN_ROLE', async () => {
      const postId = await createPost();

      const res = await getAdminPost(postId, member.token).expect(403);

      expect(res.body.code).toBe('FORBIDDEN_ROLE');
    });

    it('tin không tồn tại trả 404 POST_NOT_FOUND', async () => {
      const res = await getAdminPost(MISSING_ID, admin.token).expect(404);

      expect(res.body.code).toBe('POST_NOT_FOUND');
    });
  });

  describe('PATCH /v1/admin/users/:id/lock', () => {
    it('admin khoá: 200, ghi mốc locked_at, không xoá người dùng', async () => {
      const victim = await signUp('victim');

      const res = await lockUser(victim.id, admin.token).expect(200);

      expect(res.body.data.id).toBe(victim.id);
      expect(new Date(res.body.data.lockedAt as string)).toEqual(
        await lockedAtOf(victim.id),
      );
    });

    it('tài khoản bị khoá đăng nhập đúng mật khẩu trả 401 ACCOUNT_LOCKED', async () => {
      const victim = await signUp('victim-login');
      await lockUser(victim.id, admin.token).expect(200);

      const res = await login(victim.email).expect(401);

      expect(res.body.code).toBe('ACCOUNT_LOCKED');
    });

    it('sai mật khẩu thì vẫn là INVALID_CREDENTIALS, không lộ việc bị khoá', async () => {
      const victim = await signUp('victim-wrong-pass');
      await lockUser(victim.id, admin.token).expect(200);

      const res = await login(victim.email, 'sai-mat-khau').expect(401);

      expect(res.body.code).toBe('INVALID_CREDENTIALS');
    });

    it('khoá thì thu hồi mọi refresh token của người đó', async () => {
      const victim = await signUp('victim-revoke');
      await login(victim.email).expect(200);

      await lockUser(victim.id, admin.token).expect(200);

      const rows = await dataSource.query<{ revoked_at: Date | null }[]>(
        'SELECT revoked_at FROM refresh_tokens WHERE user_id = $1',
        [victim.id],
      );
      expect(rows.length).toBeGreaterThanOrEqual(2);
      expect(rows.every((r) => r.revoked_at !== null)).toBe(true);
    });

    it('giới hạn: access token cấp trước khi khoá vẫn gọi được /auth/me', async () => {
      const victim = await signUp('victim-live-token');
      await lockUser(victim.id, admin.token).expect(200);

      await http()
        .get('/v1/auth/me')
        .set('Authorization', `Bearer ${victim.token}`)
        .expect(200);
    });

    it('refresh token cấp trước khi khoá không dùng được nữa', async () => {
      const victim = await signUp('victim-refresh');
      const { refreshToken } = (await login(victim.email).expect(200)).body;
      await lockUser(victim.id, admin.token).expect(200);

      const res = await http()
        .post('/v1/auth/refresh')
        .send({ refreshToken })
        .expect(401);

      expect(res.body.code).toBe('INVALID_REFRESH_TOKEN');
    });

    it('khoá lại lần hai giữ nguyên mốc khoá đầu tiên', async () => {
      const victim = await signUp('victim-twice');
      await lockUser(victim.id, admin.token).expect(200);
      const first = await lockedAtOf(victim.id);

      await lockUser(victim.id, admin.token).expect(200);

      expect(await lockedAtOf(victim.id)).toEqual(first);
    });

    it('người dùng không tồn tại trả 404 USER_NOT_FOUND', async () => {
      const res = await lockUser(MISSING_ID, admin.token).expect(404);

      expect(res.body.code).toBe('USER_NOT_FOUND');
    });

    it('id không phải uuid trả 400', () =>
      lockUser('khong-phai-uuid', admin.token).expect(400));
  });
});
