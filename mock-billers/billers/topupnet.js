const crypto = require('node:crypto');
const { readBody, sendJson, parseQuery } = require('../lib/http');
const { settlementEntries } = require('../lib/state');

function sign(secret, body) {
  return crypto.createHmac('sha256', secret).update(body).digest('hex');
}

function createTopUpNetBehaviour(state) {
  const biller = state.topupnet;

  async function sendCallback(callbackUrl, reference, status, reason) {
    const payload = { reference, status };
    if (reason) payload.reason = reason;
    const body = JSON.stringify(payload);
    try {
      await fetch(callbackUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-TopUpNet-Signature': sign(state.callbackSecret, body),
        },
        body,
      });
    } catch (error) {
      process.stderr.write(`TopUpNet callback failed: ${error.message}\n`);
    }
  }

  function scheduleCallback(reference) {
    if (state.callbackDelayMs < 0) return;
    const timer = setTimeout(async () => {
      state.pendingTimers.delete(timer);
      const topup = biller.payments.get(reference);
      if (!topup) return;
      const failed = biller.mode === 'refuse';
      topup.status = failed ? 'FAILED' : 'PAID';
      await sendCallback(
        topup.callbackUrl,
        reference,
        failed ? 'failed' : 'success',
        failed ? biller.message || 'Top-up rejected by operator' : undefined,
      );
    }, state.callbackDelayMs);
    state.pendingTimers.add(timer);
  }

  async function handle(request, response) {
    const rawBody = request.method === 'GET' ? '' : await readBody(request);
    const path = request.url.split('?')[0];
    if (biller.mode === 'error') {
      sendJson(response, 500, { error: 'INTERNAL_ERROR' });
      return;
    }

    if (request.method === 'POST' && path === '/v1/topups') {
      const body = JSON.parse(rawBody);
      if (!/^01[0125]\d{8}$/.test(body.msisdn)) {
        sendJson(response, 422, {
          status: 'REJECTED',
          errorCode: 'INVALID_MSISDN',
          errorMessage: 'The mobile number is not valid',
        });
        return;
      }
      if (!biller.payments.has(body.reference)) {
        biller.payments.set(body.reference, {
          status: 'PENDING',
          amount: body.amount,
          callbackUrl: body.callbackUrl,
          paidAt: new Date().toISOString(),
        });
        scheduleCallback(body.reference);
      }
      sendJson(response, 202, {
        status: 'ACCEPTED',
        topupRef: `TN-${body.reference}`,
      });
      return;
    }

    if (request.method === 'GET' && path.startsWith('/v1/topups/')) {
      const reference = decodeURIComponent(path.split('/v1/topups/')[1]);
      const topup = biller.payments.get(reference);
      if (!topup) {
        sendJson(response, 404, { error: 'TOPUP_NOT_FOUND' });
        return;
      }
      const status =
        topup.status === 'PAID'
          ? 'SUCCESS'
          : topup.status === 'FAILED'
            ? 'FAILED'
            : 'PENDING';
      sendJson(response, 200, { status });
      return;
    }

    if (request.method === 'GET' && path === '/v1/settlement') {
      parseQuery(request.url);
      sendJson(response, 200, settlementEntries(biller));
      return;
    }

    sendJson(response, 404, { error: 'NOT_FOUND' });
  }

  async function fireCallback(reference, status, times) {
    const topup = biller.payments.get(reference);
    if (!topup) return false;
    topup.status = status === 'success' ? 'PAID' : 'FAILED';
    for (let index = 0; index < times; index += 1) {
      await sendCallback(topup.callbackUrl, reference, status);
    }
    return true;
  }

  return { handle, fireCallback };
}

module.exports = { createTopUpNetBehaviour };
