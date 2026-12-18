import { Module } from '@nestjs/common';
import {
  BillerAdapterRegistry,
  BILLER_ADAPTERS,
} from './application/biller-adapter.registry';
import { BillerGateway } from './application/biller-gateway.service';
import { BillerIntegrationSettings } from './application/biller-integration.settings';
import { BillerRequestRecorder } from './application/biller-request.recorder';
import { AquaCoAdapter } from './infrastructure/adapters/aquaco/aquaco.adapter';
import { ElectroCoAdapter } from './infrastructure/adapters/electroco/electroco.adapter';
import { TopUpNetAdapter } from './infrastructure/adapters/topupnet/topupnet.adapter';
import { BillerHttpClient } from './infrastructure/http/biller-http.client';

@Module({
  providers: [
    BillerIntegrationSettings,
    BillerHttpClient,
    ElectroCoAdapter,
    AquaCoAdapter,
    TopUpNetAdapter,
    {
      provide: BILLER_ADAPTERS,
      useFactory: (
        electroCo: ElectroCoAdapter,
        aquaCo: AquaCoAdapter,
        topUpNet: TopUpNetAdapter,
      ) => [electroCo, aquaCo, topUpNet],
      inject: [ElectroCoAdapter, AquaCoAdapter, TopUpNetAdapter],
    },
    BillerAdapterRegistry,
    BillerRequestRecorder,
    BillerGateway,
  ],
  exports: [BillerGateway, BillerIntegrationSettings],
})
export class BillerIntegrationModule {}
