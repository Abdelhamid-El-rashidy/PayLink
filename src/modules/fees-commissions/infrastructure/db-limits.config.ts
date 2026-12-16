import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Money } from '../../../common/domain/money';
import { LimitsConfig } from '../../../config/limits.config';
import { VerificationLevel } from '../../accounts-wallet/domain/enums';
import { SystemLimitEntity } from './system-limit.entity';

@Injectable()
export class DbLimitsConfig extends LimitsConfig {
  constructor(
    @InjectRepository(SystemLimitEntity)
    private readonly repo: Repository<SystemLimitEntity>,
  ) {
    super();
  }

  private async getKey(key: string, fallback: string): Promise<string> {
    const row = await this.repo.findOne({ where: { key } });
    return row?.value ?? fallback;
  }

  async dailyLimit(level: VerificationLevel): Promise<Money> {
    const key =
      level === VerificationLevel.VERIFIED
        ? 'DAILY_LIMIT_VERIFIED'
        : 'DAILY_LIMIT_BASIC';
    const fallback = key === 'DAILY_LIMIT_VERIFIED' ? '30000' : '5000';
    return Money.of(await this.getKey(key, fallback));
  }

  async minSinglePayment(): Promise<Money> {
    return Money.of(await this.getKey('MIN_SINGLE_PAYMENT', '5'));
  }

  async maxSinglePayment(): Promise<Money> {
    return Money.of(await this.getKey('MAX_SINGLE_PAYMENT', '10000'));
  }
}
