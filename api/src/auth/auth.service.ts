import { HttpStatus, Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { QueryFailedError } from 'typeorm';
import { AppError } from '../common/app-error';
import { UsersService } from '../users/users.service';
import { UserResponseDto } from '../users/user-response.dto';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import { User } from '../users/user.entity';
import { AuthTokensResponseDto } from './dto/auth-tokens-response.dto';
import type { JwtPayload } from './jwt-payload';
import { RefreshTokensService } from './refresh-tokens.service';
import { ErrorCode } from '../common/error-codes';

export const BCRYPT_COST = 10;
const PG_UNIQUE_VIOLATION = '23505';
const DUMMY_PASSWORD_HASH = bcrypt.hashSync('dummy-password', BCRYPT_COST);

@Injectable()
export class AuthService {
  constructor(
    private readonly users: UsersService,
    private readonly jwt: JwtService,
    private readonly refreshTokens: RefreshTokensService,
  ) {}

  async register(dto: RegisterDto): Promise<UserResponseDto> {
    if (await this.users.findByEmail(dto.email)) throw emailTaken();

    const passwordHash = await bcrypt.hash(dto.password, BCRYPT_COST);
    try {
      const user = await this.users.create({
        email: dto.email,
        passwordHash,
        displayName: dto.displayName,
      });
      return UserResponseDto.fromEntity(user);
    } catch (err) {
      if (isUniqueViolation(err)) throw emailTaken();
      throw err;
    }
  }

  async login({ email, password }: LoginDto): Promise<AuthTokensResponseDto> {
    const user = await this.users.findByEmail(email);
    const ok = await bcrypt.compare(
      password,
      user?.passwordHash ?? DUMMY_PASSWORD_HASH,
    );
    if (!user || !ok) {
      throw new AppError(
        ErrorCode.INVALID_CREDENTIALS,
        'Email hoặc mật khẩu sai',
        HttpStatus.UNAUTHORIZED,
      );
    }
    assertNotLocked(user);
    return this.issueTokens(user);
  }

  async refresh(refreshToken: string): Promise<AuthTokensResponseDto> {
    const userId = await this.refreshTokens.consume(refreshToken);
    const user = userId && (await this.users.findById(userId));
    if (!user) {
      throw new AppError(
        ErrorCode.INVALID_REFRESH_TOKEN,
        'Refresh token không hợp lệ',
        HttpStatus.UNAUTHORIZED,
      );
    }
    assertNotLocked(user);
    return this.issueTokens(user);
  }

  logout(refreshToken: string): Promise<void> {
    return this.refreshTokens.revoke(refreshToken);
  }

  private async issueTokens(user: User): Promise<AuthTokensResponseDto> {
    const payload: JwtPayload = {
      id: user.id,
      email: user.email,
      role: user.role,
    };
    return {
      accessToken: await this.jwt.signAsync(payload),
      refreshToken: await this.refreshTokens.issue(user.id),
    };
  }
}

function assertNotLocked(user: User): void {
  if (user.lockedAt) {
    throw new AppError(
      ErrorCode.ACCOUNT_LOCKED,
      'Tài khoản đã bị khoá',
      HttpStatus.UNAUTHORIZED,
    );
  }
}

function emailTaken() {
  return new AppError(
    ErrorCode.EMAIL_TAKEN,
    'Email đã được sử dụng',
    HttpStatus.CONFLICT,
  );
}

function isUniqueViolation(err: unknown): boolean {
  return (
    err instanceof QueryFailedError &&
    (err.driverError as { code?: string })?.code === PG_UNIQUE_VIOLATION
  );
}
