export type JobHandler = (
  payload: Record<string, unknown>,
) => Promise<Record<string, unknown>>;

const handlers: Map<string, JobHandler> = new Map();

handlers.set('default', async (payload) => {
  console.log('[Handler] Executing default job with payload:', payload);
  await simulateWork(payload.durationMs as number | undefined);
  return { success: true, processedAt: new Date().toISOString() };
});

handlers.set('email.send', async (payload) => {
  console.log(`[Handler] Sending email to ${payload.to}`);
  await simulateWork(500);
  return { sent: true, to: payload.to };
});

handlers.set('report.generate', async (payload) => {
  console.log(`[Handler] Generating report: ${payload.reportType}`);
  await simulateWork(2000);
  return { reportId: `rpt-${Date.now()}`, type: payload.reportType };
});

handlers.set('test.fail', async () => {
  throw new Error('Simulated job failure for testing');
});

handlers.set('test.success', async (payload) => {
  await simulateWork(100);
  return { message: payload.message ?? 'ok' };
});

export function getHandler(jobName: string): JobHandler {
  return handlers.get(jobName) ?? handlers.get('default')!;
}

export function registerHandler(name: string, handler: JobHandler) {
  handlers.set(name, handler);
}

async function simulateWork(ms = 1000): Promise<void> {
  const duration = Math.min(ms ?? 1000, 10000);
  await new Promise((resolve) => setTimeout(resolve, duration));
}
