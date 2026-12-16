import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { CurrentUser } from '../auth/current-user.decorator';
import { Public } from '../auth/public.decorator';
import { ErrorResponseDto, errorExample } from '../common/error-response.dto';
import { CreatePostDto } from './dto/create-post.dto';
import { PostResponseDto } from './dto/post-response.dto';
import { PostsService } from './posts.service';

@ApiTags('posts')
@Controller('posts')
export class PostsController {
  constructor(private readonly postsService: PostsService) {}

  @Public()
  @Get()
  @ApiOperation({ summary: 'Danh sach tin dang' })
  @ApiOkResponse({ type: PostResponseDto, isArray: true })
  async findAll(): Promise<PostResponseDto[]> {
    const posts = await this.postsService.findAll();
    return posts.map((post) => PostResponseDto.fromEntity(post));
  }

  @Public()
  @Get(':id')
  @ApiOperation({ summary: 'Chi tiet tin dang' })
  @ApiOkResponse({ type: PostResponseDto })
  @ApiNotFoundResponse({
    type: ErrorResponseDto,
    example: errorExample(
      'POST_NOT_FOUND',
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
  @ApiCreatedResponse({ type: PostResponseDto })
  @ApiBadRequestResponse({
    type: ErrorResponseDto,
    example: errorExample(
      'CATEGORY_NOT_FOUND',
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
}
