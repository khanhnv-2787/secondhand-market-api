import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddUniqueActiveOrderPerPost1798056474138 implements MigrationInterface {
  name = 'AddUniqueActiveOrderPerPost1798056474138';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      UPDATE "orders" SET "status" = 'cancelled'
      WHERE "id" IN (
          SELECT "id" FROM (
              SELECT "id", ROW_NUMBER() OVER (
                  PARTITION BY "post_id" ORDER BY "created_at", "id"
              ) AS "rn"
              FROM "orders"
              WHERE "status" IN ('pending', 'confirmed')
          ) "ranked"
          WHERE "rn" > 1
      )
    `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_orders_active_post" ON "orders" ("post_id") WHERE "status" IN ('pending', 'confirmed')`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "public"."uq_orders_active_post"`);
  }
}
