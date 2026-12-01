import { describe, expect, it } from 'vitest';
import {
  BadRequestError,
  ConflictError,
  DatabaseError,
  InternalServerError,
  NotFoundError,
  RateLimitedError,
  ServiceError,
  UnauthorizedError,
} from '@rexezuge/errors';

// The tracker's wire contract is the kit taxonomy's `{ Exception: { Type, Message } }` envelope.
describe('error envelope (kit taxonomy)', () => {
  it.each([
    [new BadRequestError('bad'), 400, 'BadRequest'],
    [new UnauthorizedError('no'), 401, 'Unauthorized'],
    [new NotFoundError('gone'), 404, 'NotFound'],
    [new ConflictError('dup'), 409, 'Conflict'],
    [new RateLimitedError('slow'), 429, 'RateLimited'],
  ])('maps %s to %i %s with its own message', (error, status, type) => {
    expect(error.toErrorResponse()).toEqual({ status, body: { Exception: { Type: type, Message: error.message } } });
  });

  it('never exposes the message of a 5xx', () => {
    const response = new InternalServerError('secret table name').toErrorResponse();
    expect(response.status).toBe(500);
    expect(response.body.Exception?.Message).not.toContain('secret');
  });

  it('keeps the retryable flag on DatabaseError and hides its message', () => {
    const retryable = new DatabaseError('locked', true);
    expect(retryable.retryable).toBe(true);
    expect(retryable.type).toBe('DatabaseError');
    expect(retryable.toErrorResponse().body.Exception?.Message).not.toContain('locked');
    expect(new DatabaseError().retryable).toBe(false);
  });

  it('normalizes an untyped throw to a 500', () => {
    const normalized = ServiceError.from(new TypeError('boom'));
    expect(normalized.status).toBe(500);
    expect(normalized.type).toBe('InternalError');
    expect(normalized.toErrorResponse().body.Exception?.Message).not.toContain('boom');
  });
});
