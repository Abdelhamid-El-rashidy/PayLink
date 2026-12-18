import { startMockBillers } from '../../mock-billers';

export interface MockBillers {
  env: Record<string, string>;
  ports: {
    control: number;
    electroco: number;
    aquaco: number;
    topupnet: number;
  };
  control(path: string, body?: unknown): Promise<void>;
  received(
    biller: string,
  ): Promise<Array<{ reference: string; status: string }>>;
  stop(): Promise<void>;
}

export interface MockBillerOptions {
  callbackDelayMs?: number;
  callbackSecret?: string;
  signingSecret?: string;
  aquacoLatency?: { min: number; max: number };
}

export async function startMocks(
  options: MockBillerOptions = {},
): Promise<MockBillers> {
  const callbackSecret = options.callbackSecret ?? 'test-callback-secret';
  const running = await startMockBillers({
    ports: { control: 0, electroco: 0, aquaco: 0, topupnet: 0 },
    callbackDelayMs: options.callbackDelayMs ?? -1,
    callbackSecret,
    signingSecret: options.signingSecret ?? 'test-signing-secret',
    aquacoLatency: options.aquacoLatency ?? { min: 0, max: 0 },
  });
  const ports = running.getPorts() as MockBillers['ports'];
  const controlUrl = `http://127.0.0.1:${ports.control}`;

  return {
    ports,
    env: {
      ELECTROCO_BASE_URL: `http://127.0.0.1:${ports.electroco}`,
      AQUACO_BASE_URL: `http://127.0.0.1:${ports.aquaco}`,
      TOPUPNET_BASE_URL: `http://127.0.0.1:${ports.topupnet}`,
      TOPUPNET_CALLBACK_SECRET: callbackSecret,
    },
    async control(path: string, body: unknown = {}): Promise<void> {
      const response = await fetch(`${controlUrl}${path}`, {
        method: 'POST',
        body: JSON.stringify(body),
      });
      await response.text();
    },
    async received(biller: string) {
      const response = await fetch(`${controlUrl}/control/${biller}/received`);
      return (await response.json()) as Array<{
        reference: string;
        status: string;
      }>;
    },
    stop: () => running.stop(),
  };
}
