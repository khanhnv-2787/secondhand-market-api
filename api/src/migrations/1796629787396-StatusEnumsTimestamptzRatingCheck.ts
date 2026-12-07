import { MigrationInterface, QueryRunner } from 'typeorm';

const TIMESTAMP_TABLES = ['users', 'posts', 'orders', 'reviews'];

/**
 * Hand-edited from the generated version: TypeORM emitted DROP COLUMN + ADD,
 * which wipes existing data. ALTER COLUMN ... TYPE ... USING converts in place.
 * Existing `timestamp` values are treated as UTC (the DB container's zone).
 */
export class StatusEnumsTimestamptzRatingCheck1796629787396 implements MigrationInterface {
  name = 'StatusEnumsTimestamptzRatingCheck1796629787396';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TYPE "public"."order_status" AS ENUM('pending', 'confirmed', 'completed', 'cancelled')`,
    );
    await queryRunner.query(
      `ALTER TABLE "orders" ALTER COLUMN "status" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "orders" ALTER COLUMN "status" TYPE "public"."order_status" USING "status"::"public"."order_status"`,
    );
    await queryRunner.query(
      `ALTER TABLE "orders" ALTER COLUMN "status" SET DEFAULT 'pending'`,
    );

    await queryRunner.query(
      `CREATE TYPE "public"."post_status" AS ENUM('available', 'reserved', 'sold')`,
    );
    await queryRunner.query(
      `ALTER TABLE "posts" ALTER COLUMN "status" TYPE "public"."post_status" USING "status"::"public"."post_status"`,
    );

    for (const table of TIMESTAMP_TABLES) {
      await queryRunner.query(
        `ALTER TABLE "${table}" ALTER COLUMN "created_at" TYPE TIMESTAMP WITH TIME ZONE USING "created_at" AT TIME ZONE 'UTC'`,
      );
    }

    await queryRunner.query(
      `ALTER TABLE "reviews" ADD CONSTRAINT "CHK_reviews_rating_range" CHECK ("rating" BETWEEN 1 AND 5)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "reviews" DROP CONSTRAINT "CHK_reviews_rating_range"`,
    );

    for (const table of TIMESTAMP_TABLES) {
      await queryRunner.query(
        `ALTER TABLE "${table}" ALTER COLUMN "created_at" TYPE TIMESTAMP USING "created_at" AT TIME ZONE 'UTC'`,
      );
    }

    await queryRunner.query(
      `ALTER TABLE "posts" ALTER COLUMN "status" TYPE character varying(20) USING "status"::text`,
    );
    await queryRunner.query(`DROP TYPE "public"."post_status"`);

    await queryRunner.query(
      `ALTER TABLE "orders" ALTER COLUMN "status" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "orders" ALTER COLUMN "status" TYPE character varying(20) USING "status"::text`,
    );
    await queryRunner.query(
      `ALTER TABLE "orders" ALTER COLUMN "status" SET DEFAULT 'pending'`,
    );
    await queryRunner.query(`DROP TYPE "public"."order_status"`);
  }
}
