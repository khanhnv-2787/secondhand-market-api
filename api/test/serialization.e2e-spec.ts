import { Test } from '@nestjs/testing';
import { Controller, Get, INestApplication, Param } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import { InjectRepository, TypeOrmModule } from '@nestjs/typeorm';
import request from 'supertest';
import { App } from 'supertest/types';
import { DataSource, Repository } from 'typeorm';
import { AppModule } from './../src/app.module';
import { configureApp } from './../src/configure-app';
import { Public } from './../src/auth/public.decorator';
import { User } from './../src/users/user.entity';

@Public()
@Controller('test-serialization')
class SerializationTestController {
  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
  ) {}

  @Get('entity/:id')
  entity(@Param('id') id: string) {
    return this.users.findOneBy({ id });
  }

  @Get('plain/:id')
  async plain(@Param('id') id: string) {
    return Object.assign({}, await this.users.findOneBy({ id }));
  }
}

describe('Serialization (e2e)', () => {
  let app: INestApplication<App>;
  let userId: string;
  const email = `serialization-e2e-${Date.now()}@example.com`;

  beforeAll(async () => {
    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule, TypeOrmModule.forFeature([User])],
      controllers: [SerializationTestController],
    })
      .overrideProvider(ThrottlerGuard)
      .useValue({ canActivate: () => true })
      .compile();

    app = moduleFixture.createNestApplication();
    configureApp(app, { swagger: false });
    await app.init();

    userId = (
      await request(app.getHttpServer())
        .post('/v1/auth/register')
        .send({ email, password: 'matkhau123', displayName: 'Khanh' })
        .expect(201)
    ).body.id;
  });

  afterAll(async () => {
    await app
      .get(DataSource)
      .query('DELETE FROM users WHERE email = $1', [email]);
    await app.close();
  });

  it('trả entity: passwordHash bị loại, còn 7 trường', async () => {
    const res = await request(app.getHttpServer())
      .get(`/v1/test-serialization/entity/${userId}`)
      .expect(200);

    expect(res.body).not.toHaveProperty('passwordHash');
    expect(Object.keys(res.body).sort()).toEqual([
      'createdAt',
      'displayName',
      'email',
      'id',
      'rating',
      'reviewCount',
      'role',
    ]);
  });

  it('trả object thường: interceptor không loại được gì', async () => {
    const res = await request(app.getHttpServer())
      .get(`/v1/test-serialization/plain/${userId}`)
      .expect(200);

    expect(res.body).toHaveProperty('passwordHash');
  });
});
