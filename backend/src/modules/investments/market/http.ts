const RETRY_DELAY_MS = 1000;

/**
 * fetch, tried once more after a network error such as a DNS lookup that failed for a moment.
 * `init` is a function so each try gets a fresh timeout signal.
 */
export async function fetchWithRetry(url: string, init: () => RequestInit): Promise<Response> {
  try {
    return await fetch(url, init());
  } catch {
    await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS));
    return fetch(url, init());
  }
}
