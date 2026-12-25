import type { PostgresConnectionOptions } from 'typeorm/driver/postgres/PostgresConnectionOptions.js';
import { User } from '../users/user.entity';
import { Category } from '../categories/category.entity';
import { Post } from '../posts/post.entity';
import { Order } from '../orders/order.entity';
import { OrderStatusHistory } from '../orders/order-status-history.entity';
import { Review } from '../reviews/review.entity';
import { RefreshToken } from '../auth/refresh-token.entity';

export const DATABASE_ENTITIES = [
  User,
  Category,
  Post,
  Order,
  OrderStatusHistory,
  Review,
  RefreshToken,
];

type EnvReader = (key: string) => string | undefined;

export function createDatabaseOptions(
  readEnv: EnvReader,
): PostgresConnectionOptions {
  return {
    type: 'postgres',
    host: readEnv('DB_HOST') ?? 'localhost',
    port: Number(readEnv('DB_PORT') ?? 5432),
    username: readEnv('DB_USERNAME'),
    password: readEnv('DB_PASSWORD'),
    database: readEnv('DB_NAME'),
    entities: DATABASE_ENTITIES,
    migrations: ['dist/migrations/*.js'],
    synchronize: false,
    logging: readEnv('DB_LOGGING') === 'true' ? ['query'] : false,
  };
}
