import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { QueryFailedError } from 'typeorm';
import {
  AccountBlockedError,
  ConflictError,
  InsufficientFundsError,
  NotFoundError,
} from '../domain/errors';
import { mapExceptionToResponse } from './all-exceptions.filter';

describe('mapExceptionToResponse', () => {
  it('business rule errors -> 422 with their stable code', () => {
    const { status, body } = mapExceptionToResponse(
      new InsufficientFundsError('1.00', '2.00'),
    );
    expect(status).toBe(422);
    expect(body.error.code).toBe('INSUFFICIENT_FUNDS');
    expect(body.error.details).toEqual({ available: '1.00', required: '2.00' });
  });

  it('maps every domain error kind to the right status', () => {
    expect(mapExceptionToResponse(new NotFoundError('x')).status).toBe(404);
    expect(mapExceptionToResponse(new ConflictError('x')).status).toBe(409);
    expect(mapExceptionToResponse(new AccountBlockedError()).status).toBe(422);
  });

  it('class-validator failures -> 400 VALIDATION_FAILED with the list of messages', () => {
    const { status, body } = mapExceptionToResponse(
      new BadRequestException(['phone must be a string', 'password too short']),
    );
    expect(status).toBe(400);
    expect(body.error.code).toBe('VALIDATION_FAILED');
    expect(body.error.details).toEqual({
      errors: ['phone must be a string', 'password too short'],
    });
  });

  it('framework HTTP exceptions keep their status with a stable code', () => {
    expect(
      mapExceptionToResponse(new UnauthorizedException()).body.error.code,
    ).toBe('UNAUTHENTICATED');
    expect(
      mapExceptionToResponse(new ForbiddenException()).body.error.code,
    ).toBe('FORBIDDEN');
    expect(mapExceptionToResponse(new NotFoundException()).status).toBe(404);
  });

  it('postgres unique violation -> 409 DUPLICATE_ENTRY', () => {
    const err = new QueryFailedError(
      'INSERT ...',
      [],
      Object.assign(new Error('dup'), { code: '23505' }),
    );
    const { status, body } = mapExceptionToResponse(err);
    expect(status).toBe(409);
    expect(body.error.code).toBe('DUPLICATE_ENTRY');
  });

  it('unknown errors -> 500 without leaking internals', () => {
    const { status, body } = mapExceptionToResponse(
      new Error('select * from secrets failed'),
    );
    expect(status).toBe(500);
    expect(body.error.message).toBe('Internal server error');
    expect(JSON.stringify(body)).not.toContain('secrets');
  });
});
