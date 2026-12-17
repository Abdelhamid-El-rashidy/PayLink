import { Global, Module } from '@nestjs/common';
import { APP_FILTER, APP_INTERCEPTOR } from '@nestjs/core';
import { AllExceptionsFilter } from './api/all-exceptions.filter';
import { RequestLoggingInterceptor } from './api/request-logging.interceptor';
import { Clock, SystemClock } from './domain/clock';
import { UnitOfWork } from './infrastructure/unit-of-work';

/** Cross-cutting services every module may inject: Clock and UnitOfWork. */
@Global()
@Module({
  providers: [
    { provide: Clock, useClass: SystemClock },
    UnitOfWork,
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
    { provide: APP_INTERCEPTOR, useClass: RequestLoggingInterceptor },
  ],
  exports: [Clock, UnitOfWork],
})
export class PlatformModule {}
