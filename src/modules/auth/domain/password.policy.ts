export class PasswordPolicy {
  // NFR-8 baseline: minimum 8 chars, at least one letter and one number.
  static readonly MIN_LENGTH = 8;
  private static readonly PATTERN = /^(?=.*[A-Za-z])(?=.*\d).{8,}$/;

  static validate(password: string): string | null {
    if (typeof password !== 'string' || password.length < this.MIN_LENGTH) {
      return `Password must be at least ${this.MIN_LENGTH} characters long`;
    }
    if (!this.PATTERN.test(password)) {
      return 'Password must contain at least one letter and one number';
    }
    return null;
  }
}
