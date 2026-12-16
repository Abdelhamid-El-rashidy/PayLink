import { PasswordPolicy } from './password.policy';

describe('PasswordPolicy', () => {
  it('accepts a password with letters and numbers', () => {
    expect(PasswordPolicy.validate('Password1')).toBeNull();
  });

  it('rejects short passwords', () => {
    expect(PasswordPolicy.validate('Pw1')).toContain('at least 8');
  });

  it('rejects passwords without a number', () => {
    expect(PasswordPolicy.validate('passwordonly')).toContain('number');
  });

  it('rejects passwords without a letter', () => {
    expect(PasswordPolicy.validate('12345678')).toContain('letter');
  });
});
