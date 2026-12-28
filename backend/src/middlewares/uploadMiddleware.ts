import fs from 'fs';
import multer from 'multer';
import { APIError } from '../APIError';
import { HTTP_ERRORS } from '../constants';

/**
 * Accept only files with this extension or a mimetype containing `mimeHint`. Some browsers
 * (e.g. on Windows) send CSV files as application/vnd.ms-excel, so the extension counts too.
 */
function fileTypeFilter(extension: string, mimeHint: string, label: string) {
  return (_req, file, cb) => {
    const matches =
      file.mimetype.includes(mimeHint) || file.originalname.toLowerCase().endsWith(extension);

    if (!matches) {
      return cb(
        new APIError({
          method: 'uploadFile',
          status: HTTP_ERRORS.VALIDATION_ERROR.status,
          message: `Invalid ${label} file: only ${extension} files are supported`,
        }),
      );
    }

    return cb(null, true);
  };
}

const diskStorage = multer.diskStorage({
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

/** CSV uploads are written to ./tmp and streamed from there (the controller deletes them). */
export const uploadMiddleware = multer({
  storage: diskStorage,
  fileFilter: fileTypeFilter('.csv', 'csv', 'CSV'),
});

/** PDF statements are small and parsed in one go, so they stay in memory (req.file.buffer). */
export const pdfUploadMiddleware = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: fileTypeFilter('.pdf', 'pdf', 'PDF'),
});
