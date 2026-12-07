const REQUIRED_ENV_KEYS = ['DB_USERNAME', 'DB_PASSWORD', 'DB_NAME'] as const;

export function validateEnv(
  config: Record<string, unknown>,
): Record<string, unknown> {
  const missing = REQUIRED_ENV_KEYS.filter((key) => {
    const value = config[key];
    return typeof value !== 'string' || value.trim() === '';
  });
  if (missing.length > 0) {
    throw new Error(
      `Missing required environment variables: ${missing.join(', ')}`,
    );
  }

  const port = config.DB_PORT;
  if (port !== undefined && port !== '') {
    const value = Number(port);
    if (!Number.isInteger(value) || value < 1 || value > 65535) {
      throw new Error(
        `DB_PORT must be a port number, got ${JSON.stringify(port)}`,
      );
    }
  }

  return config;
}
