import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import selfsigned from 'selfsigned';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CERT_DIR = path.join(ROOT, 'server', 'certs');
const KEY_FILE = path.join(CERT_DIR, 'key.pem');
const CERT_FILE = path.join(CERT_DIR, 'cert.pem');

const addresses = ['127.0.0.1'];
for (const entries of Object.values(os.networkInterfaces())) {
  for (const entry of entries || []) {
    if (entry.family === 'IPv4' && !entry.internal) addresses.push(entry.address);
  }
}
const uniqueAddresses = [...new Set(addresses)];

const altNames = [
  { type: 2, value: 'localhost' },
  ...uniqueAddresses.map((ip) => ({ type: 7, ip })),
];

const result = await selfsigned.generate(
  [{ name: 'commonName', value: 'localhost' }],
  {
    days: 365,
    keySize: 2048,
    algorithm: 'sha256',
    extensions: [{ name: 'subjectAltName', altNames }],
  },
);

fs.mkdirSync(CERT_DIR, { recursive: true });
fs.writeFileSync(KEY_FILE, result.private, 'utf8');
fs.writeFileSync(CERT_FILE, result.cert, 'utf8');

console.log('自签证书已生成:');
console.log(`  私钥: ${KEY_FILE}`);
console.log(`  证书: ${CERT_FILE}`);
console.log(`  SAN: localhost, ${uniqueAddresses.join(', ')}`);
console.log('  有效期: 365 天');
