import { RetryStrategy } from '@prisma/client';

export function calculateRetryDelay(
  strategy: RetryStrategy,
  attempt: number,
  baseDelayMs: number,
  maxDelayMs: number,
  multiplier: number,
): number {
  let delay: number;

  switch (strategy) {
    case RetryStrategy.FIXED:
      delay = baseDelayMs;
      break;
    case RetryStrategy.LINEAR:
      delay = baseDelayMs * attempt;
      break;
    case RetryStrategy.EXPONENTIAL:
      delay = baseDelayMs * Math.pow(multiplier, attempt - 1);
      break;
    default:
      delay = baseDelayMs;
  }

  return Math.min(delay, maxDelayMs);
}
