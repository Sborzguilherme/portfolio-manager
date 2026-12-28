import { NextFunction, Request, Response } from 'express';
import { MulterError } from 'multer';
import { APIError } from '../APIError';
import { HTTP_ERRORS } from '../constants';

export function errorHandler(err: Error, _req: Request, res: Response, _next: NextFunction) {
  let { status, message } = HTTP_ERRORS.INTERNAL_SERVER_ERROR;

  if (err instanceof APIError) {
    status = err.status;
    message = err.message;

    console.log(`[${err.method} error]`, err.stack);
  } else if (err instanceof MulterError) {
    // Upload problems such as a file over the size limit are the client's to fix
    status = HTTP_ERRORS.VALIDATION_ERROR.status;
    message =
      err.code === 'LIMIT_FILE_SIZE' ? 'File is too large' : `Upload failed: ${err.message}`;

    console.log('[upload error]', err);
  } else {
    console.log('[unhandled error]', err);
  }

  return res.status(status).send({ success: false, message });
}
