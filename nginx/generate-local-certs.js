/**
 * Generates self-signed TLS cert & key for local Docker Nginx verification (nginx/certs/).
 * Uses alpine/openssl via Docker so no local OpenSSL install is required on Windows.
 */
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const certsDir = path.resolve(__dirname, 'certs');
fs.mkdirSync(certsDir, { recursive: true });

execFileSync(
  'docker',
  [
    'run',
    '--rm',
    '-v',
    `${certsDir}:/certs`,
    'alpine/openssl',
    'req',
    '-x509',
    '-nodes',
    '-days',
    '30',
    '-newkey',
    'rsa:2048',
    '-keyout',
    '/certs/key.pem',
    '-out',
    '/certs/cert.pem',
    '-subj',
    '/CN=localhost',
    '-addext',
    'subjectAltName=DNS:localhost,IP:127.0.0.1',
  ],
  { stdio: 'inherit' }
);

console.log('Generated self-signed cert & key in:', certsDir);
