import { GridFSBucket, ObjectId } from 'mongodb';
import { getDbClient } from './db';

/**
 * Files people attach (e.g. invoices), kept in MongoDB itself with GridFS: collections
 * attachments.files and attachments.chunks, so a database backup covers them too
 */
const bucket = () => new GridFSBucket(getDbClient(), { bucketName: 'attachments' });

/** What's kept about a stored file next to whatever it's attached to */
export type StoredFile = {
  fileId: string;
  filename: string;
  contentType: string;
  /** In bytes */
  size: number;
  /** ISO timestamp */
  uploadedAt: string;
};

export function saveFile(
  buffer: Buffer,
  { filename, contentType }: { filename: string; contentType: string },
): Promise<StoredFile> {
  return new Promise((resolve, reject) => {
    const upload = bucket().openUploadStream(filename, { metadata: { contentType } });
    upload.once('error', reject);
    upload.once('finish', () =>
      resolve({
        fileId: upload.id.toString(),
        filename,
        contentType,
        size: buffer.length,
        uploadedAt: new Date().toISOString(),
      }),
    );
    upload.end(buffer);
  });
}

/** The file's GridFS entry, or null when it isn't there */
export async function findFile(fileId: string) {
  if (!ObjectId.isValid(fileId)) return null;
  const [file] = await bucket()
    .find({ _id: new ObjectId(fileId) })
    .toArray();
  return file ?? null;
}

export const openFile = (fileId: string) => bucket().openDownloadStream(new ObjectId(fileId));

/** Deleting a file that's already gone is fine */
export async function deleteFile(fileId: string) {
  if (!(await findFile(fileId))) return;
  await bucket().delete(new ObjectId(fileId));
}
