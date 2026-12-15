import { Test } from '@nestjs/testing';
import { Controller, Get, INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module';
import { configureApp } from './../src/configure-app';
import { Roles } from './../src/auth/roles.decorator';
import { UserRole } from './../src/users/user-role.enum';

@Controller('test-roles')
class RolesTestController {
  @Roles(UserRole.Admin)
  @Get('admin-only')
  adminOnly() {
    return { ok: true };
  }

  @Get('any-user')
  anyUser() {
    return { ok: true };
  }
}

describe('Phân quyền (e2e)', () => {
  let app: INestApplication<App>;
  let jwt: JwtService;

  beforeAll(async () => {
    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
      controllers: [RolesTestController],
    }).compile();

    app = moduleFixture.createNestApplication();
    configureApp(app, { swagger: false });
    await app.init();
    jwt = app.get(JwtService);
  });

  afterAll(async () => {
    await app.close();
  });

  const tokenFor = (role: UserRole) =>
    jwt.signAsync({ id: 'u1', email: 'a@example.com', role });
  const get = (path: string, token?: string) => {
    const req = request(app.getHttpServer()).get(path);
    return token ? req.set('Authorization', `Bearer ${token}`) : req;
  };

  describe('@Roles(admin)', () => {
    it('admin: 200', async () => {
      await get(
        '/v1/test-roles/admin-only',
        await tokenFor(UserRole.Admin),
      ).expect(200);
    });

    it('member: 403', async () => {
      const res = await get(
        '/v1/test-roles/admin-only',
        await tokenFor(UserRole.Member),
      ).expect(403);
      expect(res.body.code).toBe('FORBIDDEN_ROLE');
    });

    it('không có token: 401', async () => {
      const res = await get('/v1/test-roles/admin-only').expect(401);
      expect(res.body.code).toBe('MISSING_TOKEN');
    });

    it('token hỏng: 401 trước 403', async () => {
      const res = await get('/v1/test-roles/admin-only', 'token-hong').expect(
        401,
      );
      expect(res.body.code).toBe('INVALID_TOKEN');
    });
  });

  describe('không có @Roles', () => {
    it('member: 200', async () => {
      await get(
        '/v1/test-roles/any-user',
        await tokenFor(UserRole.Member),
      ).expect(200);
    });

    it('không có token: 401', async () => {
      await get('/v1/test-roles/any-user').expect(401);
    });
  });

  describe('@Public', () => {
    it.each(['/v1', '/v1/pricing-config', '/v1/health'])(
      '%s: không cần token',
      async (path) => {
        await get(path).expect(200);
      },
    );

    it('login: không cần token', async () => {
      const res = await request(app.getHttpServer())
        .post('/v1/auth/login')
        .send({ email: 'khong-co@example.com', password: 'matkhau123' });
      expect(res.body.code).toBe('INVALID_CREDENTIALS');
    });
  });
});
