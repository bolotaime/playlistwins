import type { ProviderId } from "../env";

export class ProviderApiError extends Error {
  constructor(
    public readonly provider: ProviderId,
    public readonly status: number,
    message: string,
    public readonly code?: string
  ) {
    super(message);
    this.name = "ProviderApiError";
  }
}

export async function fetchWithRetry(
  provider: ProviderId,
  url: string,
  init: RequestInit = {},
  maxRetries = 3
): Promise<Response> {
  let attempt = 0;

  while (true) {
    const response = await fetch(url, init);

    if (response.status === 429 && attempt < maxRetries) {
      const retryAfterHeader = response.headers.get("retry-after");
      const retryAfterSec = retryAfterHeader ? Number(retryAfterHeader) : NaN;
      const delayMs = Number.isFinite(retryAfterSec)
        ? Math.min(retryAfterSec * 1000, 10_000)
        : Math.min(1000 * Math.pow(2, attempt), 8000);

      await new Promise((resolve) => setTimeout(resolve, delayMs));
      attempt += 1;
      continue;
    }

    if (response.status >= 500 && attempt < maxRetries) {
      const delayMs = 500 * Math.pow(2, attempt);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
      attempt += 1;
      continue;
    }

    if (!response.ok) {
      let detail = response.statusText;
      let code: string | undefined;
      try {
        const body = (await response.json()) as {
          error?: { message?: string; status?: number; errors?: Array<{ reason?: string }> } | string;
          error_description?: string;
        };
        if (typeof body.error === "string") {
          detail = body.error_description || body.error;
        } else if (body.error?.message) {
          detail = body.error.message;
          code = body.error.errors?.[0]?.reason;
        }
      } catch {
        // ignore JSON parse failure
      }

      throw new ProviderApiError(
        provider,
        response.status,
        `[${provider}] ${detail} (HTTP ${response.status})`,
        code
      );
    }

    return response;
  }
}
