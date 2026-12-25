import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import request from 'supertest';
import { App } from 'supertest/types';
import { DataSource, EntityManager } from 'typeorm';
import { AppModule } from './../src/app.module';
import { configureApp } from './../src/configure-app';
import { Category } from './../src/categories/category.entity';
import { Post } from './../src/posts/post.entity';
import { PostsService } from './../src/posts/posts.service';

const PASSWORD = 'matkhau123';
const EMAIL_PREFIX = 'orders-e2e-';

describe('Orders (e2e)', () => {
  let app: INestApplication<App>;
  let dataSource: DataSource;
  let sellerToken: string;
  let buyerToken: string;
  let buyerId: string;
  let otherBuyerToken: string;
  let categoryId: string;

  const http = () => request(app.getHttpServer());

  const signUp = async (name: string) => {
    const email = `${EMAIL_PREFIX}${name}-${Date.now()}@example.com`;
    const id = (
      await http()
        .post('/v1/auth/register')
        .send({ email, password: PASSWORD, displayName: name })
        .expect(201)
    ).body.id as string;
    const token = (
      await http()
        .post('/v1/auth/login')
        .send({ email, password: PASSWORD })
        .expect(200)
    ).body.accessToken as string;
    return { id, token };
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

    ({ token: sellerToken } = await signUp('seller'));
    ({ id: buyerId, token: buyerToken } = await signUp('buyer'));
    ({ token: otherBuyerToken } = await signUp('other'));
    categoryId = (await dataSource.getRepository(Category).findOneByOrFail({}))
      .id;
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

  const createPost = async (price = 1500000) =>
    (
      await http()
        .post('/v1/posts')
        .set('Authorization', `Bearer ${sellerToken}`)
        .send({ title: 'Xe dap cu', price, categoryId })
        .expect(201)
    ).body.data.id as string;

  const placeOrder = (body: Record<string, unknown>, token = buyerToken) =>
    http()
      .post('/v1/orders')
      .set('Authorization', `Bearer ${token}`)
      .send(body);

  const placeOrderWithKey = (postId: string, key: string, token = buyerToken) =>
    placeOrder({ postId }, token).set('Idempotency-Key', key);

  const newKey = () => `key-${Date.now()}-${Math.random()}`;

  const postStatus = async (postId: string) =>
    (
      await dataSource.query<{ status: string }[]>(
        'SELECT status FROM posts WHERE id = $1',
        [postId],
      )
    )[0].status;

  const ordersOf = (postId: string) =>
    dataSource.query<{ status: string; amount: string; buyer_id: string }[]>(
      'SELECT status, amount, buyer_id FROM orders WHERE post_id = $1',
      [postId],
    );

  describe('POST /v1/orders', () => {
    it('đặt mua: 201, đơn pending, tin chuyển reserved', async () => {
      const postId = await createPost(1500000);

      const res = await placeOrder({ postId }).expect(201);

      expect(res.body.data).toMatchObject({
        postId,
        buyerId,
        amount: 1500000,
        status: 'pending',
      });
      expect(res.body.data.id).toEqual(expect.any(String));
      expect(await postStatus(postId)).toBe('reserved');
      expect(await ordersOf(postId)).toEqual([
        { status: 'pending', amount: '1500000', buyer_id: buyerId },
      ]);
    });

    it('người bán sửa tin bằng bản đọc cũ đúng lúc có người đặt: tin vẫn reserved', async () => {
      const postId = await createPost();
      const postsService = app.get(PostsService);
      const stalePost = await postsService.findOne(postId);
      await placeOrder({ postId }).expect(201);

      const updated = await postsService.update(stalePost, {
        title: 'Xe dap da sua',
      });

      expect(updated).toMatchObject({
        title: 'Xe dap da sua',
        status: 'reserved',
      });
      expect(await postStatus(postId)).toBe('reserved');
      expect(await ordersOf(postId)).toMatchObject([{ status: 'pending' }]);
    });

    it('sửa tin với body rỗng: 200, tin giữ nguyên', async () => {
      const postId = await createPost(300000);

      const res = await http()
        .patch(`/v1/posts/${postId}`)
        .set('Authorization', `Bearer ${sellerToken}`)
        .send({})
        .expect(200);

      expect(res.body.data).toMatchObject({
        id: postId,
        title: 'Xe dap cu',
        price: 300000,
        status: 'available',
      });
    });

    it('người bán đổi giá sau khi đặt: amount của đơn giữ nguyên', async () => {
      const postId = await createPost(200000);
      await placeOrder({ postId }).expect(201);

      await http()
        .patch(`/v1/posts/${postId}`)
        .set('Authorization', `Bearer ${sellerToken}`)
        .send({ price: 999000 })
        .expect(200);

      expect((await ordersOf(postId))[0].amount).toBe('200000');
    });

    it('QT1 mua tin của chính mình: 400 QT1_SELF_PURCHASE, không tạo đơn', async () => {
      const postId = await createPost();

      const res = await placeOrder({ postId }, sellerToken).expect(400);

      expect(res.body.code).toBe('QT1_SELF_PURCHASE');
      expect(await ordersOf(postId)).toEqual([]);
      expect(await postStatus(postId)).toBe('available');
    });

    it('QT1 kiểm trước QT2: tin của mình đã reserved vẫn là 400', async () => {
      const postId = await createPost();
      await placeOrder({ postId }).expect(201);

      const res = await placeOrder({ postId }, sellerToken).expect(400);
      expect(res.body.code).toBe('QT1_SELF_PURCHASE');
    });

    it('QT2 tin đã reserved: 409 QT2_NOT_AVAILABLE', async () => {
      const postId = await createPost();
      await placeOrder({ postId }).expect(201);

      const res = await placeOrder({ postId }, otherBuyerToken).expect(409);

      expect(res.body.code).toBe('QT2_NOT_AVAILABLE');
      expect(await ordersOf(postId)).toHaveLength(1);
    });

    it('QT2 tin đã sold: 409 QT2_NOT_AVAILABLE', async () => {
      const postId = await createPost();
      await dataSource.query("UPDATE posts SET status = 'sold' WHERE id = $1", [
        postId,
      ]);

      const res = await placeOrder({ postId }).expect(409);
      expect(res.body.code).toBe('QT2_NOT_AVAILABLE');
      expect(await ordersOf(postId)).toEqual([]);
    });

    it.each(['pending', 'confirmed'])(
      'QT3 tin còn đơn %s: 409 QT3_ORDER_EXISTS, tin không đổi',
      async (status) => {
        const postId = await createPost();
        await dataSource.query(
          'INSERT INTO orders (buyer_id, post_id, amount, status) VALUES ($1, $2, 1, $3)',
          [buyerId, postId, status],
        );

        const res = await placeOrder({ postId }, otherBuyerToken).expect(409);

        expect(res.body.code).toBe('QT3_ORDER_EXISTS');
        expect(await ordersOf(postId)).toHaveLength(1);
        expect(await postStatus(postId)).toBe('available');
      },
    );

    it.each(['cancelled', 'completed'])(
      'QT3 đơn cũ %s không tính là đang hoạt động: vẫn đặt mua được',
      async (status) => {
        const postId = await createPost();
        await dataSource.query(
          'INSERT INTO orders (buyer_id, post_id, amount, status) VALUES ($1, $2, 1, $3)',
          [buyerId, postId, status],
        );

        await placeOrder({ postId }, otherBuyerToken).expect(201);
        expect(await ordersOf(postId)).toHaveLength(2);
      },
    );

    it('bước đổi trạng thái tin lỗi: rollback, không còn đơn trỏ tới tin available', async () => {
      const postId = await createPost();
      const save = EntityManager.prototype.save;
      const spy = jest
        .spyOn(EntityManager.prototype, 'save')
        .mockImplementation(function (this: EntityManager, ...args: unknown[]) {
          if (args[0] instanceof Post) {
            return Promise.reject(new Error('loi gia lap khi luu tin'));
          }
          return (save as (...a: unknown[]) => Promise<unknown>).apply(
            this,
            args,
          );
        });

      try {
        await placeOrder({ postId }).expect(500);
      } finally {
        spy.mockRestore();
      }

      expect(await ordersOf(postId)).toEqual([]);
      expect(await postStatus(postId)).toBe('available');
    });

    it('hai người mua cùng lúc, lặp 5 lần: đúng một 201, một 409 QT2_NOT_AVAILABLE', async () => {
      for (let round = 0; round < 5; round++) {
        const postId = await createPost();

        const results = await Promise.all([
          placeOrder({ postId }, buyerToken),
          placeOrder({ postId }, otherBuyerToken),
        ]);

        expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
        expect(results.find((r) => r.status === 409)?.body.code).toBe(
          'QT2_NOT_AVAILABLE',
        );
        expect(await ordersOf(postId)).toHaveLength(1);
      }
    });

    it('CSDL chặn hai đơn đang hoạt động cho một tin: lỗi 23505', async () => {
      const postId = await createPost();
      const insert = (status: string) =>
        dataSource.query(
          'INSERT INTO orders (buyer_id, post_id, amount, status) VALUES ($1, $2, 1, $3)',
          [buyerId, postId, status],
        );
      await insert('cancelled');
      await insert('completed');
      await insert('pending');

      await expect(insert('confirmed')).rejects.toMatchObject({
        driverError: { code: '23505', constraint: 'uq_orders_active_post' },
      });
      expect(await ordersOf(postId)).toHaveLength(3);
    });

    it('kiểm QT3 trong code bị lọt, CSDL chặn: 409 QT3_ORDER_EXISTS thay vì 500', async () => {
      const postId = await createPost();
      await dataSource.query(
        "INSERT INTO orders (buyer_id, post_id, amount, status) VALUES ($1, $2, 1, 'pending')",
        [buyerId, postId],
      );
      const spy = jest
        .spyOn(EntityManager.prototype, 'existsBy')
        .mockResolvedValue(false);

      try {
        const res = await placeOrder({ postId }, otherBuyerToken).expect(409);
        expect(res.body.code).toBe('QT3_ORDER_EXISTS');
      } finally {
        spy.mockRestore();
      }

      expect(await ordersOf(postId)).toHaveLength(1);
      expect(await postStatus(postId)).toBe('available');
    });

    it('tin không tồn tại: 400 POST_NOT_FOUND', async () => {
      const res = await placeOrder({
        postId: '00000000-0000-4000-8000-000000000000',
      }).expect(400);
      expect(res.body.code).toBe('POST_NOT_FOUND');
    });

    it.each([
      ['thiếu postId', {}, 'postId must be a UUID'],
      ['postId không phải uuid', { postId: 'abc' }, 'postId must be a UUID'],
    ])('%s: 400', async (_label, body, message) => {
      const res = await placeOrder(body).expect(400);
      expect(res.body.message).toContain(message);
    });

    it.each([
      ['buyerId', { buyerId: '00000000-0000-4000-8000-000000000000' }],
      ['amount', { amount: 1 }],
      ['status', { status: 'completed' }],
    ])('client gửi kèm %s: 400', async (field, extra) => {
      const postId = await createPost();

      const res = await placeOrder({ postId, ...extra }).expect(400);

      expect(res.body.message).toContain(`property ${field} should not exist`);
      expect(await ordersOf(postId)).toEqual([]);
    });

    it('không có token: 401', async () => {
      const postId = await createPost();
      await http().post('/v1/orders').send({ postId }).expect(401);
    });
  });

  describe('Idempotency-Key', () => {
    it('gửi lại cùng khoá: trả cùng một đơn, bảng orders chỉ có một dòng', async () => {
      const postId = await createPost();
      const key = newKey();

      const first = await placeOrderWithKey(postId, key).expect(201);
      const again = await placeOrderWithKey(postId, key).expect(201);

      expect(again.body.data).toEqual(first.body.data);
      expect(await ordersOf(postId)).toHaveLength(1);
    });

    it('gửi lại cùng khoá đồng thời: cả hai nhận cùng một đơn', async () => {
      for (let round = 0; round < 5; round++) {
        const postId = await createPost();
        const key = newKey();

        const [a, b] = await Promise.all([
          placeOrderWithKey(postId, key),
          placeOrderWithKey(postId, key),
        ]);

        expect([a.status, b.status]).toEqual([201, 201]);
        expect(a.body.data.id).toBe(b.body.data.id);
        expect(await ordersOf(postId)).toHaveLength(1);
      }
    });

    it('cùng khoá nhưng postId khác: 422 IDEMPOTENCY_KEY_REUSED, không tạo đơn cho tin mới', async () => {
      const key = newKey();
      const firstPostId = await createPost();
      const otherPostId = await createPost();
      await placeOrderWithKey(firstPostId, key).expect(201);

      const res = await placeOrderWithKey(otherPostId, key).expect(422);

      expect(res.body.code).toBe('IDEMPOTENCY_KEY_REUSED');
      expect(await ordersOf(otherPostId)).toEqual([]);
      expect(await postStatus(otherPostId)).toBe('available');
      expect(await ordersOf(firstPostId)).toHaveLength(1);
    });

    it('cùng khoá, postId khác, lọt bước kiểm trong transaction và CSDL chặn: vẫn 422', async () => {
      const key = newKey();
      const otherPostId = await createPost();
      await placeOrderWithKey(await createPost(), key).expect(201);
      const spy = jest
        .spyOn(EntityManager.prototype, 'findOneBy')
        .mockResolvedValueOnce(null);

      try {
        const res = await placeOrderWithKey(otherPostId, key).expect(422);
        expect(res.body.code).toBe('IDEMPOTENCY_KEY_REUSED');
      } finally {
        spy.mockRestore();
      }

      expect(await ordersOf(otherPostId)).toEqual([]);
      expect(await postStatus(otherPostId)).toBe('available');
    });

    it('cùng khoá, hai tin khác nhau gửi đồng thời: đúng một 201, một 422', async () => {
      for (let round = 0; round < 5; round++) {
        const key = newKey();
        const postIds = [await createPost(), await createPost()];

        const results = await Promise.all(
          postIds.map((postId) => placeOrderWithKey(postId, key)),
        );

        expect(results.map((r) => r.status).sort()).toEqual([201, 422]);
        const orders = (await Promise.all(postIds.map(ordersOf))).flat();
        expect(orders).toHaveLength(1);
      }
    });

    it('khoá khác nhau là hai ý định khác nhau: lần hai 409 QT2', async () => {
      const postId = await createPost();
      await placeOrderWithKey(postId, newKey()).expect(201);

      const res = await placeOrderWithKey(postId, newKey()).expect(409);
      expect(res.body.code).toBe('QT2_NOT_AVAILABLE');
    });

    it('không gửi khoá: hành vi như cũ, lần hai 409 QT2', async () => {
      const postId = await createPost();
      await placeOrder({ postId }).expect(201);

      const res = await placeOrder({ postId }).expect(409);
      expect(res.body.code).toBe('QT2_NOT_AVAILABLE');
    });

    it('người khác dùng trùng khoá: không nhận được đơn của người kia', async () => {
      const key = newKey();
      const mine = (
        await placeOrderWithKey(await createPost(), key).expect(201)
      ).body.data;

      const otherPostId = await createPost();
      const theirs = (
        await placeOrderWithKey(otherPostId, key, otherBuyerToken).expect(201)
      ).body.data;

      expect(theirs.id).not.toBe(mine.id);
      expect(theirs.postId).toBe(otherPostId);
    });

    it('CSDL chặn cùng người mua, cùng khoá: lỗi 23505', async () => {
      const key = newKey();
      const insert = async () =>
        dataSource.query(
          'INSERT INTO orders (buyer_id, post_id, amount, status, idempotency_key) VALUES ($1, $2, 1, $3, $4)',
          [buyerId, await createPost(), 'cancelled', key],
        );
      await insert();

      await expect(insert()).rejects.toMatchObject({
        driverError: {
          code: '23505',
          constraint: 'uq_orders_buyer_idempotency_key',
        },
      });
    });

    it.each([
      ['rỗng', ''],
      ['dài quá 100 ký tự', 'k'.repeat(101)],
    ])('khoá %s: 400', async (_label, key) => {
      const postId = await createPost();

      const res = await placeOrderWithKey(postId, key).expect(400);

      expect(res.body.message).toContain('idempotency-key');
      expect(await ordersOf(postId)).toEqual([]);
    });
  });

  describe('GET /v1/orders', () => {
    const listOrders = (token: string, query: Record<string, unknown> = {}) =>
      http()
        .get('/v1/orders')
        .set('Authorization', `Bearer ${token}`)
        .query(query);

    it('chỉ trả đơn của chính tài khoản đang gọi', async () => {
      const mine = (
        await placeOrder({ postId: await createPost() }).expect(201)
      ).body.data.id as string;
      const theirs = (
        await placeOrder(
          { postId: await createPost() },
          otherBuyerToken,
        ).expect(201)
      ).body.data.id as string;

      const res = await listOrders(buyerToken, { limit: 50 }).expect(200);

      const ids = res.body.data.map((o: { id: string }) => o.id);
      expect(ids).toContain(mine);
      expect(ids).not.toContain(theirs);
      expect(
        res.body.data.every((o: { buyerId: string }) => o.buyerId === buyerId),
      ).toBe(true);
      const [{ count }] = await dataSource.query<{ count: number }[]>(
        'SELECT COUNT(*)::int AS count FROM orders WHERE buyer_id = $1',
        [buyerId],
      );
      expect(res.body.meta.total).toBe(count);
    });

    it('phân trang: mới nhất trước, meta đúng như bài 6', async () => {
      const pager = await signUp('pager');
      const ids: string[] = [];
      for (let i = 0; i < 3; i++) {
        ids.push(
          (
            await placeOrder(
              { postId: await createPost() },
              pager.token,
            ).expect(201)
          ).body.data.id as string,
        );
      }

      const page1 = await listOrders(pager.token, { page: 1, limit: 2 }).expect(
        200,
      );
      const page2 = await listOrders(pager.token, { page: 2, limit: 2 }).expect(
        200,
      );

      expect(page1.body.data.map((o: { id: string }) => o.id)).toEqual([
        ids[2],
        ids[1],
      ]);
      expect(page2.body.data.map((o: { id: string }) => o.id)).toEqual([
        ids[0],
      ]);
      expect(page1.body.meta).toMatchObject({
        page: 1,
        limit: 2,
        total: 3,
        totalPages: 2,
      });
    });

    it('chưa có đơn nào: data rỗng, total 0', async () => {
      const empty = await signUp('empty');
      const res = await listOrders(empty.token).expect(200);
      expect(res.body.data).toEqual([]);
      expect(res.body.meta).toMatchObject({ page: 1, limit: 20, total: 0 });
    });

    it.each([
      ['limit=51', { limit: 51 }, 'limit must not be greater than 50'],
      ['page=0', { page: 0 }, 'page must not be less than 1'],
      [
        'tham số lạ',
        { buyerId: '00000000-0000-4000-8000-000000000000' },
        'property buyerId should not exist',
      ],
    ])('%s: 400', async (_label, query, message) => {
      const res = await listOrders(buyerToken, query).expect(400);
      expect(res.body.message).toContain(message);
    });

    it('không có token: 401', async () => {
      await http().get('/v1/orders').expect(401);
    });
  });
});
