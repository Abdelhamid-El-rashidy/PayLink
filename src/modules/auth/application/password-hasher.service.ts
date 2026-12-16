import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcrypt';

@Injectable()
export class PasswordHasher {
  constructor(private readonly config: ConfigService) {}

  async hash(password: string): Promise<string> {
    const cost = this.config.getOrThrow<number>('BCRYPT_COST');
    return bcrypt.hash(password, cost);
  }

  async verify(password: string, hash: string): Promise<boolean> {
    return bcrypt.compare(password, hash);
  }
}
