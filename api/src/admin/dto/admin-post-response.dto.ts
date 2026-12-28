import { ApiProperty } from '@nestjs/swagger';
import { PostResponseDto } from '../../posts/dto/post-response.dto';
import { Post } from '../../posts/post.entity';

export class AdminPostResponseDto extends PostResponseDto {
  @ApiProperty({
    type: Date,
    nullable: true,
    example: '2026-12-28T03:00:00.000Z',
    description: 'Moc go tin; null neu tin chua bi go',
  })
  deletedAt!: Date | null;

  static fromEntity(post: Post): AdminPostResponseDto {
    return { ...PostResponseDto.fromEntity(post), deletedAt: post.deletedAt };
  }
}
