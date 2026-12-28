import {
  Body,
  Controller,
  Get,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseInterceptors,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { CurrentUser } from '../auth/current-user.decorator';
import { Public } from '../auth/public.decorator';
import { ApiEnvelopeResponse } from '../common/api-envelope-response.decorator';
import { ErrorCode } from '../common/error-codes';
import { ErrorResponseDto, errorExample } from '../common/error-response.dto';
import { Paginated } from '../common/paginated-result';
import { PaginationQueryDto } from '../common/pagination-query.dto';
import { TransformInterceptor } from '../common/transform.interceptor';
import { CreateReviewDto } from './dto/create-review.dto';
import { ReviewResponseDto } from './dto/review-response.dto';
import { ReviewsService } from './reviews.service';

@ApiTags('reviews')
@UseInterceptors(TransformInterceptor)
@Controller('reviews')
export class ReviewsController {
  constructor(private readonly reviewsService: ReviewsService) {}

  @Public()
  @Get('user/:id')
  @ApiOperation({ summary: 'Danh gia mot nguoi nhan duoc, moi nhat truoc' })
  @ApiEnvelopeResponse(ReviewResponseDto, { paginated: true })
  @ApiBadRequestResponse({
    type: ErrorResponseDto,
    description: 'id khong phai uuid',
  })
  @ApiNotFoundResponse({
    type: ErrorResponseDto,
    description: 'USER_NOT_FOUND',
  })
  async findReceived(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: PaginationQueryDto,
  ): Promise<Paginated<ReviewResponseDto>> {
    const reviews = await this.reviewsService.findReceived(id, query);
    return reviews.map((review) => ReviewResponseDto.fromEntity(review));
  }

  @Post()
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Nguoi mua danh gia don da completed (QT6)' })
  @ApiEnvelopeResponse(ReviewResponseDto, { status: HttpStatus.CREATED })
  @ApiBadRequestResponse({ type: ErrorResponseDto, description: 'Du lieu sai' })
  @ApiUnauthorizedResponse({ type: ErrorResponseDto })
  @ApiForbiddenResponse({
    type: ErrorResponseDto,
    description: 'NOT_ORDER_BUYER: khong phai nguoi mua trong don',
  })
  @ApiNotFoundResponse({
    type: ErrorResponseDto,
    description: 'ORDER_NOT_FOUND',
  })
  @ApiConflictResponse({
    type: ErrorResponseDto,
    description: 'QT6_ORDER_NOT_COMPLETED hoac QT6_ALREADY_REVIEWED',
    example: errorExample(
      ErrorCode.QT6_ORDER_NOT_COMPLETED,
      'Chi danh gia duoc khi don da completed (QT6)',
      '/v1/reviews',
    ),
  })
  async create(
    @Body() dto: CreateReviewDto,
    @CurrentUser('id') reviewerId: string,
  ): Promise<ReviewResponseDto> {
    return ReviewResponseDto.fromEntity(
      await this.reviewsService.create(dto, reviewerId),
    );
  }
}
