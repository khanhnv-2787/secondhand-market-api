import { ApiProperty } from '@nestjs/swagger';
import { Post } from '../post.entity';
import { PostResponseDto } from './post-response.dto';

export class SellerSummaryDto {
  @ApiProperty({ example: '7f1c0b9e-2a4d-4c1e-9b3a-1d2e3f4a5b6c' })
  id!: string;

  @ApiProperty({ example: 'Khanh' })
  displayName!: string;
}

export class PostListItemDto extends PostResponseDto {
  @ApiProperty({ type: SellerSummaryDto })
  seller!: SellerSummaryDto;

  static fromEntity(post: Post): PostListItemDto {
    return Object.assign(PostResponseDto.fromEntity(post), {
      seller: { id: post.seller.id, displayName: post.seller.displayName },
    });
  }
}
