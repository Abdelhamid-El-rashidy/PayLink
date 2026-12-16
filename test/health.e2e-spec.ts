import { Body, Controller, Get, INestApplication, Post } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { IsString } from 'class-validator';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { Public } from '../src/common/api/public.decorator';
import { InsufficientFundsError } from '../src/common/domain/errors';
import { UnitOfWork } from '../src/common/infrastructure/unit-of-work';

class EchoDto {
  @IsString() name: string;
}

// Throwaway controller used only to prove the global pipeline (validation + error filter) end to end.
@Controller('__probe')
class ProbeController {
  @Public()
  @Get('business-rule')
  rule() {
    throw new InsufficientFundsError('1.00', '2.00');
  }

  @Public()
  @Post('echo')
  echo(@Body() dto: EchoDto) {
    return dto;
  }
}

describe('Platform (e2e, real Postgres)', () => {
  let app: INestApplication;
  let uow: UnitOfWork;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
      controllers: [ProbeController],
    }).compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
    uow = app.get(UnitOfWork);
  });

  afterAll(async () => {
    await app?.close();
  });

  it('GET /health reports the database as up', async () => {
    const res = await request(app.getHttpServer()).get('/health').expect(200);
    expect(res.body).toMatchObject({ status: 'ok', database: 'up' });
  });

  it('unknown routes return the standard error shape', async () => {
    const res = await request(app.getHttpServer()).get('/nope').expect(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });

  it('domain business-rule errors are returned as 422 with a stable code', async () => {
    const res = await request(app.getHttpServer())
      .get('/__probe/business-rule')
      .expect(422);
    expect(res.body.error).toMatchObject({
      code: 'INSUFFICIENT_FUNDS',
      details: { available: '1.00', required: '2.00' },
    });
  });

  it('validation pipe rejects unknown properties and bad types with 400 VALIDATION_FAILED', async () => {
    const res = await request(app.getHttpServer())
      .post('/__probe/echo')
      .send({ name: 5, extra: true })
      .expect(400);
    expect(res.body.error.code).toBe('VALIDATION_FAILED');
  });

  it('UnitOfWork commits on success and rolls back on error', async () => {
    await uow.run((tx) =>
      tx.query('CREATE TABLE IF NOT EXISTS uow_probe_real (v int)'),
    );
    await uow.run((tx) => tx.query('DELETE FROM uow_probe_real'));

    await expect(
      uow.run(async (tx) => {
        await tx.query('INSERT INTO uow_probe_real VALUES (1)');
        throw new Error('boom');
      }),
    ).rejects.toThrow('boom');
    expect(
      await uow.run((tx) => tx.query('SELECT * FROM uow_probe_real')),
    ).toHaveLength(0);

    await uow.run((tx) => tx.query('INSERT INTO uow_probe_real VALUES (2)'));
    expect(
      await uow.run((tx) => tx.query('SELECT * FROM uow_probe_real')),
    ).toHaveLength(1);
    await uow.run((tx) => tx.query('DROP TABLE uow_probe_real'));
  });
});
