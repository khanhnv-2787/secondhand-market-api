import {
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  UseInterceptors,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Roles } from '../auth/roles.decorator';
import { ApiEnvelopeResponse } from '../common/api-envelope-response.decorator';
import { ErrorCode } from '../common/error-codes';
import { ErrorResponseDto, errorExample } from '../common/error-response.dto';
import { TransformInterceptor } from '../common/transform.interceptor';
import { UserRole } from '../users/user-role.enum';
import { AdminService } from './admin.service';
import { AdminPostResponseDto } from './dto/admin-post-response.dto';
import { LockedUserResponseDto } from './dto/locked-user-response.dto';

@ApiTags('admin')
@ApiBearerAuth()
@ApiBadRequestResponse({
  type: ErrorResponseDto,
  description: 'id khong phai uuid',
})
@ApiUnauthorizedResponse({ type: ErrorResponseDto })
@ApiForbiddenResponse({
  type: ErrorResponseDto,
  description: 'FORBIDDEN_ROLE: khong phai admin',
  example: errorExample(
    ErrorCode.FORBIDDEN_ROLE,
    'Vai tro khong du quyen',
    '/v1/admin/users/7f1c0b9e-2a4d-4c1e-9b3a-1d2e3f4a5b6c/lock',
  ),
})
@Roles(UserRole.Admin)
@UseInterceptors(TransformInterceptor)
@Controller('admin')
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  @Get('posts/:id')
  @ApiOperation({ summary: 'Xem tin, ke ca tin da go' })
  @ApiEnvelopeResponse(AdminPostResponseDto)
  @ApiNotFoundResponse({
    type: ErrorResponseDto,
    description: 'POST_NOT_FOUND',
  })
  async findPost(
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<AdminPostResponseDto> {
    return AdminPostResponseDto.fromEntity(
      await this.adminService.findPost(id),
    );
  }

  @Delete('posts/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Go tin vi pham (xoa mem, giu du lieu)' })
  @ApiNoContentResponse({ description: 'Da go' })
  @ApiNotFoundResponse({
    type: ErrorResponseDto,
    description: 'POST_NOT_FOUND',
  })
  async removePost(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
    await this.adminService.removePost(id);
  }

  @Patch('users/:id/lock')
  @ApiOperation({ summary: 'Khoa tai khoan (ghi moc locked_at)' })
  @ApiEnvelopeResponse(LockedUserResponseDto)
  @ApiNotFoundResponse({
    type: ErrorResponseDto,
    description: 'USER_NOT_FOUND',
  })
  async lockUser(
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<LockedUserResponseDto> {
    return LockedUserResponseDto.fromEntity(
      await this.adminService.lockUser(id),
    );
  }
}
