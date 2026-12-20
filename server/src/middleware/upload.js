import multer from 'multer';
import { ApiError } from '../utils/helpers.js';

const ALLOWED = new Map([
  ['image/jpeg', '.jpg'],
  ['image/png', '.png'],
  ['image/webp', '.webp'],
  ['image/gif', '.gif'],
  ['image/avif', '.avif'],
]);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 6 * 1024 * 1024, files: 1, fields: 10 },
  fileFilter(_req, file, cb) {
    if (!ALLOWED.has(file.mimetype)) {
      return cb(new ApiError(400, 'Only JPG, PNG, WebP, GIF or AVIF images are allowed.', 'INVALID_FILE_TYPE'));
    }
    cb(null, true);
  },
});

export const uploadSingleImage = (req, res, next) => {
  upload.single('image')(req, res, err => {
    if (!err) return next();
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return next(new ApiError(413, 'Image is too large. Maximum size is 6 MB.', 'FILE_TOO_LARGE'));
      }
      return next(new ApiError(400, `Upload error: ${err.message}`, 'UPLOAD_ERROR'));
    }
    next(err);
  });
};
