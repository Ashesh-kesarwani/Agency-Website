import { env } from '../config/env.js';
import { ApiError } from '../utils/helpers.js';

export function notFound(req, _res, next) {
  if (req.path.startsWith('/api/')) {
    return next(new ApiError(404, `API route not found: ${req.method} ${req.originalUrl}`, 'NOT_FOUND'));
  }
  return next(new ApiError(404, 'Page not found', 'NOT_FOUND'));
}

// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, _next) {
  let status = err.status || err.statusCode || 500;
  let message = err.message || 'Something went wrong. Please try again.';
  let code = err.code;
  let details = err.details;

  if (err.name === 'ValidationError' && err.errors) {
    status = 422;
    code = 'VALIDATION_ERROR';
    details = Object.values(err.errors).map(e => ({ field: e.path, message: e.message }));
    message = details[0]?.message || 'Please check the submitted fields.';
  } else if (err.name === 'CastError') {
    status = 404;
    code = 'NOT_FOUND';
    message = 'Resource not found';
  } else if (err.code === 11000) {
    status = 409;
    code = 'DUPLICATE';
    const field = Object.keys(err.keyPattern || err.keyValue || {})[0] || 'value';
    message = `A record with that ${field} already exists.`;
    details = [{ field, message }];
  } else if (err.type === 'entity.too.large') {
    status = 413;
    code = 'PAYLOAD_TOO_LARGE';
    message = 'Request payload is too large.';
  } else if (err.code === 'CLOUDINARY_NOT_CONFIGURED') {
    status = 503;
    message = 'Image uploads are not configured yet. Add Cloudinary credentials to the server environment or paste an image URL instead.';
  } else if (err.http_code && err.message && status === 500) {
    // Cloudinary errors
    status = err.http_code >= 400 && err.http_code < 600 ? err.http_code : 502;
    code = 'UPLOAD_FAILED';
    message = 'Image upload failed. Please try again.';
  }

  if (status >= 500) {
    console.error(`[error] ${req.method} ${req.originalUrl}:`, err);
    if (env.isProd) {
      message = 'Something went wrong. Please try again later.';
      details = undefined;
    }
  }

  const payload = { success: false, message };
  if (code) payload.code = code;
  if (details) payload.errors = details;
  res.status(status).json(payload);
}
