import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddReviewCountAndRevieweeIndex1798441959528 implements MigrationInterface {
  name = 'AddReviewCountAndRevieweeIndex1798441959528';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "users" ADD "review_count" integer NOT NULL DEFAULT '0'`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_reviews_reviewee_created_at" ON "reviews" ("reviewee_id", "created_at") `,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX "public"."idx_reviews_reviewee_created_at"`,
    );
    await queryRunner.query(`ALTER TABLE "users" DROP COLUMN "review_count"`);
  }
}
