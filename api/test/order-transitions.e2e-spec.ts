import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import request from 'supertest';
import { App } from 'supertest/types';
import { DataSource, EntityManager } from 'typeorm';
import { AppModule } from './../src/app.module';
import { configureApp } from './../src/configure-app';
import { Category } from './../src/categories/category.entity';
import { Order } from './../src/orders/order.entity';
import { Post } from './../src/posts/post.entity';

const PASSWORD = 'matkhau123';
const EMAIL_PREFIX = 'order-flow-e2e-';

type Action = 'confirm' | 'complete' | 'cancel';

const MISSING_ORDER_ID = '00000000-0000-4000-8000-000000000000';

describe('Order transitions (e2e)', () => {
  let app: INestApplication<App>;
  let dataSource: DataSource;
  let sellerToken: string;
  let buyerToken: string;
  let outsiderToken: string;
  let adminToken: string;
  let categoryId: string;

  const http = () => request(app.getHttpServer());

  const signUp = async (name: string, role?: string) => {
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
    return (
      await http()
        .post('/v1/auth/login')
        .send({ email, password: PASSWORD })
        .expect(200)
    ).body.accessToken as string;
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

    sellerToken = await signUp('seller');
    buyerToken = await signUp('buyer');
    outsiderToken = await signUp('outsider');
    adminToken = await signUp('admin', 'admin');
    categoryId = (await dataSource.getRepository(Category).findOneByOrFail({}))
      .id;
  });

  afterAll(async () => {
    const users = 'SELECT id FROM users WHERE email LIKE $1';
    const pattern = [`${EMAIL_PREFIX}%`];
    await dataSource.query(
      `DELETE FROM order_status_history WHERE order_id IN (SELECT id FROM orders WHERE buyer_id IN (${users}))`,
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
    await dataSource.query('DELETE FROM users WHERE email LIKE $1', pattern);
    await app.close();
  });

  const createPost = async () =>
    (
      await http()
        .post('/v1/posts')
        .set('Authorization', `Bearer ${sellerToken}`)
        .send({ title: 'Xe dap cu', price: 1500000, categoryId })
        .expect(201)
    ).body.data.id as string;

  const placeOrder = async (postId: string) =>
    (
      await http()
        .post('/v1/orders')
        .set('Authorization', `Bearer ${buyerToken}`)
        .send({ postId })
        .expect(201)
    ).body.data.id as string;

  const actorToken = (action: Action) =>
    action === 'confirm' ? sellerToken : buyerToken;

  const act = (orderId: string, action: Action, token = actorToken(action)) =>
    http()
      .patch(`/v1/orders/${orderId}/${action}`)
      .set('Authorization', `Bearer ${token}`);

  const newOrder = async (...steps: Action[]) => {
    const postId = await createPost();
    const orderId = await placeOrder(postId);
    for (const step of steps) await act(orderId, step).expect(200);
    return { postId, orderId };
  };

  const postStatus = async (postId: string) =>
    (
      await dataSource.query<{ status: string }[]>(
        'SELECT status FROM posts WHERE id = $1',
        [postId],
      )
    )[0].status;

  const orderStatus = async (orderId: string) =>
    (
      await dataSource.query<{ status: string }[]>(
        'SELECT status FROM orders WHERE id = $1',
        [orderId],
      )
    )[0].status;

  const historyOf = (orderId: string) =>
    dataSource.query<{ from: string; to: string; actor: string }[]>(
      `SELECT h.from_status AS "from", h.to_status AS "to",
              CASE h.actor_id WHEN p.seller_id THEN 'seller'
                              WHEN o.buyer_id THEN 'buyer' END AS actor
         FROM order_status_history h
         JOIN orders o ON o.id = h.order_id
         JOIN posts p ON p.id = o.post_id
        WHERE h.order_id = $1
        ORDER BY h.created_at, h.id`,
      [orderId],
    );

  describe('lịch sử chuyển trạng thái', () => {
    it('mỗi lần chuyển ghi một dòng: trạng thái cũ, mới và người thực hiện', async () => {
      const { orderId } = await newOrder('confirm', 'complete');

      expect(await historyOf(orderId)).toEqual([
        { from: 'pending', to: 'confirmed', actor: 'seller' },
        { from: 'confirmed', to: 'completed', actor: 'buyer' },
      ]);
    });

    it('người bán hủy: ghi đúng người bán', async () => {
      const { orderId } = await newOrder();

      await act(orderId, 'cancel', sellerToken).expect(200);

      expect(await historyOf(orderId)).toEqual([
        { from: 'pending', to: 'cancelled', actor: 'seller' },
      ]);
    });

    it('bị chặn bởi QT4 hoặc 403 thì không ghi lịch sử', async () => {
      const { orderId } = await newOrder('cancel');

      await act(orderId, 'confirm').expect(409);
      await act(orderId, 'cancel', outsiderToken).expect(403);

      expect(await historyOf(orderId)).toHaveLength(1);
    });

    it('rollback thì lịch sử cũng không còn', async () => {
      const { orderId } = await newOrder('confirm');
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
        await act(orderId, 'complete').expect(500);
      } finally {
        spy.mockRestore();
      }

      expect(await historyOf(orderId)).toEqual([
        { from: 'pending', to: 'confirmed', actor: 'seller' },
      ]);
    });

    it('hai confirm cùng lúc chỉ ghi một dòng', async () => {
      const { orderId } = await newOrder();

      await Promise.all([act(orderId, 'confirm'), act(orderId, 'confirm')]);

      expect(await historyOf(orderId)).toHaveLength(1);
    });
  });

  describe('chuyển hợp lệ', () => {
    it('confirm: pending -> confirmed, tin vẫn reserved', async () => {
      const { postId, orderId } = await newOrder();

      const res = await act(orderId, 'confirm').expect(200);

      expect(res.body.data).toMatchObject({ id: orderId, status: 'confirmed' });
      expect(await postStatus(postId)).toBe('reserved');
    });

    it('complete: confirmed -> completed, tin sang sold', async () => {
      const { postId, orderId } = await newOrder('confirm');

      const res = await act(orderId, 'complete').expect(200);

      expect(res.body.data.status).toBe('completed');
      expect(await postStatus(postId)).toBe('sold');
    });

    it.each<[string, Action[]]>([
      ['pending', []],
      ['confirmed', ['confirm']],
    ])(
      'cancel từ %s: đơn cancelled, tin về available',
      async (_from, steps) => {
        const { postId, orderId } = await newOrder(...steps);

        const res = await act(orderId, 'cancel').expect(200);

        expect(res.body.data.status).toBe('cancelled');
        expect(await postStatus(postId)).toBe('available');
      },
    );

    it('hủy xong thì đặt mua lại được', async () => {
      const { postId } = await newOrder('cancel');

      await placeOrder(postId);

      expect(await postStatus(postId)).toBe('reserved');
    });
  });

  describe('QT4: chuyển sai sơ đồ', () => {
    it.each<[Action, Action[], string]>([
      ['complete', [], 'pending'],
      ['confirm', ['confirm'], 'confirmed'],
      ['confirm', ['confirm', 'complete'], 'completed'],
      ['complete', ['confirm', 'complete'], 'completed'],
      ['cancel', ['confirm', 'complete'], 'completed'],
      ['confirm', ['cancel'], 'cancelled'],
      ['complete', ['cancel'], 'cancelled'],
      ['cancel', ['cancel'], 'cancelled'],
    ])('%s khi đơn đang ở bước %j trả 409', async (action, steps, from) => {
      const { postId, orderId } = await newOrder(...steps);
      const postBefore = await postStatus(postId);

      const res = await act(orderId, action).expect(409);

      expect(res.body).toMatchObject({
        code: 'QT4_INVALID_TRANSITION',
        message: `Không thể ${action} đơn đang ở ${from} (QT4)`,
      });
      expect(await orderStatus(orderId)).toBe(from);
      expect(await postStatus(postId)).toBe(postBefore);
    });
  });

  describe('ai được làm gì', () => {
    it.each<[string, () => string]>([
      ['người bán', () => sellerToken],
      ['người mua', () => buyerToken],
    ])('%s hủy được đơn', async (_who, token) => {
      const { orderId } = await newOrder();

      const res = await act(orderId, 'cancel', token()).expect(200);

      expect(res.body.data.status).toBe('cancelled');
    });

    it.each<[Action, Action[], string, () => string]>([
      ['confirm', [], 'người mua', () => buyerToken],
      ['complete', ['confirm'], 'người bán', () => sellerToken],
      ['confirm', [], 'người ngoài', () => outsiderToken],
      ['complete', ['confirm'], 'người ngoài', () => outsiderToken],
      ['cancel', [], 'người ngoài', () => outsiderToken],
      ['confirm', [], 'quản trị viên', () => adminToken],
      ['cancel', [], 'quản trị viên', () => adminToken],
    ])('%s ở bước %j bởi %s trả 403', async (action, steps, _who, token) => {
      const { postId, orderId } = await newOrder(...steps);
      const orderBefore = await orderStatus(orderId);
      const postBefore = await postStatus(postId);

      const res = await act(orderId, action, token()).expect(403);

      expect(res.body.code).toBe('NOT_ORDER_PARTY');
      expect(await orderStatus(orderId)).toBe(orderBefore);
      expect(await postStatus(postId)).toBe(postBefore);
    });

    it('người ngoài gọi trên đơn đã kết thúc vẫn nhận 403, không phải 409', async () => {
      const { orderId } = await newOrder('cancel');

      const res = await act(orderId, 'cancel', outsiderToken).expect(403);

      expect(res.body.code).toBe('NOT_ORDER_PARTY');
    });
  });

  describe('đồng thời', () => {
    it('hai request confirm cùng lúc: đúng một 200, một 409 QT4', async () => {
      for (let round = 0; round < 5; round++) {
        const { postId, orderId } = await newOrder();

        const results = await Promise.all([
          act(orderId, 'confirm'),
          act(orderId, 'confirm'),
        ]);

        expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
        expect(results.find((r) => r.status === 409)?.body.code).toBe(
          'QT4_INVALID_TRANSITION',
        );
        expect(await orderStatus(orderId)).toBe('confirmed');
        expect(await postStatus(postId)).toBe('reserved');
      }
    });

    it('confirm và cancel cùng lúc: kết cục nào cũng hợp lệ, đơn cuối luôn cancelled', async () => {
      for (let round = 0; round < 5; round++) {
        const { postId, orderId } = await newOrder();

        const [confirm, cancel] = await Promise.all([
          act(orderId, 'confirm'),
          act(orderId, 'cancel'),
        ]);

        expect(cancel.status).toBe(200);
        expect([200, 409]).toContain(confirm.status);
        expect(await orderStatus(orderId)).toBe('cancelled');
        expect(await postStatus(postId)).toBe('available');
      }
    });

    it('complete và cancel cùng lúc: chỉ một bên thắng, tin khớp với đơn', async () => {
      for (let round = 0; round < 5; round++) {
        const { postId, orderId } = await newOrder('confirm');

        const [a, b] = await Promise.all([
          act(orderId, 'complete'),
          act(orderId, 'cancel'),
        ]);

        expect([a.status, b.status].sort()).toEqual([200, 409]);
        const order = await orderStatus(orderId);
        const post = await postStatus(postId);
        expect([order, post]).toEqual(
          order === 'completed'
            ? ['completed', 'sold']
            : ['cancelled', 'available'],
        );
      }
    });
  });

  describe('transaction', () => {
    it.each<Action>(['complete', 'cancel'])(
      '%s: lưu tin lỗi thì rollback, đơn và tin giữ nguyên',
      async (action) => {
        const { postId, orderId } = await newOrder('confirm');
        const save = EntityManager.prototype.save;
        const spy = jest
          .spyOn(EntityManager.prototype, 'save')
          .mockImplementation(function (
            this: EntityManager,
            ...args: unknown[]
          ) {
            if (args[0] instanceof Post) {
              return Promise.reject(new Error('loi gia lap khi luu tin'));
            }
            return (save as (...a: unknown[]) => Promise<unknown>).apply(
              this,
              args,
            );
          });

        try {
          await act(orderId, action).expect(500);
        } finally {
          spy.mockRestore();
        }

        expect(await orderStatus(orderId)).toBe('confirmed');
        expect(await postStatus(postId)).toBe('reserved');
      },
    );
  });

  describe('GET /v1/orders/:id/history', () => {
    const getHistory = (orderId: string, token?: string) => {
      const req = http().get(`/v1/orders/${orderId}/history`);
      return token ? req.set('Authorization', `Bearer ${token}`) : req;
    };

    it.each<[string, () => string]>([
      ['người mua', () => buyerToken],
      ['người bán', () => sellerToken],
    ])('%s xem lịch sử theo thứ tự thời gian', async (_who, token) => {
      const { orderId } = await newOrder('confirm', 'complete');

      const res = await getHistory(orderId, token()).expect(200);

      const rows = res.body.data as Record<string, unknown>[];
      expect(rows.map((r) => [r.fromStatus, r.toStatus])).toEqual([
        ['pending', 'confirmed'],
        ['confirmed', 'completed'],
      ]);
      expect(Object.keys(rows[0]).sort()).toEqual([
        'actorId',
        'createdAt',
        'fromStatus',
        'id',
        'toStatus',
      ]);
    });

    it('cancel bắt đầu trước nhưng ghi sau confirm: lịch sử vẫn đúng thứ tự', async () => {
      const { orderId } = await newOrder();
      const findOneBy = EntityManager.prototype.findOneBy;
      let entered!: () => void;
      let release!: () => void;
      const cancelEntered = new Promise<void>((r) => (entered = r));
      const gate = new Promise<void>((r) => (release = r));
      let held = false;
      const spy = jest
        .spyOn(EntityManager.prototype, 'findOneBy')
        .mockImplementation(async function (
          this: EntityManager,
          ...args: unknown[]
        ) {
          if (args[0] === Order && !held) {
            held = true;
            entered();
            await gate;
          }
          return (
            findOneBy as (...a: unknown[]) => Promise<Order | null>
          ).apply(this, args);
        });

      try {
        const cancel = act(orderId, 'cancel').then((r) => r);
        await cancelEntered;
        await act(orderId, 'confirm').expect(200);
        release();
        expect((await cancel).status).toBe(200);
      } finally {
        spy.mockRestore();
      }

      const res = await getHistory(orderId, buyerToken).expect(200);
      const rows = res.body.data as Record<string, unknown>[];
      expect(rows.map((r) => [r.fromStatus, r.toStatus])).toEqual([
        ['pending', 'confirmed'],
        ['confirmed', 'cancelled'],
      ]);
    });

    it('đơn chưa chuyển trạng thái nào trả mảng rỗng', async () => {
      const { orderId } = await newOrder();

      const res = await getHistory(orderId, buyerToken).expect(200);

      expect(res.body.data).toEqual([]);
    });

    it.each<[string, () => string]>([
      ['người ngoài', () => outsiderToken],
      ['quản trị viên', () => adminToken],
    ])('%s xem trả 403 NOT_ORDER_PARTY', async (_who, token) => {
      const { orderId } = await newOrder('confirm');

      const res = await getHistory(orderId, token()).expect(403);

      expect(res.body.code).toBe('NOT_ORDER_PARTY');
    });

    it('đơn không tồn tại trả 404 ORDER_NOT_FOUND', async () => {
      const res = await getHistory(MISSING_ORDER_ID, buyerToken).expect(404);

      expect(res.body.code).toBe('ORDER_NOT_FOUND');
    });

    it('không có token trả 401', async () => {
      const { orderId } = await newOrder();

      await getHistory(orderId).expect(401);
    });
  });

  describe('GET /v1/orders/:id', () => {
    const getOrder = (orderId: string, token?: string) => {
      const req = http().get(`/v1/orders/${orderId}`);
      return token ? req.set('Authorization', `Bearer ${token}`) : req;
    };

    it.each<[string, () => string]>([
      ['người mua', () => buyerToken],
      ['người bán', () => sellerToken],
    ])('%s xem được chi tiết đơn', async (_who, token) => {
      const { postId, orderId } = await newOrder('confirm');

      const res = await getOrder(orderId, token()).expect(200);

      expect(res.body.data).toMatchObject({
        id: orderId,
        postId,
        amount: 1500000,
        status: 'confirmed',
      });
    });

    it.each<[string, () => string]>([
      ['người ngoài', () => outsiderToken],
      ['quản trị viên', () => adminToken],
    ])('%s xem trả 403 NOT_ORDER_PARTY', async (_who, token) => {
      const { orderId } = await newOrder();

      const res = await getOrder(orderId, token()).expect(403);

      expect(res.body.code).toBe('NOT_ORDER_PARTY');
    });

    it('đơn không tồn tại trả 404 ORDER_NOT_FOUND', async () => {
      const res = await getOrder(MISSING_ORDER_ID, buyerToken).expect(404);

      expect(res.body.code).toBe('ORDER_NOT_FOUND');
    });

    it('id không phải uuid trả 400', () =>
      getOrder('khong-phai-uuid', buyerToken).expect(400));

    it('không có token trả 401', async () => {
      const { orderId } = await newOrder();

      await getOrder(orderId).expect(401);
    });
  });

  describe('lỗi đầu vào', () => {
    it('không có PATCH /v1/orders/:id nhận status từ body', async () => {
      const { orderId } = await newOrder();

      await http()
        .patch(`/v1/orders/${orderId}`)
        .set('Authorization', `Bearer ${buyerToken}`)
        .send({ status: 'completed' })
        .expect(404);

      expect(await orderStatus(orderId)).toBe('pending');
    });

    it('đơn không tồn tại trả 404 ORDER_NOT_FOUND', async () => {
      const res = await act(MISSING_ORDER_ID, 'confirm').expect(404);

      expect(res.body.code).toBe('ORDER_NOT_FOUND');
    });

    it('id không phải uuid trả 400', () =>
      act('khong-phai-uuid', 'confirm').expect(400));

    it('hành động lạ trả 404', async () => {
      const { orderId } = await newOrder();

      await http()
        .patch(`/v1/orders/${orderId}/ship`)
        .set('Authorization', `Bearer ${sellerToken}`)
        .expect(404);
    });

    it('không có token trả 401', async () => {
      const { orderId } = await newOrder();

      await http().patch(`/v1/orders/${orderId}/confirm`).expect(401);
    });
  });
});
