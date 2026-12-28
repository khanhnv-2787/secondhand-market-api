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

  const paginated = (item: string) => {
    const integer = { type: 'integer' };
    return {
      type: 'object',
      required: ['data', 'meta'],
      properties: {
        data: arrayOf(item),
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
    };
  };

  it.each([
    ['/v1/posts', 'PostListItemDto'],
    ['/v1/orders', 'OrderResponseDto'],
    ['/v1/reviews/user/{id}', 'ReviewResponseDto'],
  ])('%s get 200: meta có thông tin trang', (path, item) => {
    expect(schemaOf(path, 'get', '200')['application/json'].schema).toEqual(
      paginated(item),
    );
  });

  it('/v1/orders post: ghi đủ 201, 400, 401, 409, 422', () => {
    expect(
      Object.keys(paths['/v1/orders'].post.responses as Schema).sort(),
    ).toEqual(['201', '400', '401', '409', '422']);
  });

  it.each([
    ['/v1/admin/posts/{id}', 'delete', ['204', '400', '401', '403', '404']],
    ['/v1/admin/users/{id}/lock', 'patch', ['200', '400', '401', '403', '404']],
    ['/v1/admin/posts/{id}', 'get', ['200', '400', '401', '403', '404']],
  ])('%s %s: có bearer và ghi 403', (path, method, statuses) => {
    const op = paths[path][method] as Schema;
    expect(Object.keys(op.responses as Schema).sort()).toEqual(statuses);
    expect(op.security).toEqual([{ bearer: [] }]);
  });

  it('/v1/reviews post: ghi đủ 201, 400, 401, 403, 404, 409', () => {
    expect(
      Object.keys(paths['/v1/reviews'].post.responses as Schema).sort(),
    ).toEqual(['201', '400', '401', '403', '404', '409']);
  });

  it.each(['confirm', 'complete', 'cancel'])(
    '/v1/orders/{id}/%s patch: ghi đủ 200, 400, 401, 403, 404, 409',
    (action) => {
      expect(
        Object.keys(
          paths[`/v1/orders/{id}/${action}`].patch.responses as Schema,
        ).sort(),
      ).toEqual(['200', '400', '401', '403', '404', '409']);
      expect(
        schemaOf(`/v1/orders/{id}/${action}`, 'patch', '200')[
          'application/json'
        ].schema,
      ).toEqual(envelope(ref('OrderResponseDto')));
    },
  );

  it.each(['/v1/orders/{id}', '/v1/orders/{id}/history'])(
    '%s get: ghi đủ 200, 400, 401, 403, 404',
    (path) => {
      expect(Object.keys(paths[path].get.responses as Schema).sort()).toEqual([
        '200',
        '400',
        '401',
        '403',
        '404',
      ]);
    },
  );

  it.each([
    ['/v1/orders/{id}', 'get', '200', ref('OrderResponseDto')],
    ['/v1/posts/{id}', 'get', '200', ref('PostResponseDto')],
    ['/v1/posts', 'post', '201', ref('PostResponseDto')],
    ['/v1/orders', 'post', '201', ref('OrderResponseDto')],
    ['/v1/reviews', 'post', '201', ref('ReviewResponseDto')],
    ['/v1/admin/users/{id}/lock', 'patch', '200', ref('LockedUserResponseDto')],
    ['/v1/posts/{id}', 'patch', '200', ref('PostResponseDto')],
    ['/v1/categories', 'get', '200', arrayOf('CategoryResponseDto')],
    [
      '/v1/orders/{id}/history',
      'get',
      '200',
      arrayOf('OrderStatusHistoryResponseDto'),
    ],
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
