import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHmac, randomInt, timingSafeEqual } from 'crypto';
import { Clock } from '../../../common/domain/clock';
import { Tx } from '../../../common/infrastructure/unit-of-work';
import { OTP_CODE_LENGTH, otpExpiryTimestamp } from '../domain/otp';
import { OtpVerificationEntity } from '../infrastructure/otp-verification.entity';

export interface IssuedOtp {
  otpId: string;
  code: string; // returned only for non-production flows/tests; never log it
  expiresAt: Date;
}

@Injectable()
export class OtpService {
  constructor(
    private readonly clock: Clock,
    private readonly config: ConfigService,
  ) {}

  async issue(accountId: string, tx: Tx): Promise<IssuedOtp> {
    const now = this.clock.now();
    await tx
      .getRepository(OtpVerificationEntity)
      .createQueryBuilder()
      .update(OtpVerificationEntity)
      .set({ consumedAt: now })
      .where('account_id = :accountId', { accountId })
      .andWhere('consumed_at IS NULL')
      .execute();

    const code = this.generateCode();
    const expiresAt = new Date(otpExpiryTimestamp(now));
    const repo = tx.getRepository(OtpVerificationEntity);
    const entity = repo.create({
      accountId,
      codeHash: this.hashCode(code),
      expiresAt,
      consumedAt: null,
      attempts: 0,
    });
    const saved = await repo.save(entity);
    return { otpId: saved.id, code, expiresAt };
  }

  async findActiveForAccount(
    accountId: string,
    tx: Tx,
  ): Promise<OtpVerificationEntity | null> {
    const repo = tx.getRepository(OtpVerificationEntity);
    const now = this.clock.now();
    return repo
      .createQueryBuilder('otp')
      .where('otp.account_id = :accountId', { accountId })
      .andWhere('otp.consumed_at IS NULL')
      .andWhere('otp.expires_at > :now', { now })
      .orderBy('otp.created_at', 'DESC')
      .getOne();
  }

  async markConsumed(id: string, tx: Tx): Promise<void> {
    await tx
      .getRepository(OtpVerificationEntity)
      .update({ id }, { consumedAt: this.clock.now() });
  }

  async incrementAttempts(id: string, tx: Tx): Promise<void> {
    await tx
      .getRepository(OtpVerificationEntity)
      .increment({ id }, 'attempts', 1);
  }

  verifyCode(code: string, entity: OtpVerificationEntity): boolean {
    const expected = Buffer.from(entity.codeHash, 'hex');
    const actual = Buffer.from(this.hashCode(code), 'hex');
    return (
      expected.length === actual.length &&
      expected.length > 0 &&
      timingSafeEqual(expected, actual)
    );
  }

  hashCode(code: string): string {
    const secret = this.config.getOrThrow<string>('JWT_SECRET');
    return createHmac('sha256', `paylink-otp-v1:${secret}`)
      .update(code)
      .digest('hex');
  }

  private generateCode(): string {
    const max = 10 ** OTP_CODE_LENGTH;
    return String(randomInt(0, max)).padStart(OTP_CODE_LENGTH, '0');
  }
}
