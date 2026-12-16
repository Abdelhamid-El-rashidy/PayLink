import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { PlatformModule } from './common/platform.module';
import { validateEnv } from './config/env.validation';
import { DatabaseModule } from './database/database.module';
import { HealthModule } from './health/health.module';
import { AccountsWalletModule } from './modules/accounts-wallet';
import { AuthModule } from './modules/auth';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validate: validateEnv }),
    DatabaseModule,
    PlatformModule,
    HealthModule,
    AccountsWalletModule,
    AuthModule,
  ],
})
export class AppModule {}
