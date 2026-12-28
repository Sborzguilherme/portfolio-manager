import fs from 'fs';
import multer from 'multer';
import { APIError } from '../APIError';
import { HTTP_ERRORS } from '../constants';

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    const dir = './tmp';
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    cb(null, dir);
  },
  filename: (_req, file, cb) => {
    cb(null, `${Date.now()}-${file.originalname}`);
  },
});

const csvFilter = (_req, file, cb) => {
  // Some browsers (e.g. on Windows) send CSV files as application/vnd.ms-excel, so accept the extension too
  const isCsv = file.mimetype.includes('csv') || file.originalname.toLowerCase().endsWith('.csv');

  if (!isCsv) {
    return cb(
      new APIError({
        method: 'uploadCsv',
        status: HTTP_ERRORS.VALIDATION_ERROR.status,
        message: 'Invalid CSV file: only .csv files are supported',
      }),
    );
  }

  return cb(null, true);
};

export const uploadMiddleware = multer({
  storage,
  fileFilter: csvFilter,
});
