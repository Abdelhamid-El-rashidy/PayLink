const bcrypt = require('bcrypt');
const { Client } = require('pg');
const B = 'http://localhost:3000';
const C = 'http://localhost:4000';
const post = async (p, b, t, base = B) => {
  const r = await fetch(base + p, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(t ? { Authorization: 'Bearer ' + t } : {}) }, body: JSON.stringify(b ?? {}) });
  const text = await r.text();
  let j; try { j = JSON.parse(text); } catch { j = text; }
  return { s: r.status, j };
};
const get = async (p, t) => { const r = await fetch(B + p, { headers: { Authorization: 'Bearer ' + t } }); return { s: r.status, j: await r.json() }; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const db = new Client({ host: process.env.DB_HOST || 'localhost', user: process.env.DB_USER || 'paylink_user', password: process.env.DB_PASSWORD, database: process.env.DB_NAME || 'paylink_db' });
  await db.connect();
  const phone = '+2010' + Date.now().toString().slice(-8);
  await db.query(`INSERT INTO credential (phone, password_hash, role, account_id) VALUES ($1,$2,'ADMIN',NULL)`, [phone, await bcrypt.hash('Password1', 12)]).catch(async (e) => console.log('admin insert', e.message));
  const admin = (await post('/auth/login', { phone, password: 'Password1' })).j.accessToken;
  console.log('admin token', !!admin);
  const cust = await post('/auth/register', { fullName: 'Demo Customer', phone: '+2011' + Date.now().toString().slice(-8), password: 'Password1' });
  const token = cust.j.accessToken;
  console.log('top-up', (await post('/wallet/top-up/card', { amount: '1000.00', idempotencyKey: 'topup-' + Date.now(), cardToken: '4242424242424242' }, token)).s);
  const services = {};
  for (const [name, type] of [['ElectroCo', 'ELECTRICITY'], ['AquaCo', 'WATER']]) {
    const b = await post('/admin/billers', { name, protocol: 'REST_JSON' }, admin);
    const s = await post(`/admin/billers/${b.j.id}/services`, { serviceType: type, name, minAmount: '5.00', maxAmount: '10000.00', fields: [{ key: 'subscriber', label: 'Subscriber' }] }, admin);
    services[name] = s.j.id;
    console.log('biller', name, b.s, s.s, JSON.stringify(s.j).slice(0, 80));
  }
  const bal = async () => (await get('/wallet', token)).j;
  console.log('--- 1. balance before', JSON.stringify(await bal()));
  const pay = async (service, sub, key) => post('/payments', { serviceId: services[service], subscriberRef: sub, idempotencyKey: key }, token);
  const p1 = await pay('ElectroCo', '123456', 'k1');
  console.log('--- 2. pay ElectroCo bill', p1.s, JSON.stringify(p1.j));
  console.log('balance after', JSON.stringify(await bal()));
  const p1b = await pay('ElectroCo', '123456', 'k1');
  console.log('--- 3. repeat same idempotency key, same payment returned:', p1b.s, p1b.j.paymentId === p1.j.paymentId);
  await post('/control/aquaco/mode', { mode: 'refuse', code: 'AQ-301' }, null, C);
  const p2 = await pay('AquaCo', '778899', 'k2');
  console.log('--- 4. AquaCo refuses, payment refunded', p2.s, JSON.stringify(p2.j));
  console.log('--- 5. balance after refund', JSON.stringify(await bal()));
  await sleep(4000);
  const n = await get('/notifications/me', token);
  console.log('--- 6. notifications', n.s, JSON.stringify(n.j.items?.map((i) => [i.channel, i.state, i.subject])));
  const hist = await get('/wallet/history', token);
  console.log('history', hist.s, JSON.stringify(hist.j).slice(0, 300));
  await db.end();
})().catch((e) => console.log('ERR', e));
