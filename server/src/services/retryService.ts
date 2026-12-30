const MAX_ATTEMPTS = 3;

export function isConnectionError(error: unknown): boolean {
  if (!(error instanceof Error)) {
    return false;
  }

  return (
    ["AbortError", "ConnectionError", "RequestTimeoutError"].includes(
      error.name,
    ) ||
    (error instanceof TypeError && error.message === "fetch failed")
  );
}

function isRetryableError(error: unknown): boolean {
  if (typeof error !== "object" || error === null) {
    return false;
  }

  if ("status" in error) {
    const status = error.status;

    if (status === 429 || status === 500 || status === 503 || status === 504) {
      return true;
    }
  }

  return isConnectionError(error);
}

export async function withRetry<T>(operation: () => Promise<T>): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await operation();
    } catch (error) {
      if (!isRetryableError(error) || attempt >= MAX_ATTEMPTS) {
        throw error;
      }

      const delay = attempt * 1000;
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }
}
