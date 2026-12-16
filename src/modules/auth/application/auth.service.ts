import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import {
  BadRequestError,
  ConflictError,
  UnauthenticatedError,
} from '../../../common/domain/errors';
import { UnitOfWork } from '../../../common/infrastructure/unit-of-work';
import { AccountsService } from '../../accounts-wallet/application/accounts.service';
import { AuthenticatedUser, JwtPayload } from '../domain/auth.types';
import { PasswordPolicy } from '../domain/password.policy';
import { Role } from '../domain/role.enum';
import { CredentialsRepository } from './credentials.repository';
import { PasswordHasher } from './password-hasher.service';

export interface RegisterCustomerInput {
  fullName: string;
  phone: string;
  password: string;
  email?: string | null;
}

export interface LoginInput {
  phone: string;
  password: string;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly uow: UnitOfWork,
    private readonly credentials: CredentialsRepository,
    private readonly accountsService: AccountsService,
    private readonly hasher: PasswordHasher,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
  ) {}

  async registerCustomer(input: RegisterCustomerInput) {
    const passwordError = PasswordPolicy.validate(input.password);
    if (passwordError) {
      throw new BadRequestError(passwordError, 'WEAK_PASSWORD');
    }

    return this.uow.run(async (tx) => {
      const existingCredential = await this.credentials.findByPhone(
        input.phone,
        tx,
      );
      if (existingCredential) {
        throw new ConflictError(
          'Phone number is already registered',
          'PHONE_ALREADY_REGISTERED',
        );
      }

      const { account, wallet } =
        await this.accountsService.createCustomerAccount(
          {
            fullName: input.fullName,
            phone: input.phone,
            email: input.email ?? null,
          },
          tx,
        );

      const passwordHash = await this.hasher.hash(input.password);
      const credential = await this.credentials.create(
        {
          phone: input.phone,
          passwordHash,
          role: Role.CUSTOMER,
          accountId: account.id,
        },
        tx,
      );

      const accessToken = await this.signToken({
        credentialId: credential.id,
        role: Role.CUSTOMER,
        accountId: account.id,
        phone: credential.phone,
      });

      return {
        accessToken,
        user: {
          id: credential.id,
          role: Role.CUSTOMER,
          accountId: account.id,
          phone: account.phone,
          fullName: account.fullName,
          verificationLevel: account.verificationLevel,
        },
        wallet: {
          id: wallet.id,
          currency: wallet.currency,
          availableBalance: '0.00',
          heldBalance: '0.00',
        },
      };
    });
  }

  async login(input: LoginInput) {
    // Generic message on purpose (US-2): do not reveal which part was wrong.
    const invalid = () =>
      new UnauthenticatedError(
        'Invalid phone number or password',
        'INVALID_CREDENTIALS',
      );

    const credential = await this.credentials.findByPhone(input.phone);
    if (!credential) throw invalid();

    const ok = await this.hasher.verify(
      input.password,
      credential.passwordHash,
    );
    if (!ok) throw invalid();

    const accessToken = await this.signToken({
      credentialId: credential.id,
      role: credential.role,
      accountId: credential.accountId ?? undefined,
      phone: credential.phone,
    });

    return {
      accessToken,
      user: {
        id: credential.id,
        role: credential.role,
        accountId: credential.accountId,
        phone: credential.phone,
      },
    };
  }

  async authenticatePayload(
    payload: JwtPayload,
  ): Promise<AuthenticatedUser | null> {
    const credential = await this.credentials.findById(payload.sub);
    if (!credential) return null;
    return {
      credentialId: credential.id,
      role: credential.role,
      accountId: credential.accountId ?? undefined,
      phone: credential.phone,
    };
  }

  private async signToken(user: AuthenticatedUser): Promise<string> {
    const payload: JwtPayload = {
      sub: user.credentialId,
      role: user.role,
      accountId: user.accountId,
    };
    return this.jwt.signAsync(payload, {
      secret: this.config.getOrThrow<string>('JWT_SECRET'),
      expiresIn: this.config.getOrThrow<number>('JWT_EXPIRES_IN_SECONDS'),
    });
  }
}
