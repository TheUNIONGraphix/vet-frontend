export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  const { startMatchEventConsumer } = await import('@/lib/matchEventConsumer');
  void startMatchEventConsumer().catch(() => undefined);
}
