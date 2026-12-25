import {
  Body,
  Controller,
  Get,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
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
import { OrderStatusHistoryResponseDto } from './dto/order-status-history-response.dto';
import { OrderAction } from './order-transitions';
import { OrderTransitionsService } from './order-transitions.service';
import { OrdersService } from './orders.service';
import {
  ApiOrderPartyErrors,
  ApiOrderTransition,
} from './orders-swagger.decorators';

@ApiTags('orders')
@UseInterceptors(TransformInterceptor)
@Controller('orders')
export class OrdersController {
  constructor(
    private readonly ordersService: OrdersService,
    private readonly orderTransitions: OrderTransitionsService,
  ) {}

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

  @Get(':id/history')
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Lich su chuyen trang thai cua don, cu nhat truoc',
  })
  @ApiEnvelopeResponse(OrderStatusHistoryResponseDto, { isArray: true })
  @ApiOrderPartyErrors()
  async findHistory(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('id') userId: string,
  ): Promise<OrderStatusHistoryResponseDto[]> {
    const rows = await this.ordersService.findHistoryForParty(id, userId);
    return rows.map((row) => OrderStatusHistoryResponseDto.fromEntity(row));
  }

  @Get(':id')
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Chi tiet don, chi nguoi mua va nguoi ban cua don xem duoc',
  })
  @ApiEnvelopeResponse(OrderResponseDto)
  @ApiOrderPartyErrors()
  async findOne(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('id') userId: string,
  ): Promise<OrderResponseDto> {
    return OrderResponseDto.fromEntity(
      await this.ordersService.findOneForParty(id, userId),
    );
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

  @Patch(':id/confirm')
  @ApiOrderTransition('Nguoi ban xac nhan don: pending -> confirmed')
  confirm(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('id') userId: string,
  ): Promise<OrderResponseDto> {
    return this.transition(id, userId, 'confirm');
  }

  @Patch(':id/complete')
  @ApiOrderTransition(
    'Nguoi mua nhan hang: confirmed -> completed, tin sang sold',
  )
  complete(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('id') userId: string,
  ): Promise<OrderResponseDto> {
    return this.transition(id, userId, 'complete');
  }

  @Patch(':id/cancel')
  @ApiOrderTransition('Huy don tu pending/confirmed, tin ve available')
  cancel(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('id') userId: string,
  ): Promise<OrderResponseDto> {
    return this.transition(id, userId, 'cancel');
  }

  private async transition(
    id: string,
    userId: string,
    action: OrderAction,
  ): Promise<OrderResponseDto> {
    return OrderResponseDto.fromEntity(
      await this.orderTransitions.transition(id, userId, action),
    );
  }
}
