import { HTTP_ERRORS } from './constants';

export class APIError extends Error {
  status: number;
  method: string;

  constructor({
    status = HTTP_ERRORS.INTERNAL_SERVER_ERROR.status,
    message = HTTP_ERRORS.INTERNAL_SERVER_ERROR.message,
    method,
  }: {
    status?: number;
    message?: string;
    method: string;
  }) {
    super(message);
    this.status = status;
    this.method = method;
  }
}

/**
 * Pass APIErrors (e.g. 404s thrown on purpose) through unchanged; log anything else
 * and turn it into a generic 500 so internal details don't leak to the client.
 */
export function toAPIError(error: unknown, method: string): APIError {
  if (error instanceof APIError) {
    return error;
  }

  console.log(`[${method} unexpected error]`, error);
  return new APIError({ method });
}
