const { sendJson, sleep } = require('./http');

async function applyMode(billerState, response, refusalBody) {
  if (billerState.mode === 'delay') {
    await sleep(billerState.delayMs);
    return false;
  }
  if (billerState.mode === 'error') {
    sendJson(response, 500, { error: 'INTERNAL_ERROR' });
    return true;
  }
  if (billerState.mode === 'refuse' && refusalBody) {
    refusalBody(response);
    return true;
  }
  return false;
}

module.exports = { applyMode };
