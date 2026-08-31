import { Request, Response, NextFunction } from 'express';
import { ApiError } from '../utils/ApiError';
import { ApiResponse } from '../utils/ApiResponse';

export const errorHandler = (
  err: any,
  req: Request,
  res: Response,
  next: NextFunction
) => {
  let error = err;

  // If the error isn't an instance of our custom ApiError, convert it
  if (!(error instanceof ApiError)) {
    const statusCode = error.statusCode || 500;
    const message = error.message || 'Internal Server Error';
    error = new ApiError(statusCode, message, undefined, false, err.stack);
  }

  const { statusCode, message, errors, isOperational } = error as ApiError;

  // Log unexpected errors (where isOperational is false) in production
  if (!isOperational && process.env.NODE_ENV === 'production') {
    console.error('UNEXPECTED ERROR: 💥', err);
  } else if (process.env.NODE_ENV !== 'production') {
    console.error(`[Error] ${statusCode} - ${message}`);
    if (errors) console.error('Validation Errors:', errors);
  }

  // Format the error response envelope
  // If there are field-level errors, send those. Otherwise just the string message.
  const errorData = errors ? { message, details: errors } : message;
  
  const response = ApiResponse.error(message, errors ? { message, details: errors } : undefined);
  
  // In development, you might want to attach the stack trace to meta
  if (process.env.NODE_ENV !== 'production' && !isOperational) {
    response.meta = { stack: err.stack };
  }

  // Ensure we fall back to just the string message if we didn't use the details object
  if (!response.message) {
    response.message = message;
  }

  res.status(statusCode).json(response);
};
