const crypto = require('node:crypto');
const { readBody, sendJson, sleep, parseQuery } = require('../lib/http');
const {
  billAmountFor,
  isUnknownSubscriber,
  settlementEntries,
} = require('../lib/state');

function toPiasters(amount) {
  const [pounds, fraction = ''] = String(amount).split('.');
  return Number(pounds) * 100 + Number((fraction + '00').slice(0, 2));
}

function fromPiasters(piasters) {
  const pounds = Math.floor(piasters / 100);
  const fraction = String(piasters % 100).padStart(2, '0');
  return `${pounds}.${fraction}`;
}

function signatureFor(secret, timestamp, method, path, body) {
  return crypto
    .createHmac('sha256', secret)
    .update(`${timestamp}.${method}.${path}.${body}`)
    .digest('hex');
}

function createElectroCoHandler(state) {
  const biller = state.electroco;

  function recordPayment(reference, amount) {
    const existing = biller.payments.get(reference);
    if (existing) return existing;
    const payment = {
      status: 'PAID',
      amount,
      paidAt: new Date().toISOString(),
    };
    biller.payments.set(reference, payment);
    return payment;
  }

  function verifySignature(request, rawBody) {
    const timestamp = request.headers['x-timestamp'];
    const presented = request.headers['x-signature'];
    if (!timestamp || !presented) return false;
    if (Math.abs(Date.now() / 1000 - Number(timestamp)) > 300) return false;
    const expected = signatureFor(
      state.signingSecret,
      timestamp,
      request.method,
      request.url,
      rawBody,
    );
    return expected === presented;
  }

  return async function handle(request, response) {
    const rawBody = request.method === 'GET' ? '' : await readBody(request);
    const path = request.url.split('?')[0];
    const isV2 = path.startsWith('/v2/');
    if (isV2 && !verifySignature(request, rawBody)) {
      sendJson(response, 401, { error: 'BAD_SIGNATURE' });
      return;
    }
    if (biller.mode === 'error') {
      sendJson(response, 500, { error: 'INTERNAL_ERROR' });
      return;
    }
    const query = parseQuery(request.url);

    if (request.method === 'GET' && path.endsWith('/bills')) {
      const meter = query.get(isV2 ? 'meter_no' : 'meterNumber');
      if (isUnknownSubscriber(meter)) {
        sendJson(response, 404, { error: 'METER_NOT_FOUND' });
        return;
      }
      const amount = billAmountFor(biller, meter);
      sendJson(
        response,
        200,
        isV2
          ? { meter_no: meter, amount_due_piasters: toPiasters(amount) }
          : {
              meterNumber: meter,
              amountDue: amount,
              customerName: 'Test Customer',
            },
      );
      return;
    }

    if (request.method === 'POST' && path.endsWith('/payments')) {
      const body = JSON.parse(rawBody);
      const reference = isV2 ? body.payment_ref : body.reference;
      const amount = isV2 ? fromPiasters(body.amount_piasters) : body.amount;
      if (biller.mode === 'refuse') {
        const code = biller.code || 'METER_SUSPENDED';
        const message = biller.message || 'The meter is suspended';
        sendJson(
          response,
          422,
          isV2
            ? { state: 'REFUSED', error_code: code, error_message: message }
            : { status: 'REFUSED', errorCode: code, errorMessage: message },
        );
        return;
      }
      const payment = recordPayment(reference, amount);
      if (biller.mode === 'delay') await sleep(biller.delayMs);
      sendJson(
        response,
        200,
        isV2
          ? { state: 'PAID', ec_ref: `EC-${reference}` }
          : { status: 'PAID', electroRef: `EC-${reference}` },
      );
      return payment;
    }

    if (request.method === 'GET' && path.includes('/payments/')) {
      const reference = decodeURIComponent(path.split('/payments/')[1]);
      const payment = biller.payments.get(reference);
      if (!payment) {
        sendJson(response, 404, { error: 'PAYMENT_NOT_FOUND' });
        return;
      }
      sendJson(
        response,
        200,
        isV2 ? { state: payment.status } : { status: payment.status },
      );
      return;
    }

    if (request.method === 'GET' && path.endsWith('/settlement')) {
      const entries = settlementEntries(biller);
      sendJson(
        response,
        200,
        entries.map((entry) =>
          isV2
            ? {
                payment_ref: entry.reference,
                amount_piasters: toPiasters(entry.amount),
                paid_at: entry.paidAt,
              }
            : entry,
        ),
      );
      return;
    }

    sendJson(response, 404, { error: 'NOT_FOUND' });
  };
}

module.exports = { createElectroCoHandler };
