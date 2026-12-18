import { Injectable } from '@nestjs/common';
import {
  BillerTimeoutError,
  BillerUnavailableError,
} from '../../domain/biller-errors';
import { BillerIntegrationSettings } from '../../application/biller-integration.settings';

export interface BillerHttpRequest {
  method: 'GET' | 'POST' | 'PUT';
  url: string;
  headers?: Record<string, string>;
  body?: string;
}

export interface BillerHttpResponse {
  status: number;
  body: string;
}

@Injectable()
export class BillerHttpClient {
  constructor(private readonly settings: BillerIntegrationSettings) {}

  async send(request: BillerHttpRequest): Promise<BillerHttpResponse> {
    try {
      const response = await fetch(request.url, {
        method: request.method,
        headers: request.headers,
        body: request.body,
        signal: AbortSignal.timeout(this.settings.timeoutMs),
      });
      return { status: response.status, body: await response.text() };
    } catch (error) {
      if (isTimeout(error)) {
        throw new BillerTimeoutError(
          `No answer from ${request.url} within ${this.settings.timeoutMs} ms`,
        );
      }
      throw new BillerUnavailableError(
        `Could not reach ${request.url}: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }
}

function isTimeout(error: unknown): boolean {
  const name = (error as { name?: unknown } | null)?.name;
  return name === 'TimeoutError' || name === 'AbortError';
}
