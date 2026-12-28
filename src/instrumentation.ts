/**
 * Validates required runtime secrets when the Node.js server starts (skipped
 * during static build phase) so misconfigured deployments fail closed at boot,
 * then starts sending queued emails, which never keeps the server from starting.
 * Both are imported here and not above: this file is also built for the edge
 * runtime, which has no node:crypto.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs' && process.env.NEXT_PHASE !== 'phase-production-build') {
    const { assertAppSecret } = await import('@/lib/secret');
    assertAppSecret();
    try {
      const { startEmailDispatcher } = await import('@/lib/server/email-dispatcher');
      startEmailDispatcher();
    } catch (error) {
      console.error('email: dispatcher did not start', (error as Error)?.name);
    }
  }
}
