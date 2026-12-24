import { HttpStatus, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AppError } from '../common/app-error';
import { Paginated } from '../common/paginated-result';
import { Category } from '../categories/category.entity';
import { Order } from '../orders/order.entity';
import { CreatePostDto } from './dto/create-post.dto';
import { QueryPostsDto } from './dto/query-posts.dto';
import { applyPostFilters } from './apply-post-filters';
import { UpdatePostDto } from './dto/update-post.dto';
import { Post } from './post.entity';
import { PostStatus } from './post-status.enum';
import { ErrorCode } from '../common/error-codes';

@Injectable()
export class PostsService {
  constructor(
    @InjectRepository(Post)
    private readonly posts: Repository<Post>,
    @InjectRepository(Category)
    private readonly categories: Repository<Category>,
    @InjectRepository(Order)
    private readonly orders: Repository<Order>,
  ) {}

  async findAll(q: QueryPostsDto): Promise<Paginated<Post>> {
    const { page, limit, sortBy, order } = q;
    const [items, total] = await applyPostFilters(
      this.posts
        .createQueryBuilder('post')
        .leftJoin('post.seller', 'seller')
        .addSelect(['seller.id', 'seller.displayName']),
      q,
    )
      .orderBy(`post.${sortBy}`, order)
      .addOrderBy('post.id', order)
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

    return Paginated.of(items, total, q);
  }

  async findOne(id: string): Promise<Post> {
    const post = await this.posts.findOneBy({ id });
    if (!post) {
      throw new AppError(
        ErrorCode.POST_NOT_FOUND,
        'Không tìm thấy tin đăng',
        HttpStatus.NOT_FOUND,
      );
    }
    return post;
  }

  async create(dto: CreatePostDto, sellerId: string): Promise<Post> {
    await this.assertCategoryExists(dto.categoryId);
    return this.posts.save(
      this.posts.create({
        title: dto.title,
        description: dto.description ?? null,
        price: String(dto.price),
        categoryId: dto.categoryId,
        sellerId,
        status: PostStatus.Available,
      }),
    );
  }

  async update(post: Post, dto: UpdatePostDto): Promise<Post> {
    this.assertNotSold(post);
    if (dto.categoryId) await this.assertCategoryExists(dto.categoryId);

    // Chỉ ghi các cột có trong DTO: `post` là bản đọc từ trước, save() cả
    // entity sẽ ghi đè status mà luồng đặt mua vừa đổi.
    const changes: Partial<Post> = {};
    if (dto.title !== undefined) changes.title = dto.title;
    if (dto.description !== undefined) changes.description = dto.description;
    if (dto.price !== undefined) changes.price = String(dto.price);
    if (dto.categoryId !== undefined) changes.categoryId = dto.categoryId;
    if (Object.keys(changes).length > 0) {
      await this.posts.update({ id: post.id }, changes);
    }
    return this.findOne(post.id);
  }

  async remove(post: Post): Promise<void> {
    this.assertNotSold(post);
    if (await this.orders.existsBy({ postId: post.id })) {
      throw new AppError(
        ErrorCode.POST_HAS_ORDERS,
        'Tin đã có đơn mua, không xoá được',
        HttpStatus.CONFLICT,
      );
    }
    await this.posts.remove(post);
  }

  private assertNotSold(post: Post): void {
    if (post.status === PostStatus.Sold) {
      throw new AppError(
        ErrorCode.POST_SOLD,
        'Tin đã bán, không sửa hoặc xoá được',
        HttpStatus.FORBIDDEN,
      );
    }
  }

  private async assertCategoryExists(categoryId: string): Promise<void> {
    if (!(await this.categories.existsBy({ id: categoryId }))) {
      throw new AppError(
        ErrorCode.CATEGORY_NOT_FOUND,
        'Danh mục không tồn tại',
      );
    }
  }
}
