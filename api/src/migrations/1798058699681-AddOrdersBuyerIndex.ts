import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddOrdersBuyerIndex1798058699681 implements MigrationInterface {
  name = 'AddOrdersBuyerIndex1798058699681';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE INDEX "idx_orders_buyer_created_at_id" ON "orders" ("buyer_id", "created_at", "id") `,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX "public"."idx_orders_buyer_created_at_id"`,
    );
  }
}
