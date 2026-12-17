import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { DataSource } from 'typeorm';
import { AppModule } from './../src/app.module';
import { configureApp } from './../src/configure-app';
import { DEFAULT_CATEGORY_NAMES } from './../src/categories/category-seed.service';

describe('Categories (e2e)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    configureApp(app, { swagger: false });
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /v1/categories: không cần token, sắp theo tên tăng dần', async () => {
    const res = await request(app.getHttpServer())
      .get('/v1/categories')
      .expect(200);

    const expected: { id: string; name: string }[] = await app
      .get(DataSource)
      .query('SELECT id, name FROM categories ORDER BY name ASC');
    expect(res.body.data).toEqual(expected);
    expect(new Date(res.body.meta.requestedAt).toISOString()).toBe(
      res.body.meta.requestedAt,
    );
    expect(res.body.data.map((c: { name: string }) => c.name)).toEqual(
      expect.arrayContaining(DEFAULT_CATEGORY_NAMES),
    );
  });
});
