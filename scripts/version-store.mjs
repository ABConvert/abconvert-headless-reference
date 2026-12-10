// A local stand-in for the shared Redis REST endpoint that holds the config
// version (lib/config-version.ts): POST a JSON command, GET or SET only.
// Run `npm run version-store` and set ABCONVERT_VERSION_URL=http://127.0.0.1:8079.
import http from 'node:http';

const PORT = Number(process.env.VERSION_STORE_PORT || 8079);
const values = new Map();

http
  .createServer((req, res) => {
    let body = '';
    req.on('data', (chunk) => (body += chunk));
    req.on('end', () => {
      const send = (status, payload) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify(payload)); };
      let command;
      try { command = JSON.parse(body); } catch { return send(400, { error: 'Body must be a JSON command array' }); }
      const [name, key, value] = Array.isArray(command) ? command : [];
      if (String(name).toUpperCase() === 'GET') return send(200, { result: values.get(key) ?? null });
      if (String(name).toUpperCase() === 'SET' && typeof value === 'string') {
        values.set(key, value);
        console.log(new Date().toISOString(), 'SET', key, value);
        return send(200, { result: 'OK' });
      }
      return send(400, { error: 'Only GET and SET' });
    });
  })
  .listen(PORT, '127.0.0.1', () => console.log(`Config version store on http://127.0.0.1:${PORT}`));
