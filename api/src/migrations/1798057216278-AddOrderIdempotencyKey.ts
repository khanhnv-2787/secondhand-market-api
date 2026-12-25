import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddOrderIdempotencyKey1798057216278 implements MigrationInterface {
  name = 'AddOrderIdempotencyKey1798057216278';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "orders" ADD "idempotency_key" character varying(100)`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_orders_buyer_idempotency_key" ON "orders" ("buyer_id", "idempotency_key") `,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX "public"."uq_orders_buyer_idempotency_key"`,
    );
    await queryRunner.query(
      `ALTER TABLE "orders" DROP COLUMN "idempotency_key"`,
    );
  }
}
