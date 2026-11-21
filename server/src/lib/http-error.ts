/** Thrown by services and turned into a response by the error handler, so services never touch `res`. */
export class HttpError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, message: string, code = 'error') {
    super(message);
    this.name = 'HttpError';
    this.status = status;
    this.code = code;
  }

  static badRequest(message = 'Bad request'): HttpError {
    return new HttpError(400, message, 'bad_request');
  }

  static unauthorized(message = 'Unauthorized'): HttpError {
    return new HttpError(401, message, 'unauthorized');
  }

  static forbidden(message = 'Forbidden'): HttpError {
    return new HttpError(403, message, 'forbidden');
  }

  static notFound(message = 'Not found'): HttpError {
    return new HttpError(404, message, 'not_found');
  }

  static conflict(message = 'Conflict'): HttpError {
    return new HttpError(409, message, 'conflict');
  }

  static tooManyRequests(message = 'Too many requests'): HttpError {
    return new HttpError(429, message, 'rate_limited');
  }
}
