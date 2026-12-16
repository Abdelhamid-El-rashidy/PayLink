import { Global, Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { TypeOrmModule } from '@nestjs/typeorm';
import { JwtAuthGuard } from '../../common/api/jwt-auth.guard';
import { RolesGuard } from '../../common/api/roles.guard';
import { AccountsWalletModule } from '../accounts-wallet';
import { AuthController } from './api/auth.controller';
import { JwtStrategy } from './api/jwt.strategy';
import { AuthService } from './application/auth.service';
import { CredentialsRepository } from './application/credentials.repository';
import { PasswordHasher } from './application/password-hasher.service';
import { CredentialEntity } from './infrastructure/credential.entity';

@Global()
@Module({
  imports: [
    PassportModule.register({ defaultStrategy: 'jwt' }),
    JwtModule.register({}),
    TypeOrmModule.forFeature([CredentialEntity]),
    AccountsWalletModule,
  ],
  controllers: [AuthController],
  providers: [
    AuthService,
    CredentialsRepository,
    PasswordHasher,
    JwtStrategy,
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
  ],
  exports: [AuthService],
})
export class AuthModule {}
