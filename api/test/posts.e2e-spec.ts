import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import request from 'supertest';
import { App } from 'supertest/types';
import { DataSource } from 'typeorm';
import { PostgresQueryRunner } from 'typeorm/driver/postgres/PostgresQueryRunner';
import { AppModule } from './../src/app.module';
import { configureApp } from './../src/configure-app';
import { Category } from './../src/categories/category.entity';
import { Post } from './../src/posts/post.entity';
import { applyPostFilters } from './../src/posts/apply-post-filters';
import { QueryPostsDto } from './../src/posts/dto/query-posts.dto';

const PASSWORD = 'matkhau123';
const EMAIL_PREFIX = 'posts-e2e-';

describe('Posts (e2e)', () => {
  let app: INestApplication<App>;
  let dataSource: DataSource;
  let token: string;
  let userId: string;
  let categoryId: string;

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

    const email = `${EMAIL_PREFIX}${Date.now()}@example.com`;
    userId = (
      await http()
        .post('/v1/auth/register')
        .send({ email, password: PASSWORD, displayName: 'Seller' })
        .expect(201)
    ).body.id;
    token = (
      await http()
        .post('/v1/auth/login')
        .send({ email, password: PASSWORD })
        .expect(200)
    ).body.accessToken;
    categoryId = (await dataSource.getRepository(Category).findOneByOrFail({}))
      .id;
  });

  afterAll(async () => {
    const pattern = `${EMAIL_PREFIX}%`;
    await dataSource.query(
      'DELETE FROM posts WHERE seller_id IN (SELECT id FROM users WHERE email LIKE $1)',
      [pattern],
    );
    await dataSource.query('DELETE FROM users WHERE email LIKE $1', [pattern]);
    await app.close();
  });

  const http = () => request(app.getHttpServer());
  const createPost = (body: Record<string, unknown>, auth = token) =>
    http().post('/v1/posts').set('Authorization', `Bearer ${auth}`).send(body);
  const validBody = () => ({
    title: 'Xe dap cu',
    description: 'Con tot',
    price: 1500000,
    categoryId,
  });

  describe('POST /v1/posts', () => {
    it('tạo tin: 201, sellerId lấy từ token', async () => {
      const res = await createPost(validBody()).expect(201);

      expect(res.body.data).toMatchObject({
        title: 'Xe dap cu',
        description: 'Con tot',
        price: 1500000,
        status: 'available',
        sellerId: userId,
        categoryId,
      });
      expect(res.body.data.id).toEqual(expect.any(String));

      const saved = await dataSource
        .getRepository(Post)
        .findOneByOrFail({ id: res.body.data.id });
      expect(saved.sellerId).toBe(userId);
    });

    it('gửi kèm sellerId: 400', async () => {
      const res = await createPost({
        ...validBody(),
        sellerId: '00000000-0000-4000-8000-000000000000',
      }).expect(400);

      expect(res.body.message).toBe('property sellerId should not exist');
    });

    it('gửi kèm status: 400', async () => {
      const res = await createPost({ ...validBody(), status: 'sold' }).expect(
        400,
      );
      expect(res.body.message).toBe('property status should not exist');
    });

    it('giá 0: 400, details giữ mảng gốc', async () => {
      const res = await createPost({ ...validBody(), price: 0 }).expect(400);

      expect(res.body).toMatchObject({
        code: 'BAD_REQUEST',
        message: 'price must not be less than 1',
        details: {
          message: ['price must not be less than 1'],
          error: 'Bad Request',
          statusCode: 400,
        },
      });
    });

    it('không có token: 401', async () => {
      await http().post('/v1/posts').send(validBody()).expect(401);
    });

    it.each([
      ['thiếu title', { title: undefined }],
      ['giá âm', { price: -1 }],
      ['giá không phải số nguyên', { price: 10.5 }],
      ['categoryId không phải uuid', { categoryId: 'abc' }],
      ['description rỗng', { description: '' }],
      ['description toàn khoảng trắng', { description: '   ' }],
      ['giá vượt giới hạn cột', { price: 1_000_000_000_000 }],
    ])('%s: 400', async (_label, patch) => {
      const res = await createPost({ ...validBody(), ...patch }).expect(400);
      expect(res.body.code).toBe('BAD_REQUEST');
    });

    it('giá bằng giới hạn cột: 201', async () => {
      const res = await createPost({
        ...validBody(),
        price: 999_999_999,
      }).expect(201);
      expect(res.body.data.price).toBe(999_999_999);
    });

    it('danh mục không tồn tại: 400 CATEGORY_NOT_FOUND', async () => {
      const res = await createPost({
        ...validBody(),
        categoryId: '00000000-0000-4000-8000-000000000000',
      }).expect(400);
      expect(res.body.code).toBe('CATEGORY_NOT_FOUND');
    });
  });

  describe('GET /v1/posts', () => {
    it('không cần token, tin mới nhất đứng đầu', async () => {
      const older = (await createPost(validBody()).expect(201)).body.data;
      const newer = (await createPost(validBody()).expect(201)).body.data;

      const res = await http().get('/v1/posts').expect(200);
      const ids: string[] = res.body.data.map((p: { id: string }) => p.id);

      expect(ids.indexOf(newer.id)).toBeLessThan(ids.indexOf(older.id));
      const times = res.body.data.map((p: { createdAt: string }) =>
        Date.parse(p.createdAt),
      );
      expect(times).toEqual([...times].sort((a, b) => b - a));
    });

    it('page và limit: cắt đúng trang', async () => {
      for (let i = 0; i < 3; i++) await createPost(validBody()).expect(201);
      const all = (await http().get('/v1/posts').expect(200)).body.data;

      const res = await http()
        .get('/v1/posts')
        .query({ page: 2, limit: 1 })
        .expect(200);

      expect(res.body.data).toHaveLength(1);
      expect(res.body.data[0].id).toBe(all[1].id);
    });

    it('meta: page, limit, total, totalPages khớp DB', async () => {
      for (let i = 0; i < 3; i++) await createPost(validBody()).expect(201);
      const [{ count }] = await dataSource.query(
        'SELECT COUNT(*)::int AS count FROM posts',
      );

      const res = await http()
        .get('/v1/posts')
        .query({ page: 1, limit: 2 })
        .expect(200);

      expect(res.body.meta).toMatchObject({
        page: 1,
        limit: 2,
        total: count,
        totalPages: Math.ceil(count / 2),
      });
      expect(new Date(res.body.meta.requestedAt).toISOString()).toBe(
        res.body.meta.requestedAt,
      );
    });

    it('trang vượt quá: data rỗng, total vẫn đúng', async () => {
      await createPost(validBody()).expect(201);
      const [{ count }] = await dataSource.query(
        'SELECT COUNT(*)::int AS count FROM posts',
      );

      const res = await http()
        .get('/v1/posts')
        .query({ page: count + 1, limit: 1 })
        .expect(200);

      expect(res.body.data).toEqual([]);
      expect(res.body.meta).toMatchObject({ total: count, totalPages: count });
    });

    it('lọc theo danh mục: chỉ trả tin của danh mục đó', async () => {
      const other = await dataSource
        .getRepository(Category)
        .createQueryBuilder('c')
        .where('c.id != :id', { id: categoryId })
        .getOneOrFail();
      const inOther = (
        await createPost({ ...validBody(), categoryId: other.id }).expect(201)
      ).body.data;
      await createPost(validBody()).expect(201);

      const res = await http()
        .get('/v1/posts')
        .query({ categoryId: other.id, limit: 50 })
        .expect(200);

      const ids = res.body.data.map((p: { id: string }) => p.id);
      expect(ids).toContain(inOther.id);
      expect(
        res.body.data.every(
          (p: { categoryId: string }) => p.categoryId === other.id,
        ),
      ).toBe(true);
      const [{ count }] = await dataSource.query(
        'SELECT COUNT(*)::int AS count FROM posts WHERE category_id = $1',
        [other.id],
      );
      expect(res.body.meta.total).toBe(count);
    });

    it('lọc theo khoảng giá: gồm cả hai biên', async () => {
      const make = async (price: number) =>
        (await createPost({ ...validBody(), price }).expect(201)).body.data
          .id as string;
      const [p101, p202, p303, p404] = [
        await make(101),
        await make(202),
        await make(303),
        await make(404),
      ];

      const res = await http()
        .get('/v1/posts')
        .query({ minPrice: 202, maxPrice: 303, limit: 50 })
        .expect(200);

      const ids = res.body.data.map((p: { id: string }) => p.id);
      expect(ids).toEqual(expect.arrayContaining([p202, p303]));
      expect(ids).not.toContain(p101);
      expect(ids).not.toContain(p404);
      expect(
        res.body.data.every(
          (p: { price: number }) => p.price >= 202 && p.price <= 303,
        ),
      ).toBe(true);
    });

    it.each([
      ['categoryId=abc', { categoryId: 'abc' }, 'categoryId must be a UUID'],
      ['minPrice=-1', { minPrice: -1 }, 'minPrice must not be less than 0'],
      [
        'maxPrice=abc',
        { maxPrice: 'abc' },
        'maxPrice must be an integer number',
      ],
    ])('%s: 400', async (_label, query, message) => {
      const res = await http().get('/v1/posts').query(query).expect(400);
      expect(res.body.message).toContain(message);
    });

    it('minPrice lớn hơn maxPrice: 400', async () => {
      const res = await http()
        .get('/v1/posts')
        .query({ minPrice: 500, maxPrice: 100 })
        .expect(400);
      expect(res.body.message).toContain(
        'maxPrice must not be less than minPrice',
      );
    });

    it('minPrice bằng maxPrice: 200, chỉ tin đúng giá đó', async () => {
      const id = (await createPost({ ...validBody(), price: 777 }).expect(201))
        .body.data.id as string;

      const res = await http()
        .get('/v1/posts')
        .query({ minPrice: 777, maxPrice: 777, limit: 50 })
        .expect(200);

      expect(res.body.data.map((p: { id: string }) => p.id)).toContain(id);
      expect(
        res.body.data.every((p: { price: number }) => p.price === 777),
      ).toBe(true);
    });

    it('SQL: minPrice=0 vẫn ghép điều kiện, không tham số thì chỉ còn lọc tin đã gỡ', () => {
      const build = (q: Partial<QueryPostsDto>) =>
        applyPostFilters(
          dataSource.getRepository(Post).createQueryBuilder('post'),
          q,
        );

      const [sql, params] = build({ minPrice: 0 }).getQueryAndParameters();
      expect(sql).toContain('"post"."price" >= $1');
      expect(params).toEqual([0]);

      const [emptySql, emptyParams] = build({}).getQueryAndParameters();
      expect(emptySql).toMatch(/WHERE "post"\."deleted_at" IS NULL$/);
      expect(emptyParams).toEqual([]);
    });

    it('tìm theo từ khoá: không phân biệt hoa thường, khớp giữa chuỗi', async () => {
      const tag = `Kw${Date.now()}`;
      const hit = (
        await createPost({
          ...validBody(),
          title: `Ban phim ${tag} co`,
        }).expect(201)
      ).body.data;
      const miss = (await createPost(validBody()).expect(201)).body.data;

      const res = await http()
        .get('/v1/posts')
        .query({ q: tag.toLowerCase(), limit: 50 })
        .expect(200);

      const ids = res.body.data.map((p: { id: string }) => p.id);
      expect(ids).toEqual([hit.id]);
      expect(ids).not.toContain(miss.id);
    });

    it('từ khoá chứa % và _ được hiểu theo nghĩa đen', async () => {
      const tag = `Pct${Date.now()}`;
      const literal = (
        await createPost({ ...validBody(), title: `${tag} giam 50%` }).expect(
          201,
        )
      ).body.data;
      await createPost({ ...validBody(), title: `${tag} giam 500` }).expect(
        201,
      );

      const pct = await http()
        .get('/v1/posts')
        .query({ q: `${tag} giam 50%` })
        .expect(200);
      expect(pct.body.data.map((p: { id: string }) => p.id)).toEqual([
        literal.id,
      ]);

      const underscore = await http()
        .get('/v1/posts')
        .query({ q: `${tag} giam 50_` })
        .expect(200);
      expect(underscore.body.data).toEqual([]);
    });

    it('từ khoá dài quá 100 ký tự: 400', async () => {
      const res = await http()
        .get('/v1/posts')
        .query({ q: 'a'.repeat(101) })
        .expect(400);
      expect(res.body.message).toContain(
        'q must be shorter than or equal to 100 characters',
      );
    });

    it('SQL: từ khoá đi qua tham số, không nằm trong câu truy vấn', () => {
      const qb = applyPostFilters(
        dataSource.getRepository(Post).createQueryBuilder('post'),
        { q: "x' OR 1=1 --" },
      );
      expect(qb.getQuery()).toContain('"post"."title" ILIKE :kw');
      expect(qb.getQuery()).not.toContain('OR 1=1');
      expect(qb.getParameters()).toMatchObject({ kw: "%x' OR 1=1 --%" });
    });

    it('sortBy=price&order=ASC: giá tăng dần', async () => {
      await createPost({ ...validBody(), price: 900 }).expect(201);
      await createPost({ ...validBody(), price: 100 }).expect(201);

      const res = await http()
        .get('/v1/posts')
        .query({ sortBy: 'price', order: 'ASC', limit: 50 })
        .expect(200);

      const prices: number[] = res.body.data.map(
        (p: { price: number }) => p.price,
      );
      expect(prices).toEqual([...prices].sort((a, b) => a - b));
    });

    it('cùng giá: thứ tự ổn định theo id', async () => {
      const price = 777_000 + Math.floor(Math.random() * 1000);
      for (let i = 0; i < 3; i++) {
        await createPost({ ...validBody(), price }).expect(201);
      }

      const get = (order: string) =>
        http()
          .get('/v1/posts')
          .query({ sortBy: 'price', order, minPrice: price, maxPrice: price })
          .expect(200);
      const asc: string[] = (await get('ASC')).body.data.map(
        (p: { id: string }) => p.id,
      );
      const desc: string[] = (await get('DESC')).body.data.map(
        (p: { id: string }) => p.id,
      );

      expect(asc).toEqual([...asc].sort());
      expect(desc).toEqual([...asc].reverse());
    });

    it.each([
      [
        'sortBy=sellerId',
        { sortBy: 'sellerId' },
        'sortBy must be one of the following values: createdAt, price',
      ],
      [
        'order=random',
        { order: 'random' },
        'order must be one of the following values: ASC, DESC',
      ],
    ])('%s: 400', async (_label, query, message) => {
      const res = await http().get('/v1/posts').query(query).expect(400);
      expect(res.body.message).toBe(message);
    });

    it('kèm người bán: chỉ id và displayName, không lộ email', async () => {
      const created = (await createPost(validBody()).expect(201)).body.data;

      const res = await http().get('/v1/posts').expect(200);
      const item = res.body.data.find(
        (p: { id: string }) => p.id === created.id,
      );

      expect(item.seller).toEqual({ id: userId, displayName: 'Seller' });
    });

    it('số truy vấn không tăng theo limit (không N+1)', async () => {
      for (let i = 0; i < 5; i++) await createPost(validBody()).expect(201);
      const countQueries = async (limit: number) => {
        const spy = jest.spyOn(PostgresQueryRunner.prototype, 'query');
        try {
          await http().get('/v1/posts').query({ limit }).expect(200);
          return spy.mock.calls.length;
        } finally {
          spy.mockRestore();
        }
      };

      const small = await countQueries(1);
      const large = await countQueries(5);

      expect(large).toBe(small);
      expect(large).toBeLessThanOrEqual(3);
    });

    it('page=3&limit=5: 5 tin, meta.page là 3', async () => {
      for (let i = 0; i < 15; i++) await createPost(validBody()).expect(201);

      const res = await http()
        .get('/v1/posts')
        .query({ page: 3, limit: 5 })
        .expect(200);

      expect(res.body.data).toHaveLength(5);
      expect(res.body.meta).toMatchObject({ page: 3, limit: 5 });
    });

    it('trang 1 và trang 2 cùng tham số: không có tin nào trùng', async () => {
      const price = 555_000;
      for (let i = 0; i < 6; i++) {
        await createPost({ ...validBody(), price }).expect(201);
      }
      const query = { sortBy: 'price', order: 'ASC', limit: 3 };

      const page1 = await http()
        .get('/v1/posts')
        .query({ ...query, page: 1 })
        .expect(200);
      const page2 = await http()
        .get('/v1/posts')
        .query({ ...query, page: 2 })
        .expect(200);

      const ids1 = page1.body.data.map((p: { id: string }) => p.id);
      const ids2 = page2.body.data.map((p: { id: string }) => p.id);
      expect(ids1).toHaveLength(3);
      expect(ids2).toHaveLength(3);
      expect(ids1.filter((id: string) => ids2.includes(id))).toEqual([]);
    });

    it('không truyền limit: tối đa 20 tin', async () => {
      for (let i = 0; i < 21; i++) await createPost(validBody()).expect(201);

      const res = await http().get('/v1/posts').expect(200);
      expect(res.body.data).toHaveLength(20);
    });

    it.each([
      ['limit=51', { limit: 51 }, 'limit must not be greater than 50'],
      ['limit=0', { limit: 0 }, 'limit must not be less than 1'],
      ['page=0', { page: 0 }, 'page must not be less than 1'],
      ['page=abc', { page: 'abc' }, 'page must be an integer number'],
      ['page=10001', { page: 10001 }, 'page must not be greater than 10000'],
      [
        'page=99999999999999999999',
        { page: '99999999999999999999' },
        'page must not be greater than 10000',
      ],
      ['limit=1.5', { limit: 1.5 }, 'limit must be an integer number'],
    ])('%s: 400', async (_label, query, message) => {
      const res = await http().get('/v1/posts').query(query).expect(400);
      expect(res.body.message).toContain(message);
    });

    it('tham số lạ: 400', async () => {
      const res = await http().get('/v1/posts').query({ foo: 1 }).expect(400);
      expect(res.body.message).toBe('property foo should not exist');
    });
  });

  describe('GET /v1/posts/:id', () => {
    it('có tin: 200', async () => {
      const created = (await createPost(validBody()).expect(201)).body.data;

      const res = await http().get(`/v1/posts/${created.id}`).expect(200);
      expect(res.body.data).toMatchObject({ id: created.id, sellerId: userId });
    });

    it('không có tin: 404 POST_NOT_FOUND', async () => {
      const res = await http()
        .get('/v1/posts/00000000-0000-4000-8000-000000000000')
        .expect(404);
      expect(res.body.code).toBe('POST_NOT_FOUND');
      expect(res.body).not.toHaveProperty('data');
    });

    it('id không phải uuid: 400', async () => {
      const res = await http().get('/v1/posts/khong-phai-uuid').expect(400);
      expect(res.body).toMatchObject({
        code: 'BAD_REQUEST',
        message: 'Validation failed (uuid is expected)',
      });
    });
  });
});
