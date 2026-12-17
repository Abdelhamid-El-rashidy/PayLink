import * as bcrypt from 'bcrypt';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { UnitOfWork } from '../../src/common/infrastructure/unit-of-work';
import { Role } from '../../src/modules/auth/domain/role.enum';
import { CredentialEntity } from '../../src/modules/auth/infrastructure/credential.entity';

export async function createAdminToken(
  app: INestApplication,
  uow: UnitOfWork,
  phone: string,
): Promise<string> {
  const passwordHash = await bcrypt.hash('Password1', 12);
  await uow.run((tx) => {
    const repo = tx.getRepository(CredentialEntity);
    return repo.save(
      repo.create({
        phone,
        passwordHash,
        role: Role.ADMIN,
        accountId: null,
      }),
    );
  });
  const login = await request(app.getHttpServer())
    .post('/auth/login')
    .send({ phone, password: 'Password1' })
    .expect(200);
  expect(login.body.user.role).toBe(Role.ADMIN);
  return login.body.accessToken as string;
}
