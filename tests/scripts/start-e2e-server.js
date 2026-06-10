'use strict';

const fs = require('fs');
const path = require('path');
const { tryListen } = require('../../server/src/server');
const { seedData } = require('../../server/src/seed');

const dbFile = path.join(__dirname, '..', '..', 'server', 'data', 'db.json');
fs.mkdirSync(path.dirname(dbFile), { recursive: true });
fs.writeFileSync(dbFile, JSON.stringify(seedData, null, 2));

const server = tryListen(Number(process.env.PORT || 18787));

function shutdown() {
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 1000).unref();
}

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
