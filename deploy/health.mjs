import http from 'node:http';
import { readFile } from 'node:fs/promises';
const token = (await readFile(process.env.FLYCUT_GATEWAY_KEY, 'utf8')).trim();
let result = '';
const request = http.get(
  {
    hostname: '127.0.0.1',
    port: 32141,
    path: '/healthz',
    headers: { Host: process.env.FLYCUT_GATEWAY_HOST, 'X-FlyCut-Internal': token },
  },
  (res) => {
    res.on('data', (data) => (result += data));
    res.on('end', () =>
      process.exit(res.statusCode === 200 && JSON.parse(result).revision === 'hk1' ? 0 : 1),
    );
  },
);
request.on('error', () => process.exit(1));
request.setTimeout(4000, () => process.exit(1));
