const http = require('node:http');
const { createState } = require('./lib/state');
const { createControlHandler } = require('./lib/control');
const { createElectroCoHandler } = require('./billers/electroco');
const { createAquaCoHandler } = require('./billers/aquaco');
const { createTopUpNetBehaviour } = require('./billers/topupnet');

function listen(server, port) {
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '0.0.0.0', () => {
      server.removeListener('error', reject);
      resolve(server.address().port);
    });
  });
}

function closeServer(server) {
  return new Promise((resolve) => {
    server.closeAllConnections();
    server.close(() => resolve());
  });
}

function guarded(handler) {
  return (request, response) => {
    Promise.resolve(handler(request, response)).catch((error) => {
      if (!response.headersSent) {
        response.writeHead(500, { 'Content-Type': 'application/json' });
      }
      response.end(JSON.stringify({ error: error.message }));
    });
  };
}

async function startMockBillers(input = {}) {
  const options = {
    ports: {
      control: 4000,
      electroco: 4001,
      aquaco: 4002,
      topupnet: 4003,
      ...input.ports,
    },
    callbackDelayMs:
      input.callbackDelayMs === undefined ? 3000 : input.callbackDelayMs,
    callbackSecret: input.callbackSecret || 'local-topupnet-secret',
    signingSecret: input.signingSecret || 'local-signing-secret',
    aquacoLatency: input.aquacoLatency || { min: 2000, max: 4000 },
  };
  const state = createState(options);
  const topUpNet = createTopUpNetBehaviour(state);

  const billerHandlers = {
    electroco: createElectroCoHandler(state),
    aquaco: createAquaCoHandler(state),
    topupnet: topUpNet.handle,
  };

  const servers = {};
  const ports = {};

  async function applyAvailability() {
    for (const name of Object.keys(billerHandlers)) {
      const shouldBeDown = state[name].mode === 'down';
      const running = servers[name] && servers[name].listening;
      if (shouldBeDown && running) {
        await closeServer(servers[name]);
      }
      if (!shouldBeDown && !(servers[name] && servers[name].listening)) {
        servers[name] = http.createServer(guarded(billerHandlers[name]));
        ports[name] = await listen(
          servers[name],
          ports[name] ?? options.ports[name],
        );
      }
    }
  }

  const control = http.createServer(
    guarded(
      createControlHandler({ state, options, topUpNet, applyAvailability }),
    ),
  );
  ports.control = await listen(control, options.ports.control);
  await applyAvailability();

  async function stop() {
    for (const timer of state.pendingTimers) clearTimeout(timer);
    for (const server of [control, ...Object.values(servers)]) {
      if (server.listening) await closeServer(server);
    }
  }

  return { ports: { ...ports }, state, stop, getPorts: () => ({ ...ports }) };
}

module.exports = { startMockBillers };
