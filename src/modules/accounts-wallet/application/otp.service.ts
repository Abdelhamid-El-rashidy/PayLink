import { Injectable } from '@nestjs/common';
import { createHash, randomInt } from 'crypto';
import { Tx } from '../../../common/infrastructure/unit-of-work';
import { Clock } from '../../../common/domain/clock';
import { OtpVerificationEntity } from '../infrastructure/otp-verification.entity';

export interface IssuedOtp {
  otpId: string;
  code: string; // returned only for non-production flows/tests; never log it
  expiresAt: Date;
}

@Injectable()
export class OtpService {
  static readonly TTL_MS = 5 * 60 * 1000;
  static readonly MAX_ATTEMPTS = 5;
  static readonly CODE_LENGTH = 6;

  constructor(private readonly clock: Clock) {}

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
    const expiresAt = new Date(now.getTime() + OtpService.TTL_MS);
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

  async incrementAttempts(id: string, attempts: number, tx: Tx): Promise<void> {
    await tx
      .getRepository(OtpVerificationEntity)
      .update({ id }, { attempts: attempts + 1 });
  }

  verifyCode(code: string, entity: OtpVerificationEntity): boolean {
    return entity.codeHash === this.hashCode(code);
  }

  isExpired(entity: OtpVerificationEntity): boolean {
    return entity.expiresAt.getTime() <= this.clock.now().getTime();
  }

  isExhausted(entity: OtpVerificationEntity): boolean {
    return entity.attempts >= OtpService.MAX_ATTEMPTS;
  }

  hashCode(code: string): string {
    return createHash('sha256').update(code).digest('hex');
  }

  private generateCode(): string {
    const max = 10 ** OtpService.CODE_LENGTH;
    return String(randomInt(0, max)).padStart(OtpService.CODE_LENGTH, '0');
  }
}
