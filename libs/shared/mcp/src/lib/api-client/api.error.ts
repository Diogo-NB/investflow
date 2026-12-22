import { z } from 'zod';

const errorBody = z.object({
  code: z.string(),
  message: z.string(),
  details: z.record(z.string(), z.unknown()).nullish(),
});

export class ApiError extends Error {
  private constructor(
    readonly status: number,
    // Stable application error code; null for transport or framework errors.
    readonly code: string | null,
    // The API's pt-BR explanation, safe to show; null when the body has none.
    readonly userMessage: string | null,
    readonly details: Readonly<Record<string, unknown>>,
  ) {
    super(
      `API request failed with status ${status}${code ? ` (${code})` : ''}`,
    );
    this.name = 'ApiError';
  }

  static async from(response: Response): Promise<ApiError> {
    const body = errorBody.safeParse(await response.json().catch(() => null));
    return body.success
      ? new ApiError(
          response.status,
          body.data.code,
          body.data.message,
          body.data.details ?? {},
        )
      : new ApiError(response.status, null, null, {});
  }
}
