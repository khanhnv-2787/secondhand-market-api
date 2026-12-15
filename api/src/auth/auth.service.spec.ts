import * as bcrypt from 'bcrypt';
import { JwtService } from '@nestjs/jwt';
import { UsersService } from '../users/users.service';
import { AuthService } from './auth.service';
import { RefreshTokensService } from './refresh-tokens.service';

jest.mock('bcrypt', () => {
  const actual = jest.requireActual<typeof bcrypt>('bcrypt');
  return { ...actual, compare: jest.fn(actual.compare) };
});

describe('AuthService.login', () => {
  const users = { findByEmail: jest.fn() };
  const service = new AuthService(
    users as unknown as UsersService,
    {} as JwtService,
    {} as RefreshTokensService,
  );

  it('email không tồn tại vẫn chạy bcrypt.compare', async () => {
    users.findByEmail.mockResolvedValue(null);

    await expect(
      service.login({ email: 'khongco@example.com', password: 'matkhau123' }),
    ).rejects.toMatchObject({ code: 'INVALID_CREDENTIALS' });
    expect(bcrypt.compare).toHaveBeenCalledTimes(1);
  });
});
