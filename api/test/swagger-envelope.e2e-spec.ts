import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module';
import { configureApp } from './../src/configure-app';

type Schema = Record<string, unknown>;

describe('Swagger envelope (e2e)', () => {
  let app: INestApplication<App>;
  let paths: Record<string, Record<string, Schema>>;

  beforeAll(async () => {
    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    configureApp(app, { swagger: true });
    await app.init();

    const res = await request(app.getHttpServer())
      .get('/docs-json')
      .expect(200);
    paths = res.body.paths;
  });

  afterAll(async () => {
    await app.close();
  });

  const schemaOf = (path: string, method: string, status: string) =>
    (paths[path][method].responses as Record<string, Schema>)[status]
      .content as Record<string, { schema: Schema }>;

  const envelope = (data: Schema) => ({
    type: 'object',
    required: ['data', 'meta'],
    properties: {
      data,
      meta: {
        type: 'object',
        required: ['requestedAt'],
        properties: {
          requestedAt: { type: 'string', format: 'date-time' },
        },
      },
    },
  });

  const ref = (name: string) => ({ $ref: `#/components/schemas/${name}` });
  const arrayOf = (name: string) => ({ type: 'array', items: ref(name) });

  it('/v1/posts get 200: meta có thông tin trang', () => {
    const integer = { type: 'integer' };
    expect(
      schemaOf('/v1/posts', 'get', '200')['application/json'].schema,
    ).toEqual({
      type: 'object',
      required: ['data', 'meta'],
      properties: {
        data: arrayOf('PostListItemDto'),
        meta: {
          type: 'object',
          required: ['requestedAt', 'page', 'limit', 'total', 'totalPages'],
          properties: {
            requestedAt: { type: 'string', format: 'date-time' },
            page: integer,
            limit: integer,
            total: integer,
            totalPages: integer,
          },
        },
      },
    });
  });

  it.each([
    ['/v1/posts/{id}', 'get', '200', ref('PostResponseDto')],
    ['/v1/posts', 'post', '201', ref('PostResponseDto')],
    ['/v1/posts/{id}', 'patch', '200', ref('PostResponseDto')],
    ['/v1/categories', 'get', '200', arrayOf('CategoryResponseDto')],
  ])('%s %s %s: bọc trong { data, meta }', (path, method, status, data) => {
    expect(schemaOf(path, method, status)['application/json'].schema).toEqual(
      envelope(data),
    );
  });

  it('response lỗi không bị bọc', () => {
    expect(
      schemaOf('/v1/posts/{id}', 'get', '404')['application/json'].schema,
    ).toEqual(ref('ErrorResponseDto'));
  });

  it('auth không bị bọc', () => {
    const login = paths['/v1/auth/login'].post.responses as Record<
      string,
      Schema
    >;
    const okStatus = Object.keys(login).find((s) => s.startsWith('2'))!;
    const schema = (
      login[okStatus].content as Record<string, { schema: Schema }>
    )['application/json'].schema;
    expect(schema).not.toHaveProperty('properties.data');
  });
});
