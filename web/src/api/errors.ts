export interface FieldIssue {
  path: string;
  message: string;
}

/**
 * Every failure the API layer reports, in one shape the UI can rely on.
 * Mirrors the server's envelope: `{ error: { code, message, details? } }`.
 *
 * status 0 means the request never got an HTTP answer (server down, offline,
 * CORS rejection) — distinct from any status the server can actually send.
 */
export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details: FieldIssue[];

  constructor(status: number, code: string, message: string, details: FieldIssue[] = []) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }

  /** Builds an ApiError from whatever the server sent, trusting nothing. */
  static fromResponse(status: number, body: unknown): ApiError {
    const envelope = (body as { error?: Partial<Record<'code' | 'message', unknown>> } | null)
      ?.error;
    const code = typeof envelope?.code === 'string' ? envelope.code : 'http_error';
    const message =
      typeof envelope?.message === 'string' ? envelope.message : `Request failed (${status})`;

    const rawDetails: unknown = (body as { error?: { details?: unknown } } | null)?.error?.details;
    const details = Array.isArray(rawDetails)
      ? rawDetails.filter(
          (d): d is FieldIssue =>
            typeof (d as FieldIssue).path === 'string' &&
            typeof (d as FieldIssue).message === 'string',
        )
      : [];

    return new ApiError(status, code, message, details);
  }

  static network(): ApiError {
    return new ApiError(0, 'network_error', 'Cannot reach the server. Is the API running?');
  }

  static sessionExpired(): ApiError {
    return new ApiError(401, 'session_expired', 'Your session has expired. Please sign in again.');
  }
}
