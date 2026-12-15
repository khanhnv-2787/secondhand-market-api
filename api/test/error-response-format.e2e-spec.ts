import { Test } from '@nestjs/testing';
import {
  Controller,
  Get,
  HttpStatus,
  INestApplication,
  InternalServerErrorException,
} from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module';
import { configureApp } from './../src/configure-app';
import { AppError } from './../src/common/app-error';
import { Public } from './../src/auth/public.decorator';

@Public()
@Controller('test-errors')
class ErrorThrowingController {
  @Get('app-error')
  appError() {
    throw new AppError(
      'POST_NOT_FOUND',
      'Không có tin đăng p99',
      HttpStatus.NOT_FOUND,
    );
  }

  @Get('plain-error')
  plainError() {
    throw new Error('db password=secret123');
  }

  @Get('internal-with-body')
  internalWithBody() {
    throw new InternalServerErrorException({
      query: 'SELECT * FROM users WHERE email = $1',
      params: ['a@b.c'],
    });
  }
}

describe('Cấu trúc lỗi qua AllExceptionsFilter (e2e)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
      controllers: [ErrorThrowingController],
    }).compile();

    app = moduleFixture.createNestApplication();
    configureApp(app, { swagger: false });
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  const get = (path: string) => request(app.getHttpServer()).get(path);

  it('route không tồn tại: 404, code NOT_FOUND, có path và timestamp', async () => {
    const res = await get('/v1/khong-ton-tai').expect(404);

    expect(res.body).toMatchObject({
      code: 'NOT_FOUND',
      path: '/v1/khong-ton-tai',
    });
    expect(new Date(res.body.timestamp).toISOString()).toBe(res.body.timestamp);
  });

  it('AppError giữ nguyên code và message', async () => {
    const res = await get('/v1/test-errors/app-error').expect(404);

    expect(res.body).toMatchObject({
      code: 'POST_NOT_FOUND',
      message: 'Không có tin đăng p99',
    });
    expect(res.body).not.toHaveProperty('details');
  });

  it('lỗi thường: 500, message chung, không lộ message gốc', async () => {
    const res = await get('/v1/test-errors/plain-error').expect(500);

    expect(res.body).toMatchObject({
      code: 'INTERNAL_SERVER_ERROR',
      message: 'Lỗi không xác định',
    });
    expect(JSON.stringify(res.body)).not.toContain('secret123');
  });

  it('5xx có body: không trả details ra client', async () => {
    const res = await get('/v1/test-errors/internal-with-body').expect(500);

    expect(res.body.message).toBe('Lỗi không xác định');
    expect(res.body).not.toHaveProperty('details');
    expect(JSON.stringify(res.body)).not.toContain('SELECT');
  });
});
