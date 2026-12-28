import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import request from 'supertest';
import { App } from 'supertest/types';
import { DataSource, EntityManager } from 'typeorm';
import { AppModule } from './../src/app.module';
import { configureApp } from './../src/configure-app';
import { Category } from './../src/categories/category.entity';
import { Review } from './../src/reviews/review.entity';
import { User } from './../src/users/user.entity';
import {
  addToAverage,
  recomputeRating,
} from './../src/reviews/reputation-score';

const PASSWORD = 'matkhau123';
const EMAIL_PREFIX = 'review-e2e-';
const MISSING_ORDER_ID = '00000000-0000-4000-8000-000000000000';

type Action = 'confirm' | 'complete' | 'cancel';
type Account = { id: string; token: string };

describe('Reviews (e2e)', () => {
  let app: INestApplication<App>;
  let dataSource: DataSource;
  let seller: Account;
  let buyer: Account;
  let outsider: Account;
  let categoryId: string;

  const http = () => request(app.getHttpServer());

  const signUp = async (name: string): Promise<Account> => {
    const email = `${EMAIL_PREFIX}${name}-${Date.now()}@example.com`;
    await http()
      .post('/v1/auth/register')
      .send({ email, password: PASSWORD, displayName: name })
      .expect(201);
    const token = (
      await http()
        .post('/v1/auth/login')
        .send({ email, password: PASSWORD })
        .expect(200)
    ).body.accessToken as string;
    const [{ id }] = await dataSource.query<{ id: string }[]>(
      'SELECT id FROM users WHERE email = $1',
      [email],
    );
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

    seller = await signUp('seller');
    buyer = await signUp('buyer');
    outsider = await signUp('outsider');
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
    await dataSource.query('DELETE FROM users WHERE email LIKE $1', pattern);
    await app.close();
  });

  const act = (orderId: string, action: Action, owner = seller) =>
    http()
      .patch(`/v1/orders/${orderId}/${action}`)
      .set(
        'Authorization',
        `Bearer ${action === 'confirm' ? owner.token : buyer.token}`,
      )
      .expect(200);

  const newOrderOf = async (owner: Account, ...steps: Action[]) => {
    const postId = (
      await http()
        .post('/v1/posts')
        .set('Authorization', `Bearer ${owner.token}`)
        .send({ title: 'Ban phim co', price: 800000, categoryId })
        .expect(201)
    ).body.data.id as string;
    const orderId = (
      await http()
        .post('/v1/orders')
        .set('Authorization', `Bearer ${buyer.token}`)
        .send({ postId })
        .expect(201)
    ).body.data.id as string;
    for (const step of steps) await act(orderId, step, owner);
    return orderId;
  };

  const newOrder = (...steps: Action[]) => newOrderOf(seller, ...steps);

  const completedOrder = (owner = seller) =>
    newOrderOf(owner, 'confirm', 'complete');

  const rawRatingOf = async (userId: string) =>
    (
      await dataSource.query<{ rating: string }[]>(
        'SELECT rating FROM users WHERE id = $1',
        [userId],
      )
    )[0].rating;

  const review = (body: Record<string, unknown>, token?: string) => {
    const req = http().post('/v1/reviews');
    if (token) req.set('Authorization', `Bearer ${token}`);
    return req.send(body);
  };

  const reviewCount = async (orderId: string) =>
    Number(
      (
        await dataSource.query<{ count: string }[]>(
          'SELECT count(*) FROM reviews WHERE order_id = $1',
          [orderId],
        )
      )[0].count,
    );

  describe('đánh giá hợp lệ', () => {
    it('người mua đánh giá đơn completed: 201, người được đánh giá là người bán', async () => {
      const orderId = await completedOrder();

      const res = await review(
        { orderId, stars: 5, comment: 'Hang dung mo ta' },
        buyer.token,
      ).expect(201);

      expect(res.body.data).toMatchObject({
        orderId,
        reviewerId: buyer.id,
        revieweeId: seller.id,
        stars: 5,
        comment: 'Hang dung mo ta',
      });
      expect(Object.keys(res.body.data).sort()).toEqual([
        'comment',
        'createdAt',
        'id',
        'orderId',
        'revieweeId',
        'reviewerId',
        'stars',
      ]);
      expect(await reviewCount(orderId)).toBe(1);
    });

    it('không gửi comment thì comment là null', async () => {
      const orderId = await completedOrder();

      const res = await review({ orderId, stars: 4 }, buyer.token).expect(201);

      expect(res.body.data.comment).toBeNull();
    });

    it.each([1, 5])('stars = %d là hợp lệ', async (stars) => {
      const orderId = await completedOrder();

      await review({ orderId, stars }, buyer.token).expect(201);
    });
  });

  describe('QT6 vế 1: đơn phải completed', () => {
    it.each<[string, Action[]]>([
      ['pending', []],
      ['confirmed', ['confirm']],
      ['cancelled', ['cancel']],
    ])('đơn %s trả 409 QT6_ORDER_NOT_COMPLETED', async (_status, steps) => {
      const orderId = await newOrder(...steps);

      const res = await review({ orderId, stars: 5 }, buyer.token).expect(409);

      expect(res.body.code).toBe('QT6_ORDER_NOT_COMPLETED');
      expect(await reviewCount(orderId)).toBe(0);
    });
  });

  describe('QT6 vế 2: mỗi đơn một đánh giá', () => {
    it('đánh giá lần hai trả 409 QT6_ALREADY_REVIEWED', async () => {
      const orderId = await completedOrder();
      await review({ orderId, stars: 5 }, buyer.token).expect(201);

      const res = await review({ orderId, stars: 1 }, buyer.token).expect(409);

      expect(res.body.code).toBe('QT6_ALREADY_REVIEWED');
      expect(await reviewCount(orderId)).toBe(1);
    });

    it('lần hai bị chặn ngay trong code, không gửi lệnh ghi xuống DB', async () => {
      const orderId = await completedOrder();
      await review({ orderId, stars: 5 }, buyer.token).expect(201);
      const save = jest.spyOn(EntityManager.prototype, 'save');

      try {
        const res = await review({ orderId, stars: 1 }, buyer.token).expect(
          409,
        );
        expect(res.body.code).toBe('QT6_ALREADY_REVIEWED');
        expect(
          save.mock.calls.filter(
            ([target]) => target === Review || target instanceof Review,
          ),
        ).toHaveLength(0);
      } finally {
        save.mockRestore();
      }
    });

    it('hai request cùng lúc: đúng một 201, một 409', async () => {
      for (let round = 0; round < 5; round++) {
        const orderId = await completedOrder();

        const results = await Promise.all([
          review({ orderId, stars: 5 }, buyer.token),
          review({ orderId, stars: 4 }, buyer.token),
        ]);

        expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
        expect(results.find((r) => r.status === 409)?.body.code).toBe(
          'QT6_ALREADY_REVIEWED',
        );
        expect(await reviewCount(orderId)).toBe(1);
      }
    });
  });

  describe('quyền: chỉ người mua trong đơn', () => {
    it.each<[string, () => string]>([
      ['người bán', () => seller.token],
      ['người ngoài', () => outsider.token],
    ])('%s đánh giá trả 403 NOT_ORDER_BUYER', async (_who, token) => {
      const orderId = await completedOrder();

      const res = await review({ orderId, stars: 5 }, token()).expect(403);

      expect(res.body.code).toBe('NOT_ORDER_BUYER');
      expect(await reviewCount(orderId)).toBe(0);
    });

    it('người ngoài trên đơn chưa completed vẫn nhận 403, không phải 409', async () => {
      const orderId = await newOrder();

      const res = await review({ orderId, stars: 5 }, outsider.token).expect(
        403,
      );

      expect(res.body.code).toBe('NOT_ORDER_BUYER');
    });
  });

  describe('điểm uy tín', () => {
    it('chưa có đánh giá nào thì điểm là 0.0', async () => {
      const owner = await signUp('rating-new');

      expect(await rawRatingOf(owner.id)).toBe('0.0');
    });

    it('5 sao rồi 3 sao: điểm người bán thành 5.0 rồi 4.0', async () => {
      const owner = await signUp('rating-avg');
      const first = await completedOrder(owner);
      const second = await completedOrder(owner);

      await review({ orderId: first, stars: 5 }, buyer.token).expect(201);
      expect(await rawRatingOf(owner.id)).toBe('5.0');

      await review({ orderId: second, stars: 3 }, buyer.token).expect(201);
      expect(await rawRatingOf(owner.id)).toBe('4.0');
    });

    it('làm tròn một chữ số: 5, 4, 4 sao thành 4.3', async () => {
      const owner = await signUp('rating-round');
      for (const stars of [5, 4, 4]) {
        const orderId = await completedOrder(owner);
        await review({ orderId, stars }, buyer.token).expect(201);
      }

      expect(await rawRatingOf(owner.id)).toBe('4.3');
    });

    it('chỉ đổi điểm người được đánh giá, người mua giữ nguyên', async () => {
      const owner = await signUp('rating-only-seller');
      const buyerBefore = await rawRatingOf(buyer.id);
      const orderId = await completedOrder(owner);

      await review({ orderId, stars: 2 }, buyer.token).expect(201);

      expect(await rawRatingOf(owner.id)).toBe('2.0');
      expect(await rawRatingOf(buyer.id)).toBe(buyerBefore);
    });

    it('đánh giá bị từ chối thì điểm không đổi', async () => {
      const owner = await signUp('rating-rejected');
      const orderId = await completedOrder(owner);
      await review({ orderId, stars: 5 }, buyer.token).expect(201);

      await review({ orderId, stars: 1 }, buyer.token).expect(409);

      expect(await rawRatingOf(owner.id)).toBe('5.0');
    });

    it('cập nhật điểm lỗi thì rollback, đánh giá cũng không được lưu', async () => {
      const owner = await signUp('rating-rollback');
      const orderId = await completedOrder(owner);
      const update = EntityManager.prototype.update;
      const spy = jest
        .spyOn(EntityManager.prototype, 'update')
        .mockImplementation(function (this: EntityManager, ...args: unknown[]) {
          if (args[0] === User) {
            return Promise.reject(new Error('loi gia lap khi cap nhat diem'));
          }
          return (
            update as (...a: unknown[]) => ReturnType<EntityManager['update']>
          ).apply(this, args);
        });

      try {
        await review({ orderId, stars: 5 }, buyer.token).expect(500);
      } finally {
        spy.mockRestore();
      }

      expect(await reviewCount(orderId)).toBe(0);
      expect(await rawRatingOf(owner.id)).toBe('0.0');
    });

    it('hai đơn của cùng người bán được đánh giá cùng lúc: điểm vẫn đúng', async () => {
      for (let round = 0; round < 5; round++) {
        const owner = await signUp(`rating-race-${round}`);
        const first = await completedOrder(owner);
        const second = await completedOrder(owner);

        await Promise.all([
          review({ orderId: first, stars: 5 }, buyer.token).expect(201),
          review({ orderId: second, stars: 3 }, buyer.token).expect(201),
        ]);

        expect(await rawRatingOf(owner.id)).toBe('4.0');
      }
    });
  });

  describe('tính lại và cộng dồn', () => {
    const countOf = async (userId: string) =>
      (
        await dataSource.query<{ review_count: number }[]>(
          'SELECT review_count FROM users WHERE id = $1',
          [userId],
        )
      )[0].review_count;

    it('mỗi đánh giá tăng review_count của người được đánh giá', async () => {
      const owner = await signUp('count');
      for (const stars of [5, 3]) {
        const orderId = await completedOrder(owner);
        await review({ orderId, stars }, buyer.token).expect(201);
      }

      expect(await countOf(owner.id)).toBe(2);
    });

    it('chuỗi 5, 3, 4: hai cách cho cùng 4.0; xoá một đánh giá thì chỉ cách tính lại còn đúng', async () => {
      const owner = await signUp('compare');
      let incremental = { rating: '0.0', count: 0 };
      const orderIds: string[] = [];
      for (const stars of [5, 3, 4]) {
        const orderId = await completedOrder(owner);
        orderIds.push(orderId);
        await review({ orderId, stars }, buyer.token).expect(201);
        incremental = addToAverage(
          incremental.rating,
          incremental.count,
          stars,
        );
      }
      expect(await rawRatingOf(owner.id)).toBe('4.0');
      expect(incremental.rating).toBe('4.0');

      await dataSource.query('DELETE FROM reviews WHERE order_id = $1', [
        orderIds[1],
      ]);
      await recomputeRating(dataSource.manager, owner.id);

      expect(await rawRatingOf(owner.id)).toBe('4.5');
      expect(incremental.rating).toBe('4.0');
      const next = await completedOrder(owner);
      await review({ orderId: next, stars: 5 }, buyer.token).expect(201);
      incremental = addToAverage(incremental.rating, incremental.count, 5);
      expect(await rawRatingOf(owner.id)).toBe('4.7');
      expect(incremental.rating).toBe('4.3');
    });
  });

  describe('GET /v1/reviews/user/:id', () => {
    const listOf = (userId: string, query: Record<string, number> = {}) =>
      http().get(`/v1/reviews/user/${userId}`).query(query);

    it('công khai, mới nhất trước, có phân trang', async () => {
      const owner = await signUp('list');
      for (const stars of [5, 3, 4]) {
        const orderId = await completedOrder(owner);
        await review({ orderId, stars }, buyer.token).expect(201);
      }

      const res = await listOf(owner.id, { page: 1, limit: 2 }).expect(200);

      expect(res.body.data.map((r: { stars: number }) => r.stars)).toEqual([
        4, 3,
      ]);
      expect(res.body.meta).toMatchObject({ page: 1, limit: 2, total: 3 });
      expect(res.body.data[0].revieweeId).toBe(owner.id);
    });

    it('chỉ trả đánh giá người đó nhận, không lấy đánh giá người đó viết', async () => {
      const owner = await signUp('list-received');
      const orderId = await completedOrder(owner);
      await review({ orderId, stars: 5 }, buyer.token).expect(201);

      const res = await listOf(buyer.id).expect(200);

      expect(
        res.body.data.every(
          (r: { revieweeId: string }) => r.revieweeId === buyer.id,
        ),
      ).toBe(true);
    });

    it('người chưa có đánh giá trả mảng rỗng', async () => {
      const owner = await signUp('list-empty');

      const res = await listOf(owner.id).expect(200);

      expect(res.body.data).toEqual([]);
      expect(res.body.meta.total).toBe(0);
    });

    it('người dùng không tồn tại trả 404 USER_NOT_FOUND', async () => {
      const res = await listOf(MISSING_ORDER_ID).expect(404);

      expect(res.body.code).toBe('USER_NOT_FOUND');
    });

    it('id không phải uuid trả 400', () =>
      listOf('khong-phai-uuid').expect(400));
  });

  describe('lỗi đầu vào', () => {
    it('stars = 6 trả 400 với thông điệp của class-validator', async () => {
      const orderId = await completedOrder();

      const res = await review({ orderId, stars: 6 }, buyer.token).expect(400);

      expect(res.body.message).toContain('stars must not be greater than 5');
    });

    it('comment đúng 500 ký tự là hợp lệ', async () => {
      const orderId = await completedOrder();

      await review(
        { orderId, stars: 5, comment: 'a'.repeat(500) },
        buyer.token,
      ).expect(201);
    });

    it('đơn không tồn tại trả 404 ORDER_NOT_FOUND', async () => {
      const res = await review(
        { orderId: MISSING_ORDER_ID, stars: 5 },
        buyer.token,
      ).expect(404);

      expect(res.body.code).toBe('ORDER_NOT_FOUND');
    });

    it.each<[string, Record<string, unknown>]>([
      ['stars = 0', { stars: 0 }],
      ['stars = 6', { stars: 6 }],
      ['stars lẻ', { stars: 3.5 }],
      ['stars là chuỗi', { stars: '5' }],
      ['thiếu stars', {}],
      ['comment quá 500 ký tự', { stars: 5, comment: 'a'.repeat(501) }],
      ['gửi kèm revieweeId', { stars: 5, revieweeId: MISSING_ORDER_ID }],
      ['gửi kèm reviewerId', { stars: 5, reviewerId: MISSING_ORDER_ID }],
    ])('%s trả 400', async (_case, body) => {
      const orderId = await completedOrder();

      await review({ orderId, ...body }, buyer.token).expect(400);

      expect(await reviewCount(orderId)).toBe(0);
    });

    it('orderId không phải uuid trả 400', () =>
      review({ orderId: 'khong-phai-uuid', stars: 5 }, buyer.token).expect(
        400,
      ));

    it('không có token trả 401', async () => {
      const orderId = await completedOrder();

      await review({ orderId, stars: 5 }).expect(401);
    });
  });
});
