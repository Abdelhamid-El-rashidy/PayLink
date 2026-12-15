import 'reflect-metadata';
import { plainToInstance, Transform } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsNotEmpty,
  IsString,
  Matches,
  Max,
  Min,
  MinLength,
  validateSync,
} from 'class-validator';

const MONEY = /^\d+(\.\d{1,2})?$/;
// Read the RAW value (obj[key]): implicit conversion would already have turned the string "false" into true.
const toBool = ({ obj, key }: { obj: Record<string, unknown>; key: string }) =>
  obj[key] === true ||
  obj[key] === 'true' ||
  obj[key] === '1' ||
  obj[key] === undefined;

/** Every environment variable the app reads. Startup fails fast if any is missing or invalid. */
export class EnvironmentVariables {
  @IsIn(['development', 'test', 'production'])
  NODE_ENV: string = 'development';

  @IsInt()
  @Min(1)
  @Max(65535)
  PORT: number = 3000;

  // ---- database
  @IsString() @IsNotEmpty() DB_HOST: string;
  @IsInt() @Min(1) @Max(65535) DB_PORT: number = 5432;
  @IsString() @IsNotEmpty() DB_USER: string;
  @IsString() @IsNotEmpty() DB_PASSWORD: string;
  @IsString() @IsNotEmpty() DB_NAME: string;

  /** Run pending migrations automatically at application start. */
  @Transform(toBool) DB_RUN_MIGRATIONS: boolean = true;

  // ---- security (NFR-8): the secret is never committed; it is injected through the environment
  @IsString() @MinLength(32) JWT_SECRET: string;
  @IsInt() @Min(1) JWT_EXPIRES_IN_SECONDS: number = 3600;
  @IsInt() @Min(12) @Max(16) BCRYPT_COST: number = 12;

  // ---- business limits: defaults from the brief; P2's DB-backed config store overrides these later
  @Matches(MONEY) DAILY_LIMIT_BASIC: string = '5000';
  @Matches(MONEY) DAILY_LIMIT_VERIFIED: string = '30000';
  @Matches(MONEY) MIN_SINGLE_PAYMENT: string = '5';
  @Matches(MONEY) MAX_SINGLE_PAYMENT: string = '10000';
}

export function validateEnv(
  raw: Record<string, unknown>,
): EnvironmentVariables {
  const config = plainToInstance(EnvironmentVariables, raw, {
    enableImplicitConversion: true,
    exposeDefaultValues: true,
  });
  const errors = validateSync(config, { skipMissingProperties: false });
  if (errors.length > 0) {
    const lines = errors.map(
      (e) =>
        `  - ${e.property}: ${Object.values(e.constraints ?? {}).join(', ')}`,
    );
    throw new Error(`Invalid environment configuration:\n${lines.join('\n')}`);
  }
  return config;
}
