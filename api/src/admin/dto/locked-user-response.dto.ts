import { ApiProperty } from '@nestjs/swagger';
import { User } from '../../users/user.entity';

export class LockedUserResponseDto {
  @ApiProperty({ example: '7f1c0b9e-2a4d-4c1e-9b3a-1d2e3f4a5b6c' })
  id!: string;

  @ApiProperty({ example: '2026-12-28T03:00:00.000Z' })
  lockedAt!: Date;

  static fromEntity(user: User & { lockedAt: Date }): LockedUserResponseDto {
    return { id: user.id, lockedAt: user.lockedAt };
  }
}
