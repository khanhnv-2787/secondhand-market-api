import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { UsersService } from '../users/users.service';
import { User } from '../users/user.entity';
import { UserRole } from '../users/user-role.enum';
import { AuthService } from './auth.service';
import { RefreshToken } from './refresh-token.entity';
import { RefreshTokensService } from './refresh-tokens.service';

jest.mock('bcrypt', () => {
  const actual = jest.requireActual<typeof bcrypt>('bcrypt');
  return { ...actual, compare: jest.fn(actual.compare) };
});

const EMAIL = 'an@example.com';
const PASSWORD = 'matkhau123';

describe('AuthService', () => {
  const users = {
    findOneBy: jest.fn(),
    create: jest.fn((data: Partial<User>) => data),
    save: jest.fn(),
  };
  const refreshTokens = { save: jest.fn() };
  const jwt = { signAsync: jest.fn().mockResolvedValue('token-gia-lap') };
  let service: AuthService;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      providers: [
        AuthService,
        UsersService,
        RefreshTokensService,
        { provide: getRepositoryToken(User), useValue: users },
        { provide: getRepositoryToken(RefreshToken), useValue: refreshTokens },
        { provide: JwtService, useValue: jwt },
      ],
    }).compile();

    service = moduleRef.get(AuthService);
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  const existingUser = async (overrides: Partial<User> = {}) => {
    users.findOneBy.mockResolvedValue({
      id: 'u1',
      email: EMAIL,
      passwordHash: await bcrypt.hash(PASSWORD, 10),
      role: UserRole.Member,
      lockedAt: null,
      ...overrides,
    });
  };

  describe('login', () => {
    it('trả accessToken khi mật khẩu đúng', async () => {
      await existingUser();

      const kq = await service.login({ email: EMAIL, password: PASSWORD });

      expect(kq.accessToken).toBe('token-gia-lap');
      expect(kq.refreshToken).toEqual(expect.any(String));
      expect(jwt.signAsync).toHaveBeenCalledWith({
        id: 'u1',
        email: EMAIL,
        role: UserRole.Member,
      });
      expect(refreshTokens.save).toHaveBeenCalledTimes(1);
    });

    it('sai mật khẩu ném INVALID_CREDENTIALS', async () => {
      await existingUser();

      await expect(
        service.login({ email: EMAIL, password: 'sai' }),
      ).rejects.toMatchObject({ response: { code: 'INVALID_CREDENTIALS' } });
      expect(jwt.signAsync).not.toHaveBeenCalled();
    });

    it('email không tồn tại ném INVALID_CREDENTIALS, vẫn chạy bcrypt.compare', async () => {
      users.findOneBy.mockResolvedValue(null);

      await expect(
        service.login({ email: 'khongco@example.com', password: PASSWORD }),
      ).rejects.toMatchObject({ response: { code: 'INVALID_CREDENTIALS' } });
      expect(bcrypt.compare).toHaveBeenCalledTimes(1);
      expect(jwt.signAsync).not.toHaveBeenCalled();
    });

    it('tài khoản bị khoá ném ACCOUNT_LOCKED', async () => {
      await existingUser({ lockedAt: new Date() });

      await expect(
        service.login({ email: EMAIL, password: PASSWORD }),
      ).rejects.toMatchObject({ response: { code: 'ACCOUNT_LOCKED' } });
      expect(jwt.signAsync).not.toHaveBeenCalled();
      expect(refreshTokens.save).not.toHaveBeenCalled();
    });
  });

  describe('register', () => {
    const dto = { email: EMAIL, password: PASSWORD, displayName: 'An' };

    it('email trùng ném 409 EMAIL_TAKEN', async () => {
      await existingUser();

      await expect(service.register(dto)).rejects.toMatchObject({
        status: 409,
        response: { code: 'EMAIL_TAKEN' },
      });
      expect(users.save).not.toHaveBeenCalled();
    });

    it('kết quả trả về không chứa passwordHash', async () => {
      users.findOneBy.mockResolvedValue(null);
      users.save.mockImplementation((user: Partial<User>) =>
        Promise.resolve({
          ...user,
          id: 'u2',
          role: UserRole.Member,
          createdAt: new Date(),
        }),
      );

      const kq = await service.register(dto);

      expect(kq).toMatchObject({ id: 'u2', email: EMAIL, displayName: 'An' });
      expect(kq).not.toHaveProperty('passwordHash');
      const saved = users.save.mock.calls[0][0] as User;
      expect(await bcrypt.compare(PASSWORD, saved.passwordHash)).toBe(true);
    });
  });
});
