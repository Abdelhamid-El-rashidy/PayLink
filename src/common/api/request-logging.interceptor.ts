import {
  CallHandler,
  ExecutionContext,
  Injectable,
  Logger,
  NestInterceptor,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { Observable, tap } from 'rxjs';

/**
 * One line per request: method, path, status, duration.
 * Deliberately never logs query strings, headers or bodies (passwords, tokens, OTPs).
 */
@Injectable()
export class RequestLoggingInterceptor implements NestInterceptor {
  private readonly logger = new Logger('HTTP');

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const http = context.switchToHttp();
    const req = http.getRequest<Request>();
    const res = http.getResponse<Response>();
    const started = Date.now();
    return next.handle().pipe(
      tap({
        next: () =>
          this.logger.log(
            `${req.method} ${req.path} ${res.statusCode} ${Date.now() - started}ms`,
          ),
        error: () =>
          this.logger.warn(
            `${req.method} ${req.path} failed after ${Date.now() - started}ms`,
          ),
      }),
    );
  }
}
