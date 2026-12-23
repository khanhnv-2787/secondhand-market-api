import { createDatabaseOptions } from './database-options';

describe('createDatabaseOptions', () => {
  const optionsWith = (env: Record<string, string | undefined>) =>
    createDatabaseOptions((key) => env[key]);

  it('DB_LOGGING=true: log câu truy vấn', () => {
    expect(optionsWith({ DB_LOGGING: 'true' }).logging).toEqual(['query']);
  });

  it.each([{}, { DB_LOGGING: 'false' }, { DB_LOGGING: '1' }])(
    'không bật đúng chữ true (%j): không log',
    (env) => {
      expect(optionsWith(env).logging).toBe(false);
    },
  );
});
