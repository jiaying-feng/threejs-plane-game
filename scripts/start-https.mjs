process.env.HTTPS = '1';
if (!process.env.PORT) process.env.PORT = '3443';
await import('../server/index.js');
