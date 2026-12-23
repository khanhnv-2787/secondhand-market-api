import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddOrderAmount1797990000000 implements MigrationInterface {
  name = 'AddOrderAmount1797990000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "orders" ADD "amount" numeric(12,0)`);
    await queryRunner.query(
      `UPDATE "orders" o SET "amount" = p."price" FROM "posts" p WHERE p."id" = o."post_id"`,
    );
    await queryRunner.query(
      `ALTER TABLE "orders" ALTER COLUMN "amount" SET NOT NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "orders" DROP COLUMN "amount"`);
  }
}
