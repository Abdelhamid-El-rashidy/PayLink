const { readBody, sendJson } = require('./http');
const { resetState } = require('./state');

const BILLERS = ['electroco', 'aquaco', 'topupnet'];

function createControlHandler(context) {
  const { state, options, topUpNet, applyAvailability } = context;

  return async function handle(request, response) {
    const path = request.url.split('?')[0];
    const body = request.method === 'POST' ? await readBody(request) : '';
    const json = body ? JSON.parse(body) : {};

    if (request.method === 'GET' && path === '/control/health') {
      sendJson(response, 200, { status: 'ok' });
      return;
    }

    if (request.method === 'POST' && path === '/control/reset') {
      resetState(state, options);
      await applyAvailability();
      sendJson(response, 200, { status: 'reset' });
      return;
    }

    if (request.method === 'POST' && path === '/control/topupnet/callback') {
      const found = await topUpNet.fireCallback(
        json.reference,
        json.status,
        json.times || 1,
      );
      sendJson(response, found ? 200 : 404, { fired: found });
      return;
    }

    const parts = path.split('/').filter(Boolean);
    const biller = parts[1];
    if (!BILLERS.includes(biller)) {
      sendJson(response, 404, { error: 'UNKNOWN_BILLER' });
      return;
    }
    const target = state[biller];

    if (request.method === 'POST' && parts[2] === 'mode') {
      target.mode = json.mode;
      target.delayMs = json.delayMs || 0;
      target.code = json.code || null;
      target.message = json.message || null;
      await applyAvailability();
      sendJson(response, 200, { biller, mode: target.mode });
      return;
    }

    if (request.method === 'POST' && parts[2] === 'bills') {
      target.bills.set(json.subscriber, json.amount);
      sendJson(response, 200, { status: 'stored' });
      return;
    }

    if (request.method === 'POST' && parts[2] === 'settlement') {
      target.extraSettlement.push({
        reference: json.reference,
        amount: json.amount,
        paidAt: json.paidAt || new Date().toISOString(),
      });
      sendJson(response, 200, { status: 'stored' });
      return;
    }

    if (request.method === 'GET' && parts[2] === 'received') {
      const received = [...target.payments.entries()].map(
        ([reference, payment]) => ({
          reference,
          ...payment,
        }),
      );
      sendJson(response, 200, received);
      return;
    }

    sendJson(response, 404, { error: 'NOT_FOUND' });
  };
}

module.exports = { createControlHandler };
