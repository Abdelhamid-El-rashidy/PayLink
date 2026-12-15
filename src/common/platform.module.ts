import { Global, Module } from '@nestjs/common';
import { APP_FILTER, APP_INTERCEPTOR } from '@nestjs/core';
import { EnvLimitsConfig, LimitsConfig } from '../config/limits.config';
import { AllExceptionsFilter } from './api/all-exceptions.filter';
import { RequestLoggingInterceptor } from './api/request-logging.interceptor';
import { Clock, SystemClock } from './domain/clock';
import { UnitOfWork } from './infrastructure/unit-of-work';

/** Cross-cutting services every module may inject: Clock, UnitOfWork, LimitsConfig. */
@Global()
@Module({
  providers: [
    { provide: Clock, useClass: SystemClock },
    { provide: LimitsConfig, useClass: EnvLimitsConfig },
    UnitOfWork,
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
    { provide: APP_INTERCEPTOR, useClass: RequestLoggingInterceptor },
  ],
  exports: [Clock, LimitsConfig, UnitOfWork],
})
export class PlatformModule {}
