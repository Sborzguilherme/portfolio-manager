import fs from 'fs';
import multer from 'multer';
import { APIError } from '../APIError';
import { HTTP_ERRORS } from '../constants';

/**
 * Accept only files with one of these extensions or a mimetype containing one of the hints.
 * Some browsers (e.g. on Windows) send CSV files as application/vnd.ms-excel, so the extension
 * counts too.
 */
function fileTypeFilter(extensions: string[], mimeHints: string[], label: string) {
  return (_req, file, cb) => {
    const name = file.originalname.toLowerCase();
    const matches =
      mimeHints.some((hint) => file.mimetype.includes(hint)) ||
      extensions.some((extension) => name.endsWith(extension));

    if (!matches) {
      return cb(
        new APIError({
          method: 'uploadFile',
          status: HTTP_ERRORS.VALIDATION_ERROR.status,
          message: `Invalid ${label} file: only ${extensions.join(', ')} files are supported`,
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
  fileFilter: fileTypeFilter(['.csv'], ['csv'], 'CSV'),
});

/** PDF statements are small and parsed in one go, so they stay in memory (req.file.buffer). */
export const pdfUploadMiddleware = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: fileTypeFilter(['.pdf'], ['pdf'], 'PDF'),
});

/** File extension to the content type it's stored and served with */
export const ATTACHMENT_TYPES: Record<string, string> = {
  '.pdf': 'application/pdf',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.heic': 'image/heic',
  '.heif': 'image/heif',
};

/** Attachments such as invoices: a PDF or a photo, kept in memory until stored in GridFS */
export const attachmentUploadMiddleware = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 },
  fileFilter: fileTypeFilter(
    Object.keys(ATTACHMENT_TYPES),
    [...new Set(Object.values(ATTACHMENT_TYPES))],
    'attachment',
  ),
});
