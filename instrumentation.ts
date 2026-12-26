import type { Instrumentation } from 'next';
/** Next.js calls this for every page or request that fails on the server. */
export const onRequestError: Instrumentation.onRequestError = async (e, request, context) => {
  if (process.env.NEXT_RUNTIME === 'edge') return;
  const { report } = await import('@/lib/report'); await report(e, `${request.method} ${context.routePath || request.path}`);
};
