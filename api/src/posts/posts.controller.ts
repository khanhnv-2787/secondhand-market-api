import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Patch,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import { CurrentUser } from '../auth/current-user.decorator';
import { Public } from '../auth/public.decorator';
import { ApiEnvelopeResponse } from '../common/api-envelope-response.decorator';
import { Paginated } from '../common/paginated-result';
import { TransformInterceptor } from '../common/transform.interceptor';
import { ErrorResponseDto, errorExample } from '../common/error-response.dto';
import { CreatePostDto } from './dto/create-post.dto';
import { PostListItemDto } from './dto/post-list-item.dto';
import { PostResponseDto } from './dto/post-response.dto';
import { QueryPostsDto } from './dto/query-posts.dto';
import { UpdatePostDto } from './dto/update-post.dto';
import { Post as PostEntity } from './post.entity';
import {
  LoadedPost,
  PostPolicy,
  RequirePostPolicy,
} from './post-policy.decorator';
import { PostPolicyGuard } from './post-policy.guard';
import { PostsService } from './posts.service';
import { ErrorCode } from '../common/error-codes';

@ApiTags('posts')
@UseInterceptors(TransformInterceptor)
@Controller('posts')
export class PostsController {
  constructor(private readonly postsService: PostsService) {}

  @Public()
  @Get()
  @ApiOperation({ summary: 'Danh sach tin dang' })
  @ApiEnvelopeResponse(PostListItemDto, { paginated: true })
  async findAll(
    @Query() query: QueryPostsDto,
  ): Promise<Paginated<PostListItemDto>> {
    const posts = await this.postsService.findAll(query);
    return posts.map((post) => PostListItemDto.fromEntity(post));
  }

  @Public()
  @Get(':id')
  @ApiOperation({ summary: 'Chi tiet tin dang' })
  @ApiEnvelopeResponse(PostResponseDto)
  @ApiNotFoundResponse({
    type: ErrorResponseDto,
    example: errorExample(
      ErrorCode.POST_NOT_FOUND,
      'Khong tim thay tin dang',
      '/v1/posts/3b9d6c1e-8f2a-4e5b-9c7d-0a1b2c3d4e5f',
    ),
  })
  async findOne(
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<PostResponseDto> {
    return PostResponseDto.fromEntity(await this.postsService.findOne(id));
  }

  @Post()
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Dang tin moi' })
  @ApiEnvelopeResponse(PostResponseDto, { status: HttpStatus.CREATED })
  @ApiBadRequestResponse({
    type: ErrorResponseDto,
    example: errorExample(
      ErrorCode.CATEGORY_NOT_FOUND,
      'Danh muc khong ton tai',
      '/v1/posts',
    ),
  })
  async create(
    @Body() dto: CreatePostDto,
    @CurrentUser('id') sellerId: string,
  ): Promise<PostResponseDto> {
    return PostResponseDto.fromEntity(
      await this.postsService.create(dto, sellerId),
    );
  }

  @Patch(':id')
  @RequirePostPolicy(PostPolicy.Owner)
  @UseGuards(PostPolicyGuard)
  @ApiBearerAuth()
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiOperation({ summary: 'Sua tin dang (chi chu tin, tin chua ban)' })
  @ApiEnvelopeResponse(PostResponseDto)
  @ApiForbiddenResponse({
    type: ErrorResponseDto,
    example: errorExample(
      ErrorCode.NOT_POST_OWNER,
      'Chi chu tin moi sua duoc tin nay',
      '/v1/posts/3b9d6c1e-8f2a-4e5b-9c7d-0a1b2c3d4e5f',
    ),
  })
  async update(
    @LoadedPost() post: PostEntity,
    @Body() dto: UpdatePostDto,
  ): Promise<PostResponseDto> {
    return PostResponseDto.fromEntity(
      await this.postsService.update(post, dto),
    );
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RequirePostPolicy(PostPolicy.OwnerOrAdmin)
  @UseGuards(PostPolicyGuard)
  @ApiBearerAuth()
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiOperation({ summary: 'Xoa tin dang (chu tin hoac quan tri vien)' })
  @ApiNoContentResponse({ description: 'Da xoa' })
  @ApiForbiddenResponse({ type: ErrorResponseDto })
  @ApiConflictResponse({
    type: ErrorResponseDto,
    example: errorExample(
      ErrorCode.POST_HAS_ORDERS,
      'Tin da co don mua, khong xoa duoc',
      '/v1/posts/3b9d6c1e-8f2a-4e5b-9c7d-0a1b2c3d4e5f',
    ),
  })
  async remove(@LoadedPost() post: PostEntity): Promise<void> {
    await this.postsService.remove(post);
  }
}
