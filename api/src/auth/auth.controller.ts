import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { ErrorResponseDto, errorExample } from '../common/error-response.dto';
import { UserResponseDto } from '../users/user-response.dto';
import { AuthService } from './auth.service';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import { AuthTokensResponseDto } from './dto/auth-tokens-response.dto';
import { RefreshTokenDto } from './dto/refresh-token.dto';
import { Public } from './public.decorator';
import { Throttle } from '@nestjs/throttler';
import { AUTH_RATE_LIMIT } from '../common/rate-limits';
import { ErrorCode } from '../common/error-codes';

@ApiTags('auth')
@Public()
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post('register')
  @Throttle(AUTH_RATE_LIMIT)
  @ApiOperation({ summary: 'Dang ky' })
  @ApiCreatedResponse({ type: UserResponseDto })
  @ApiBadRequestResponse({ type: ErrorResponseDto })
  @ApiConflictResponse({
    type: ErrorResponseDto,
    example: errorExample(
      ErrorCode.EMAIL_TAKEN,
      'Email da duoc su dung',
      '/v1/auth/register',
    ),
  })
  register(@Body() dto: RegisterDto): Promise<UserResponseDto> {
    return this.auth.register(dto);
  }

  @Post('login')
  @Throttle(AUTH_RATE_LIMIT)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Dang nhap' })
  @ApiOkResponse({ type: AuthTokensResponseDto })
  @ApiUnauthorizedResponse({
    type: ErrorResponseDto,
    example: errorExample(
      ErrorCode.INVALID_CREDENTIALS,
      'Email hoac mat khau sai',
      '/v1/auth/login',
    ),
  })
  login(@Body() dto: LoginDto): Promise<AuthTokensResponseDto> {
    return this.auth.login(dto);
  }

  @Post('refresh')
  @Throttle(AUTH_RATE_LIMIT)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Doi refresh token lay cap token moi' })
  @ApiOkResponse({ type: AuthTokensResponseDto })
  @ApiUnauthorizedResponse({
    type: ErrorResponseDto,
    example: errorExample(
      ErrorCode.INVALID_REFRESH_TOKEN,
      'Refresh token khong hop le',
      '/v1/auth/refresh',
    ),
  })
  refresh(@Body() dto: RefreshTokenDto): Promise<AuthTokensResponseDto> {
    return this.auth.refresh(dto.refreshToken);
  }

  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Dang xuat' })
  @ApiNoContentResponse()
  logout(@Body() dto: RefreshTokenDto): Promise<void> {
    return this.auth.logout(dto.refreshToken);
  }
}
