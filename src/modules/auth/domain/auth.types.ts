export interface JwtPayload {
  sub: string;
  role: import('./role.enum').Role;
  accountId?: string;
}

export interface AuthenticatedUser {
  credentialId: string;
  role: import('./role.enum').Role;
  accountId?: string;
  phone: string;
}
