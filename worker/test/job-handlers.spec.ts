import { getHandler, registerHandler } from '../src/job-handlers';

describe('Worker Job Handlers', () => {
  it('should execute default handler', async () => {
    const handler = getHandler('unknown-job');
    const result = await handler({ durationMs: 10 });
    expect(result.success).toBe(true);
  });

  it('should execute test.success handler', async () => {
    const handler = getHandler('test.success');
    const result = await handler({ message: 'hello' });
    expect(result.message).toBe('hello');
  });

  it('should throw on test.fail handler', async () => {
    const handler = getHandler('test.fail');
    await expect(handler({})).rejects.toThrow('Simulated job failure');
  });

  it('should support custom handler registration', async () => {
    registerHandler('custom.job', async (payload) => ({
      custom: true,
      data: payload.key,
    }));

    const handler = getHandler('custom.job');
    const result = await handler({ key: 'value' });
    expect(result.custom).toBe(true);
    expect(result.data).toBe('value');
  });
});
