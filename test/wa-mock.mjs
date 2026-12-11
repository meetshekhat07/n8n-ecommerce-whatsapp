// Fake WhatsApp Cloud API for local tests. Records every message the workflow sends.
//   POST /<version>/<phone-number-id>/messages  -> {"messages":[{"id":"wamid.MOCK..."}]}
//   GET  /_log                                   -> everything sent so far
//   DELETE /_log                                 -> clear the log
// A "to" number starting with 000 gets a Meta-style error, to test failures.
import http from 'node:http';

const sent = [];
let n = 0;

const json = (res, code, body) => {
  res.writeHead(code, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(body));
};

http
  .createServer((req, res) => {
    let raw = '';
    req.on('data', (c) => (raw += c));
    req.on('end', () => {
      if (req.url === '/_log' && req.method === 'GET') return json(res, 200, sent);
      if (req.url === '/_log' && req.method === 'DELETE') {
        sent.length = 0;
        return json(res, 200, { ok: true });
      }
      const m = req.url.match(/^\/v[\d.]+\/([^/]+)\/messages$/);
      if (!m || req.method !== 'POST') return json(res, 404, { error: { message: 'Unknown path', code: 100 } });
      if (!/^Bearer \S+/.test(req.headers.authorization || '')) {
        return json(res, 401, { error: { message: 'Invalid OAuth access token', code: 190 } });
      }
      let body;
      try {
        body = JSON.parse(raw);
      } catch {
        return json(res, 400, { error: { message: 'Bad JSON', code: 100 } });
      }
      if (String(body.to).startsWith('000')) {
        return json(res, 400, { error: { message: 'Recipient phone number not valid', code: 131030 } });
      }
      const id = `wamid.MOCK${++n}`;
      sent.push({ id, phoneNumberId: m[1], at: new Date().toISOString(), body });
      json(res, 200, { messaging_product: 'whatsapp', contacts: [{ input: body.to, wa_id: body.to }], messages: [{ id }] });
    });
  })
  .listen(8090, () => console.log('WhatsApp mock on :8090'));
