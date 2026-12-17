import { sendError } from '../utils/apiResponse.js';

export function notFoundHandler(req, res) {
  return sendError(res, 404, 'NOT_FOUND', `Route not found: ${req.method} ${req.originalUrl}`);
}

export function errorHandler(err, req, res, _next) {
  if (err.name === 'ValidationError') {
    return sendError(res, 400, 'VALIDATION_ERROR', err.message);
  }
  if (err.name === 'CastError') {
    return sendError(res, 400, 'INVALID_ID', 'Invalid resource identifier format');
  }
  if (err.code === 11000) {
    return sendError(res, 409, 'DUPLICATE_KEY', 'Resource already exists');
  }

  const statusCode = err.statusCode || 500;
  const code = err.code || 'INTERNAL_SERVER_ERROR';
  const message = statusCode >= 500 && process.env.NODE_ENV === 'production'
    ? 'An unexpected server error occurred'
    : err.message || 'An unexpected server error occurred';

  if (statusCode >= 500) {
    console.error('[Error]', err);
  }

  return sendError(res, statusCode, code, message, err.details);
}
