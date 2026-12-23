import * as bcrypt from 'bcrypt';
import { BCRYPT_COST } from '../auth/auth.service';
import dataSource from '../data-source';

const SEED_EMAIL = 'seed-seller@example.com';
const SEED_PASSWORD = 'matkhau123';
const TITLES = [
  'Xe Honda Wave cu',
  'Xe Wave Alpha 110',
  'iPhone 12 Pro',
  'Laptop Dell Latitude',
  'Ban hoc go',
  'Ghe xoay van phong',
  'Sach giao trinh Toan',
  'Tu lanh Samsung',
  'May anh Canon',
  'Xe dap the thao',
];

async function seedSamplePosts(count: number): Promise<void> {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Khong chay seed tren moi truong production');
  }
  await dataSource.initialize();
  try {
    await dataSource.transaction(async (db) => {
      const [{ id: sellerId }] = await db.query<{ id: string }[]>(
        `INSERT INTO users (email, password_hash, display_name)
         VALUES ($1, $2, 'Nguoi ban mau')
         ON CONFLICT (email) DO UPDATE SET display_name = EXCLUDED.display_name
         RETURNING id`,
        [SEED_EMAIL, await bcrypt.hash(SEED_PASSWORD, BCRYPT_COST)],
      );

      await db.query(
        'DELETE FROM orders WHERE post_id IN (SELECT id FROM posts WHERE seller_id = $1)',
        [sellerId],
      );
      await db.query('DELETE FROM posts WHERE seller_id = $1', [sellerId]);

      await db.query(
        `WITH cats AS (SELECT array_agg(id) AS ids FROM categories)
         INSERT INTO posts (title, price, status, seller_id, category_id, created_at)
         SELECT ($1::text[])[1 + floor(random() * array_length($1::text[], 1))::int] || ' #' || g,
                10000 + floor(random() * 50000000),
                'available',
                $2,
                cats.ids[1 + floor(random() * array_length(cats.ids, 1))::int],
                now() - random() * interval '365 days'
         FROM generate_series(1, $3::int) g, cats`,
        [TITLES, sellerId, count],
      );
    });
    await dataSource.query('ANALYZE posts');
    console.log(`Da tao ${count} tin mau cho ${SEED_EMAIL}`);
  } finally {
    await dataSource.destroy();
  }
}

seedSamplePosts(Number(process.argv[2] ?? 50_000)).catch((err) => {
  console.error(err);
  process.exit(1);
});
