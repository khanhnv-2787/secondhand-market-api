import { Controller, Get, HttpStatus } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { AppError } from '../common/app-error';
import { ErrorResponseDto, errorExample } from '../common/error-response.dto';
import { CurrentUser } from './current-user.decorator';
import type { JwtPayload } from './jwt-payload';
import { UsersService } from '../users/users.service';
import { UserResponseDto } from '../users/user-response.dto';
import { ErrorCode } from '../common/error-codes';

@ApiTags('auth')
@ApiBearerAuth()
@Controller('auth')
export class MeController {
  constructor(private readonly users: UsersService) {}

  @Get('me')
  @ApiOperation({ summary: 'Thong tin nguoi dung dang dang nhap' })
  @ApiOkResponse({ type: UserResponseDto })
  @ApiUnauthorizedResponse({
    type: ErrorResponseDto,
    example: errorExample(
      ErrorCode.INVALID_TOKEN,
      'Token khong hop le',
      '/v1/auth/me',
    ),
  })
  async me(@CurrentUser() payload: JwtPayload): Promise<UserResponseDto> {
    const user = await this.users.findById(payload.id);
    if (!user) {
      throw new AppError(
        ErrorCode.INVALID_TOKEN,
        'Token không hợp lệ',
        HttpStatus.UNAUTHORIZED,
      );
    }
    return UserResponseDto.fromEntity(user);
  }
}
