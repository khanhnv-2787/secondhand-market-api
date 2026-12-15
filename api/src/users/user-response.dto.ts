import { ApiProperty } from '@nestjs/swagger';
import { User } from './user.entity';
import { UserRole } from './user-role.enum';

export class UserResponseDto {
  @ApiProperty({ example: '7f1c0b9e-2a4d-4c1e-9b3a-1d2e3f4a5b6c' })
  id!: string;

  @ApiProperty({ example: 'abc@example.com' })
  email!: string;

  @ApiProperty({ example: 'Abc' })
  displayName!: string;

  @ApiProperty({ enum: UserRole, example: UserRole.Member })
  role!: UserRole;

  @ApiProperty({ example: '2026-12-09T03:00:00.000Z' })
  createdAt!: Date;

  static fromEntity(user: User): UserResponseDto {
    return {
      id: user.id,
      email: user.email,
      displayName: user.displayName,
      role: user.role,
      createdAt: user.createdAt,
    };
  }
}
