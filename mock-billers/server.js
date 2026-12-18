const { startMockBillers } = require('./index');

function numberFromEnv(name, fallback) {
  const raw = process.env[name];
  return raw === undefined || raw === '' ? fallback : Number(raw);
}

startMockBillers({
  ports: {
    control: numberFromEnv('MOCK_CONTROL_PORT', 4000),
    electroco: numberFromEnv('MOCK_ELECTROCO_PORT', 4001),
    aquaco: numberFromEnv('MOCK_AQUACO_PORT', 4002),
    topupnet: numberFromEnv('MOCK_TOPUPNET_PORT', 4003),
  },
  callbackDelayMs: numberFromEnv('TOPUPNET_CALLBACK_DELAY_MS', 3000),
  callbackSecret:
    process.env.TOPUPNET_CALLBACK_SECRET || 'local-topupnet-secret',
  signingSecret: process.env.ELECTROCO_SIGNING_SECRET || 'local-signing-secret',
  aquacoLatency: {
    min: numberFromEnv('AQUACO_LATENCY_MIN_MS', 2000),
    max: numberFromEnv('AQUACO_LATENCY_MAX_MS', 4000),
  },
}).then((mocks) => {
  process.stdout.write(
    `Mock billers listening on ${JSON.stringify(mocks.getPorts())}\n`,
  );
});
