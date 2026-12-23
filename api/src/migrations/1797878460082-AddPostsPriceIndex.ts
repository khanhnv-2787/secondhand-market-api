import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddPostsPriceIndex1797878460082 implements MigrationInterface {
  name = 'AddPostsPriceIndex1797878460082';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE INDEX "idx_posts_price" ON "posts" ("price") `,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "public"."idx_posts_price"`);
  }
}
