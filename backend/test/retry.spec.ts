import { RetryStrategy } from '@prisma/client';
import { calculateRetryDelay } from '../src/common/utils/retry.util';

describe('Retry Logic', () => {
  const baseDelay = 1000;
  const maxDelay = 60000;
  const multiplier = 2;

  describe('FIXED strategy', () => {
    it('should return constant delay regardless of attempt', () => {
      expect(
        calculateRetryDelay(RetryStrategy.FIXED, 1, baseDelay, maxDelay, multiplier),
      ).toBe(1000);
      expect(
        calculateRetryDelay(RetryStrategy.FIXED, 3, baseDelay, maxDelay, multiplier),
      ).toBe(1000);
    });
  });

  describe('LINEAR strategy', () => {
    it('should increase delay linearly with attempt', () => {
      expect(
        calculateRetryDelay(RetryStrategy.LINEAR, 1, baseDelay, maxDelay, multiplier),
      ).toBe(1000);
      expect(
        calculateRetryDelay(RetryStrategy.LINEAR, 2, baseDelay, maxDelay, multiplier),
      ).toBe(2000);
      expect(
        calculateRetryDelay(RetryStrategy.LINEAR, 3, baseDelay, maxDelay, multiplier),
      ).toBe(3000);
    });
  });

  describe('EXPONENTIAL strategy', () => {
    it('should increase delay exponentially', () => {
      expect(
        calculateRetryDelay(
          RetryStrategy.EXPONENTIAL,
          1,
          baseDelay,
          maxDelay,
          multiplier,
        ),
      ).toBe(1000);
      expect(
        calculateRetryDelay(
          RetryStrategy.EXPONENTIAL,
          2,
          baseDelay,
          maxDelay,
          multiplier,
        ),
      ).toBe(2000);
      expect(
        calculateRetryDelay(
          RetryStrategy.EXPONENTIAL,
          3,
          baseDelay,
          maxDelay,
          multiplier,
        ),
      ).toBe(4000);
    });

    it('should cap delay at maxDelayMs', () => {
      expect(
        calculateRetryDelay(
          RetryStrategy.EXPONENTIAL,
          10,
          baseDelay,
          maxDelay,
          multiplier,
        ),
      ).toBe(maxDelay);
    });
  });
});
