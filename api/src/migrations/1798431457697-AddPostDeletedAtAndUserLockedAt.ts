import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddPostDeletedAtAndUserLockedAt1798431457697 implements MigrationInterface {
  name = 'AddPostDeletedAtAndUserLockedAt1798431457697';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "posts" ADD "deleted_at" TIMESTAMP WITH TIME ZONE`,
    );
    await queryRunner.query(
      `ALTER TABLE "users" ADD "locked_at" TIMESTAMP WITH TIME ZONE`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "users" DROP COLUMN "locked_at"`);
    await queryRunner.query(`ALTER TABLE "posts" DROP COLUMN "deleted_at"`);
  }
}
