import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import request from 'supertest';
import { App } from 'supertest/types';
import { DataSource } from 'typeorm';
import { AppModule } from './../src/app.module';
import { configureApp } from './../src/configure-app';
import { Category } from './../src/categories/category.entity';
import { Post } from './../src/posts/post.entity';
import { PostStatus } from './../src/posts/post-status.enum';

const PASSWORD = 'matkhau123';
const EMAIL_PREFIX = 'post-owner-e2e-';
const MISSING_ID = '00000000-0000-4000-8000-000000000000';

describe('Quyền sở hữu tin đăng (e2e)', () => {
  let app: INestApplication<App>;
  let dataSource: DataSource;
  let ownerToken: string;
  let otherToken: string;
  let adminToken: string;
  let categoryId: string;
  let postId: string;

  const http = () => request(app.getHttpServer());

  const signUp = async (name: string, role?: 'admin') => {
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
    const res = await http()
      .post('/v1/auth/login')
      .send({ email, password: PASSWORD })
      .expect(200);
    return res.body.accessToken as string;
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

    ownerToken = await signUp('owner');
    otherToken = await signUp('other');
    adminToken = await signUp('admin', 'admin');
    categoryId = (await dataSource.getRepository(Category).findOneByOrFail({}))
      .id;
  });

  beforeEach(async () => {
    const res = await http()
      .post('/v1/posts')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ title: 'Ban ghe', price: 200000, categoryId })
      .expect(201);
    postId = res.body.data.id;
  });

  afterAll(async () => {
    const pattern = `${EMAIL_PREFIX}%`;
    await dataSource.query(
      'DELETE FROM orders WHERE buyer_id IN (SELECT id FROM users WHERE email LIKE $1)',
      [pattern],
    );
    await dataSource.query(
      'DELETE FROM posts WHERE seller_id IN (SELECT id FROM users WHERE email LIKE $1)',
      [pattern],
    );
    await dataSource.query('DELETE FROM users WHERE email LIKE $1', [pattern]);
    await app.close();
  });

  const patch = (id: string, body: object, token?: string) => {
    const req = http().patch(`/v1/posts/${id}`).send(body);
    return token ? req.set('Authorization', `Bearer ${token}`) : req;
  };
  const remove = (id: string, token?: string) => {
    const req = http().delete(`/v1/posts/${id}`);
    return token ? req.set('Authorization', `Bearer ${token}`) : req;
  };
  const markSold = () =>
    dataSource
      .getRepository(Post)
      .update({ id: postId }, { status: PostStatus.Sold });

  describe('PATCH /v1/posts/:id', () => {
    it('chủ tin sửa: 200', async () => {
      const res = await patch(
        postId,
        { title: 'Ban ghe go', price: 250000 },
        ownerToken,
      ).expect(200);

      expect(res.body.data).toMatchObject({
        id: postId,
        title: 'Ban ghe go',
        price: 250000,
      });
    });

    it('người khác sửa: 403 NOT_POST_OWNER, tin không đổi', async () => {
      const res = await patch(postId, { title: 'Hack' }, otherToken).expect(
        403,
      );
      expect(res.body.code).toBe('NOT_POST_OWNER');

      const saved = await dataSource
        .getRepository(Post)
        .findOneByOrFail({ id: postId });
      expect(saved.title).toBe('Ban ghe');
    });

    it('tin đã bán: chủ tin cũng 403 POST_SOLD', async () => {
      await markSold();

      const res = await patch(postId, { title: 'Moi' }, ownerToken).expect(403);
      expect(res.body.code).toBe('POST_SOLD');
    });

    it('không có token: 401', async () => {
      await patch(postId, { title: 'Moi' }).expect(401);
    });

    it('admin sửa tin người khác: 403 NOT_POST_OWNER', async () => {
      const res = await patch(postId, { title: 'Hack' }, adminToken).expect(
        403,
      );
      expect(res.body.code).toBe('NOT_POST_OWNER');
    });

    it('id không phải uuid: 400', async () => {
      const res = await patch('abc', { title: 'Moi' }, ownerToken).expect(400);
      expect(res.body.message).toBe('Validation failed (uuid is expected)');
    });

    it('tin không tồn tại: 404', async () => {
      const res = await patch(MISSING_ID, { title: 'Moi' }, ownerToken).expect(
        404,
      );
      expect(res.body.code).toBe('POST_NOT_FOUND');
    });

    it('danh mục không tồn tại: 400', async () => {
      const res = await patch(
        postId,
        { categoryId: MISSING_ID },
        ownerToken,
      ).expect(400);
      expect(res.body.code).toBe('CATEGORY_NOT_FOUND');
    });

    it('giá 0: 400', async () => {
      await patch(postId, { price: 0 }, ownerToken).expect(400);
    });

    it.each(['title', 'price', 'categoryId'])(
      '%s: null: 400, tin không đổi',
      async (field) => {
        const res = await patch(postId, { [field]: null }, ownerToken).expect(
          400,
        );
        expect(res.body.code).toBe('BAD_REQUEST');

        const saved = await dataSource
          .getRepository(Post)
          .findOneByOrFail({ id: postId });
        expect(saved.title).toBe('Ban ghe');
        expect(saved.price).toBe('200000');
      },
    );
  });

  describe('DELETE /v1/posts/:id', () => {
    it('chủ tin xoá: 204, tin biến mất', async () => {
      await remove(postId, ownerToken).expect(204);
      await http().get(`/v1/posts/${postId}`).expect(404);
    });

    it('người khác xoá: 403 NOT_POST_OWNER, tin vẫn còn', async () => {
      const res = await remove(postId, otherToken).expect(403);
      expect(res.body.code).toBe('NOT_POST_OWNER');
      await http().get(`/v1/posts/${postId}`).expect(200);
    });

    it('tin đã bán: 403 POST_SOLD', async () => {
      await markSold();

      const res = await remove(postId, ownerToken).expect(403);
      expect(res.body.code).toBe('POST_SOLD');
    });

    it('không có token: 401', async () => {
      await remove(postId).expect(401);
    });

    it('tin đã có đơn: 409 POST_HAS_ORDERS, tin vẫn còn', async () => {
      const buyer = await http()
        .get('/v1/auth/me')
        .set('Authorization', `Bearer ${otherToken}`)
        .expect(200);
      await dataSource.query(
        'INSERT INTO orders (buyer_id, post_id, amount) VALUES ($1, $2, 1)',
        [buyer.body.id, postId],
      );

      const res = await remove(postId, ownerToken).expect(409);
      expect(res.body.code).toBe('POST_HAS_ORDERS');
      await http().get(`/v1/posts/${postId}`).expect(200);
    });

    it('admin xoá tin người khác: 204', async () => {
      await remove(postId, adminToken).expect(204);
      await http().get(`/v1/posts/${postId}`).expect(404);
    });

    it('tin không tồn tại: 404', async () => {
      const res = await remove(MISSING_ID, ownerToken).expect(404);
      expect(res.body.code).toBe('POST_NOT_FOUND');
    });

    it('id không phải uuid: 400', async () => {
      await remove('abc', ownerToken).expect(400);
    });
  });
});
