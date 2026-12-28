export const SHORT_THROTTLER = 'short';

export const DEFAULT_RATE_LIMIT = {
  name: SHORT_THROTTLER,
  ttl: 10_000,
  limit: 10,
};

export const AUTH_RATE_LIMIT = {
  [SHORT_THROTTLER]: { ttl: 10_000, limit: 3 },
};

export const SKIP_RATE_LIMIT = { [SHORT_THROTTLER]: true };
