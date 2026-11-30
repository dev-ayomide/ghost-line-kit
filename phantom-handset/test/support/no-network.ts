/** Import for side effects. Any call to the global fetch in a hook test fails the test. */
export const globalFetchCalls: string[] = [];
globalThis.fetch = (async () => {
  globalFetchCalls.push('called');
  throw new Error('The global fetch must not be used in tests. Inject a fake fetch.');
}) as typeof fetch;
