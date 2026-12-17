import { UnauthenticatedError } from '../../../common/domain/errors';
import { AuthenticatedUser } from '../../auth';

export interface AdminActor {
  id: string;
  role: string;
}

export function requireAdminActor(
  user: AuthenticatedUser | undefined,
): AdminActor {
  if (!user) throw new UnauthenticatedError();
  return { id: user.credentialId, role: user.role };
}
