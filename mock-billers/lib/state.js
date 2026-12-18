function createBillerState() {
  return {
    mode: 'normal',
    delayMs: 0,
    code: null,
    message: null,
    payments: new Map(),
    extraSettlement: [],
    bills: new Map(),
  };
}

function createState(options) {
  return {
    electroco: createBillerState(),
    aquaco: createBillerState(),
    topupnet: createBillerState(),
    callbackDelayMs: options.callbackDelayMs,
    callbackSecret: options.callbackSecret,
    signingSecret: options.signingSecret,
    aquacoLatency: options.aquacoLatency,
    pendingTimers: new Set(),
  };
}

function resetBillerState(target) {
  target.mode = 'normal';
  target.delayMs = 0;
  target.code = null;
  target.message = null;
  target.payments.clear();
  target.extraSettlement.length = 0;
  target.bills.clear();
}

function resetState(state, options) {
  for (const timer of state.pendingTimers) clearTimeout(timer);
  state.pendingTimers.clear();
  resetBillerState(state.electroco);
  resetBillerState(state.aquaco);
  resetBillerState(state.topupnet);
  state.callbackDelayMs = options.callbackDelayMs;
  state.aquacoLatency = options.aquacoLatency;
}

function billAmountFor(billerState, subscriber) {
  return billerState.bills.get(subscriber) || '350.00';
}

function isUnknownSubscriber(subscriber) {
  return !subscriber || subscriber.startsWith('000');
}

function settlementEntries(billerState) {
  const entries = [];
  for (const [reference, payment] of billerState.payments) {
    if (payment.status === 'PAID') {
      entries.push({
        reference,
        amount: payment.amount,
        paidAt: payment.paidAt,
      });
    }
  }
  return entries.concat(billerState.extraSettlement);
}

module.exports = {
  createState,
  resetState,
  billAmountFor,
  isUnknownSubscriber,
  settlementEntries,
};
