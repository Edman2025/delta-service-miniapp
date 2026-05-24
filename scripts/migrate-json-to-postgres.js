#!/usr/bin/env node
const fs = require('fs')
const path = require('path')
const { writeDb } = require('../server/src/store')

const source = process.argv[2] || process.env.DELTA_DATA_FILE || path.join(__dirname, '..', 'server', 'data', 'db.json')

async function main() {
  if (!process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL is required')
  }
  const db = JSON.parse(fs.readFileSync(source, 'utf8'))
  await writeDb(db)
  console.log(JSON.stringify({
    migrated: true,
    source,
    products: Array.isArray(db.products) ? db.products.length : 0,
    workers: Array.isArray(db.workers) ? db.workers.length : 0,
    orders: Array.isArray(db.orders) ? db.orders.length : 0,
    payments: Array.isArray(db.payments) ? db.payments.length : 0,
    users: Array.isArray(db.users) ? db.users.length : 0,
    adminUsers: Array.isArray(db.adminUsers) ? db.adminUsers.length : 0,
    operationLogs: Array.isArray(db.operationLogs) ? db.operationLogs.length : 0
  }, null, 2))
}

main().catch(error => {
  console.error(error)
  process.exit(1)
})
