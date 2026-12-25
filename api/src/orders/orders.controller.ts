import {
  Body,
  Controller,
  Get,
  HttpStatus,
  Post,
  Query,
  UseInterceptors,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiHeader,
  ApiUnauthorizedResponse,
  ApiOperation,
  ApiTags,
  ApiUnprocessableEntityResponse,
} from '@nestjs/swagger';
import { CurrentUser } from '../auth/current-user.decorator';
import { ApiEnvelopeResponse } from '../common/api-envelope-response.decorator';
import { ErrorCode } from '../common/error-codes';
import { ErrorResponseDto, errorExample } from '../common/error-response.dto';
import { Paginated } from '../common/paginated-result';
import { PaginationQueryDto } from '../common/pagination-query.dto';
import { TransformInterceptor } from '../common/transform.interceptor';
import { CreateOrderDto } from './dto/create-order.dto';
import {
  IDEMPOTENCY_KEY_HEADER,
  IDEMPOTENCY_KEY_MAX_LENGTH,
  IdempotencyKey,
} from './idempotency-key.decorator';
import { OrderResponseDto } from './dto/order-response.dto';
import { OrdersService } from './orders.service';

@ApiTags('orders')
@UseInterceptors(TransformInterceptor)
@Controller('orders')
export class OrdersController {
  constructor(private readonly ordersService: OrdersService) {}

  @Get()
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Danh sach don cua chinh nguoi dang dang nhap' })
  @ApiEnvelopeResponse(OrderResponseDto, { paginated: true })
  @ApiUnauthorizedResponse({ type: ErrorResponseDto })
  async findMine(
    @CurrentUser('id') buyerId: string,
    @Query() query: PaginationQueryDto,
  ): Promise<Paginated<OrderResponseDto>> {
    const orders = await this.ordersService.findMine(buyerId, query);
    return orders.map((order) => OrderResponseDto.fromEntity(order));
  }

  @Post()
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Dat mua mot tin dang' })
  @ApiHeader({
    name: IDEMPOTENCY_KEY_HEADER,
    required: false,
    description: `Khoa duy nhat cho moi y dinh dat mua (1-${IDEMPOTENCY_KEY_MAX_LENGTH} ky tu). Gui lai cung khoa va cung postId thi nhan lai dung don da tao; cung khoa nhung postId khac thi 422.`,
  })
  @ApiEnvelopeResponse(OrderResponseDto, { status: HttpStatus.CREATED })
  @ApiBadRequestResponse({
    type: ErrorResponseDto,
    description: 'Du lieu sai, POST_NOT_FOUND hoac QT1_SELF_PURCHASE',
    example: errorExample(
      ErrorCode.QT1_SELF_PURCHASE,
      'Khong tu mua do cua minh (QT1)',
      '/v1/orders',
    ),
  })
  @ApiUnauthorizedResponse({ type: ErrorResponseDto })
  @ApiConflictResponse({
    type: ErrorResponseDto,
    description: 'QT2_NOT_AVAILABLE hoac QT3_ORDER_EXISTS',
    example: errorExample(
      ErrorCode.QT2_NOT_AVAILABLE,
      'Tin khong con o trang thai available (QT2)',
      '/v1/orders',
    ),
  })
  @ApiUnprocessableEntityResponse({
    type: ErrorResponseDto,
    example: errorExample(
      ErrorCode.IDEMPOTENCY_KEY_REUSED,
      'Idempotency-Key da dung cho mot tin khac',
      '/v1/orders',
    ),
  })
  async create(
    @Body() dto: CreateOrderDto,
    @CurrentUser('id') buyerId: string,
    @IdempotencyKey() idempotencyKey?: string,
  ): Promise<OrderResponseDto> {
    return OrderResponseDto.fromEntity(
      await this.ordersService.place(dto.postId, buyerId, idempotencyKey),
    );
  }
}
