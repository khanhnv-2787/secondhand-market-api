export const SHORT_THROTTLER = 'short';

export const DEFAULT_RATE_LIMIT = {
  name: SHORT_THROTTLER,
  ttl: 10_000,
  limit: 100,
};

export const AUTH_RATE_LIMIT = {
  [SHORT_THROTTLER]: { ttl: 10_000, limit: 100 },
};

export const SKIP_RATE_LIMIT = { [SHORT_THROTTLER]: true };
