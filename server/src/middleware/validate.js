import { validationResult } from 'express-validator';
import { ApiError } from '../utils/helpers.js';

export function validate(req, _res, next) {
  const result = validationResult(req);
  if (result.isEmpty()) return next();
  const errors = result.array({ onlyFirstError: true }).map(err => ({
    field: err.path,
    message: err.msg,
  }));
  const error = new ApiError(422, errors[0]?.message || 'Please check the submitted fields.', 'VALIDATION_ERROR', errors);
  next(error);
}
