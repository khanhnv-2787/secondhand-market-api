import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddRatingToUsers1798429639338 implements MigrationInterface {
  name = 'AddRatingToUsers1798429639338';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "users" ADD "rating" numeric(2,1) NOT NULL DEFAULT '0'`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "users" DROP COLUMN "rating"`);
  }
}
