import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC_KEY = 'isPublic';
/** Opts a route out of the global JWT guard (T1). Only register, login, health and signed callbacks use it. */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
