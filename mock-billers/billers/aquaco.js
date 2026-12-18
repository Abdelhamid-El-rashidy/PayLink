const { readBody, sendXml, sleep } = require('../lib/http');
const {
  billAmountFor,
  isUnknownSubscriber,
  settlementEntries,
} = require('../lib/state');

function tag(body, name) {
  const match = new RegExp(`<${name}>([^<]*)</${name}>`).exec(body);
  return match ? match[1] : null;
}

function envelope(inner) {
  return (
    '<?xml version="1.0" encoding="UTF-8"?>' +
    '<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/">' +
    `<soap:Body>${inner}</soap:Body></soap:Envelope>`
  );
}

function fault(code, message) {
  return envelope(
    `<soap:Fault><FaultCode>${code}</FaultCode><FaultString>${message}</FaultString></soap:Fault>`,
  );
}

function randomLatency(latency) {
  if (!latency || latency.max <= 0) return 0;
  return latency.min + Math.random() * (latency.max - latency.min);
}

function createAquaCoHandler(state) {
  const biller = state.aquaco;

  return async function handle(request, response) {
    const body = await readBody(request);
    const action = request.headers.soapaction;
    await sleep(randomLatency(state.aquacoLatency));
    if (biller.mode === 'error') {
      sendXml(response, 500, fault('AQ-500', 'Internal error'));
      return;
    }
    if (biller.mode === 'delay') await sleep(biller.delayMs);

    if (action === 'GetBill') {
      const account = tag(body, 'AccountNo');
      if (isUnknownSubscriber(account)) {
        sendXml(response, 500, fault('AQ-101', 'Account not found'));
        return;
      }
      sendXml(
        response,
        200,
        envelope(
          `<GetBillResponse><BillAmount>${billAmountFor(biller, account)}</BillAmount><CustomerName>Water Customer</CustomerName></GetBillResponse>`,
        ),
      );
      return;
    }

    if (action === 'SubmitPayment') {
      const paymentId = tag(body, 'PaymentId');
      const account = tag(body, 'AccountNo');
      const amount = tag(body, 'Amount');
      if (biller.mode === 'refuse') {
        sendXml(
          response,
          500,
          fault(biller.code || 'AQ-301', biller.message || 'Account suspended'),
        );
        return;
      }
      if (Number(amount) > Number(billAmountFor(biller, account))) {
        sendXml(response, 500, fault('AQ-204', 'Amount exceeds bill'));
        return;
      }
      if (!biller.payments.has(paymentId)) {
        biller.payments.set(paymentId, {
          status: 'PAID',
          amount,
          paidAt: new Date().toISOString(),
        });
      }
      sendXml(
        response,
        200,
        envelope(
          `<SubmitPaymentResponse><Status>PAID</Status><AquaRef>AQ-${paymentId}</AquaRef></SubmitPaymentResponse>`,
        ),
      );
      return;
    }

    if (action === 'GetPaymentStatus') {
      const payment = biller.payments.get(tag(body, 'PaymentId'));
      const status = payment ? payment.status : 'NOT_FOUND';
      sendXml(
        response,
        200,
        envelope(
          `<GetPaymentStatusResponse><Status>${status}</Status></GetPaymentStatusResponse>`,
        ),
      );
      return;
    }

    if (action === 'GetSettlement') {
      const payments = settlementEntries(biller)
        .map(
          (entry) =>
            `<Payment><PaymentId>${entry.reference}</PaymentId><Amount>${entry.amount}</Amount><PaidAt>${entry.paidAt}</PaidAt></Payment>`,
        )
        .join('');
      sendXml(
        response,
        200,
        envelope(`<GetSettlementResponse>${payments}</GetSettlementResponse>`),
      );
      return;
    }

    sendXml(response, 500, fault('AQ-500', 'Unknown operation'));
  };
}

module.exports = { createAquaCoHandler };
