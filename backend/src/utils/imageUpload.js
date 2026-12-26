import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import multer from 'multer';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const UPLOADS_DIR = process.env.UPLOADS_DIR
  ? path.resolve(process.env.UPLOADS_DIR)
  : path.resolve(__dirname, '../../uploads');

// Strict raster-only allowlist (excludes SVG/HTML to prevent stored XSS)
const MIME_TO_EXT = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
};

const EXT_TO_MIME = {
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
};

export function isCloudinaryConfigured() {
  return Boolean(
    String(process.env.CLOUDINARY_CLOUD_NAME || '').trim() &&
      String(process.env.CLOUDINARY_API_KEY || '').trim() &&
      String(process.env.CLOUDINARY_API_SECRET || '').trim()
  );
}

export function detectRasterMagicExt(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 12) return null;

  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return '.jpg';
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return '.png';
  }
  // GIF87a / GIF89a
  if (
    buf[0] === 0x47 &&
    buf[1] === 0x49 &&
    buf[2] === 0x46 &&
    buf[3] === 0x38 &&
    (buf[4] === 0x37 || buf[4] === 0x39) &&
    buf[5] === 0x61
  ) {
    return '.gif';
  }
  // WEBP: "RIFF" .... "WEBP"
  if (
    buf[0] === 0x52 &&
    buf[1] === 0x49 &&
    buf[2] === 0x46 &&
    buf[3] === 0x46 &&
    buf[8] === 0x57 &&
    buf[9] === 0x45 &&
    buf[10] === 0x42 &&
    buf[11] === 0x50
  ) {
    return '.webp';
  }
  return null;
}

export function buildCloudinarySignature(params, apiSecret) {
  const sortedQuery = Object.keys(params)
    .filter((k) => params[k] !== undefined && params[k] !== null && params[k] !== '')
    .sort()
    .map((k) => `${k}=${params[k]}`)
    .join('&');
  return crypto
    .createHash('sha1')
    .update(`${sortedQuery}${apiSecret}`)
    .digest('hex');
}

async function uploadBufferToCloudinary({ buffer, verifiedExt, folder, publicId }) {
  const cloudName = String(process.env.CLOUDINARY_CLOUD_NAME || '').trim();
  const apiKey = String(process.env.CLOUDINARY_API_KEY || '').trim();
  const apiSecret = String(process.env.CLOUDINARY_API_SECRET || '').trim();
  const timestamp = Math.floor(Date.now() / 1000);

  const signParams = {
    folder,
    public_id: publicId,
    timestamp,
  };
  const signature = buildCloudinarySignature(signParams, apiSecret);

  const mime = EXT_TO_MIME[verifiedExt] || 'image/png';
  const form = new FormData();
  form.append('file', new Blob([buffer], { type: mime }), `${publicId}${verifiedExt}`);
  form.append('api_key', apiKey);
  form.append('timestamp', String(timestamp));
  form.append('folder', folder);
  form.append('public_id', publicId);
  form.append('signature', signature);

  const endpoint = `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/image/upload`;
  const res = await fetch(endpoint, {
    method: 'POST',
    body: form,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.secure_url) {
    const err = new Error(
      data?.error?.message || `Cloud image upload failed (HTTP ${res.status})`
    );
    err.status = 502;
    throw err;
  }

  return data.secure_url;
}

export function createSafeImageUpload({ prefix = 'img', maxFileSizeBytes = 5 * 1024 * 1024 } = {}) {
  const uploadMiddleware = multer({
    storage: multer.memoryStorage(),
    limits: {
      fileSize: maxFileSizeBytes,
      files: 1,
    },
    fileFilter: (_req, file, cb) => {
      if (!Object.prototype.hasOwnProperty.call(MIME_TO_EXT, file.mimetype)) {
        const err = new Error('Only JPG, PNG, WEBP, or GIF image files are allowed');
        err.status = 400;
        return cb(err);
      }
      return cb(null, true);
    },
  });

  // Attach prefix metadata onto the wrapper so verifyUploadedImageMagic can organize folders/names cleanly
  uploadMiddleware._aurexaPrefix = prefix;
  const origSingle = uploadMiddleware.single.bind(uploadMiddleware);
  uploadMiddleware.single = (fieldName) => {
    const handler = origSingle(fieldName);
    return (req, res, next) => {
      req._aurexaUploadPrefix = prefix;
      return handler(req, res, next);
    };
  };
  return uploadMiddleware;
}

export async function verifyUploadedImageMagic(req, res, next) {
  if (!req.file?.buffer) {
    return next();
  }

  const verifiedExt = detectRasterMagicExt(req.file.buffer);
  if (!verifiedExt) {
    return res.status(400).json({
      error:
        'Uploaded file failed image signature verification. Only genuine JPG, PNG, WEBP, or GIF files are permitted.',
    });
  }

  const prefix = req._aurexaUploadPrefix || 'img';
  const rand = crypto.randomBytes(4).toString('hex');
  const actorTag = req.user?.id ? `${req.user.id}-` : '';
  const baseName = `${prefix}-${actorTag}${Date.now()}-${rand}`;
  const safeFilename = `${baseName}${verifiedExt}`;

  // 1. Primary Zero-Cost Production Storage: Cloudinary Signed Server-Side Upload
  if (isCloudinaryConfigured()) {
    try {
      const folderRoot = String(process.env.CLOUDINARY_FOLDER || 'aurexa').replace(/^\/+|\/+$/g, '');
      const subFolder = prefix === 'avatar' ? 'avatars' : 'products';
      const secureUrl = await uploadBufferToCloudinary({
        buffer: req.file.buffer,
        verifiedExt,
        folder: `${folderRoot}/${subFolder}`,
        publicId: baseName,
      });
      req.file.filename = safeFilename;
      req.uploadedImageUrl = secureUrl;
      return next();
    } catch (err) {
      return next(err);
    }
  }

  // 2. Guard against accidental ephemeral disk writes on Render Free when Cloudinary is required
  if (process.env.REQUIRE_CLOUD_UPLOADS === 'true') {
    return res.status(503).json({
      error:
        'Cloud image storage (Cloudinary) is not configured on this server. Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET.',
    });
  }

  // 3. Local Development / Volume Fallback
  try {
    if (!fs.existsSync(UPLOADS_DIR)) {
      fs.mkdirSync(UPLOADS_DIR, { recursive: true });
    }
    const targetPath = path.join(UPLOADS_DIR, safeFilename);
    fs.writeFileSync(targetPath, req.file.buffer);
    req.file.filename = safeFilename;
    req.file.path = targetPath;
    req.uploadedImageUrl = `/uploads/${safeFilename}`;
    return next();
  } catch {
    return res.status(500).json({ error: 'Unable to persist uploaded image file' });
  }
}
