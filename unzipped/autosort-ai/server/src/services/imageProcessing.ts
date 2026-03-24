import * as fs from 'fs';
import * as fsPromises from 'fs/promises';
import * as path from 'path';
import sharp from 'sharp';

const STORAGE_ROOT = path.resolve(process.cwd(), 'storage');

const THUMB_MAX_DIMENSION = 384;
const THUMB_QUALITY = 60;

export interface PersistedUploadPaths {
  storagePath: string;
  thumbPath: string;
}

function normalizeExtension(filename: string): string {
  const ext = path.extname(filename).toLowerCase();
  return /^[.][a-z0-9]{1,10}$/.test(ext) ? ext : '.jpg';
}

function toOsPathParts(relativePath: string): string[] {
  return relativePath.split('/').filter(Boolean);
}

export function resolveOriginalPath(storagePath: string): string {
  return path.join(STORAGE_ROOT, ...toOsPathParts(storagePath));
}

export function resolveThumbPath(thumbPath: string): string {
  return path.join(STORAGE_ROOT, ...toOsPathParts(thumbPath));
}

export function buildThumbUrl(thumbPath: string | null | undefined): string {
  if (!thumbPath) return '';

  const parts = toOsPathParts(thumbPath);
  if (parts.length >= 5 && parts[1] === 'batches' && parts[3] === 'thumbs') {
    return `/thumbs/${parts[0]}/${parts[2]}/${parts[4]}`;
  }

  return `/thumbs/${thumbPath}`;
}

export async function persistUploadedImage(input: {
  garageId: string;
  jobId: string;
  photoId: string;
  originalFilename: string;
  buffer: Buffer;
}): Promise<PersistedUploadPaths> {
  const extension = normalizeExtension(input.originalFilename);
  const storagePath = path.posix.join(
    input.garageId,
    'batches',
    input.jobId,
    'originals',
    `${input.photoId}${extension}`
  );
  const thumbPath = path.posix.join(
    input.garageId,
    'batches',
    input.jobId,
    'thumbs',
    `${input.photoId}.webp`
  );

  const absoluteOriginalPath = resolveOriginalPath(storagePath);
  const absoluteThumbPath = resolveThumbPath(thumbPath);

  fs.mkdirSync(path.dirname(absoluteOriginalPath), { recursive: true });
  fs.mkdirSync(path.dirname(absoluteThumbPath), { recursive: true });

  await fsPromises.writeFile(absoluteOriginalPath, input.buffer);

  await sharp(input.buffer)
    .rotate()
    .resize({
      width: THUMB_MAX_DIMENSION,
      height: THUMB_MAX_DIMENSION,
      fit: 'inside',
      withoutEnlargement: true,
    })
    .webp({ quality: THUMB_QUALITY })
    .toFile(absoluteThumbPath);

  return { storagePath, thumbPath };
}

export async function readThumbnailAsBase64(thumbPath: string): Promise<string> {
  const buffer = await fsPromises.readFile(resolveThumbPath(thumbPath));
  return buffer.toString('base64');
}
