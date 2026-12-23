import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddPostsSortAndCategoryIndexes1797906870438 implements MigrationInterface {
  name = 'AddPostsSortAndCategoryIndexes1797906870438';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE INDEX "idx_posts_category_created_at_id" ON "posts" ("category_id", "created_at", "id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_posts_created_at_id" ON "posts" ("created_at", "id") `,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "public"."idx_posts_created_at_id"`);
    await queryRunner.query(
      `DROP INDEX "public"."idx_posts_category_created_at_id"`,
    );
  }
}
