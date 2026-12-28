import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddRevieweeToReviews1798421718454 implements MigrationInterface {
  name = 'AddRevieweeToReviews1798421718454';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "reviews" RENAME CONSTRAINT "UQ_e4b0ed40bdd0f318108612c2851" TO "uq_reviews_order"`,
    );
    await queryRunner.query(
      `ALTER TABLE "reviews" ADD "reviewee_id" uuid NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "reviews" ADD CONSTRAINT "FK_a7b3e1afadd6b52f3b6864745e3" FOREIGN KEY ("reviewee_id") REFERENCES "users"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "reviews" DROP CONSTRAINT "FK_a7b3e1afadd6b52f3b6864745e3"`,
    );
    await queryRunner.query(`ALTER TABLE "reviews" DROP COLUMN "reviewee_id"`);
    await queryRunner.query(
      `ALTER TABLE "reviews" RENAME CONSTRAINT "uq_reviews_order" TO "UQ_e4b0ed40bdd0f318108612c2851"`,
    );
  }
}
