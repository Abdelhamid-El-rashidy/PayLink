import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { QueryFailedError } from 'typeorm';
import { DomainError, ErrorKind } from '../domain/errors';

export interface ErrorBody {
  error: { code: string; message: string; details?: unknown };
}

const KIND_TO_STATUS: Record<ErrorKind, number> = {
  BAD_REQUEST: HttpStatus.BAD_REQUEST,
  UNAUTHENTICATED: HttpStatus.UNAUTHORIZED,
  FORBIDDEN: HttpStatus.FORBIDDEN,
  NOT_FOUND: HttpStatus.NOT_FOUND,
  CONFLICT: HttpStatus.CONFLICT,
  BUSINESS_RULE: HttpStatus.UNPROCESSABLE_ENTITY,
};

const STATUS_TO_CODE: Record<number, string> = {
  400: 'BAD_REQUEST',
  401: 'UNAUTHENTICATED',
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
  409: 'CONFLICT',
  422: 'BUSINESS_RULE_VIOLATION',
  429: 'TOO_MANY_REQUESTS',
};

/** Pure mapping, unit-tested without HTTP. Every error leaves the API in the same JSON shape. */
export function mapExceptionToResponse(exception: unknown): {
  status: number;
  body: ErrorBody;
} {
  if (exception instanceof DomainError) {
    return {
      status: KIND_TO_STATUS[exception.kind],
      body: {
        error: {
          code: exception.code,
          message: exception.message,
          details: exception.details,
        },
      },
    };
  }

  if (exception instanceof HttpException) {
    const status = exception.getStatus();
    const res = exception.getResponse();
    const message =
      typeof res === 'string'
        ? res
        : (res as { message?: string | string[] }).message;
    if (Array.isArray(message)) {
      // class-validator failures from the global ValidationPipe
      return {
        status,
        body: {
          error: {
            code: 'VALIDATION_FAILED',
            message: 'Request validation failed',
            details: { errors: message },
          },
        },
      };
    }
    return {
      status,
      body: {
        error: {
          code: STATUS_TO_CODE[status] ?? `HTTP_${status}`,
          message: message ?? exception.message,
        },
      },
    };
  }

  // Safety net for races on unique constraints (e.g. two registrations with one phone number).
  if (
    exception instanceof QueryFailedError &&
    (exception.driverError as { code?: string })?.code === '23505'
  ) {
    return {
      status: HttpStatus.CONFLICT,
      body: {
        error: { code: 'DUPLICATE_ENTRY', message: 'Resource already exists' },
      },
    };
  }

  return {
    status: HttpStatus.INTERNAL_SERVER_ERROR,
    body: {
      error: { code: 'INTERNAL_ERROR', message: 'Internal server error' },
    },
  };
}

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger('Exceptions');

  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const req = http.getRequest<Request>();
    const res = http.getResponse<Response>();
    const { status, body } = mapExceptionToResponse(exception);

    if (status >= 500) {
      // Internal details are logged, never returned to the client.
      this.logger.error(
        `${req.method} ${req.path} -> ${status}`,
        exception instanceof Error ? exception.stack : String(exception),
      );
    }
    res.status(status).json(body);
  }
}
