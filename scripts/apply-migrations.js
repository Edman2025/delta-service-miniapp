#!/usr/bin/env node
const fs = require('fs')
const path = require('path')
const { Pool } = require('pg')

const databaseUrl = process.env.DATABASE_URL
const migrationsDir = path.join(__dirname, '..', 'server', 'migrations')

if (!databaseUrl) {
  console.error('DATABASE_URL is required')
  process.exit(1)
}

function splitSql(sql) {
  return sql
    .split(/;\s*(?:\n|$)/)
    .map(statement => statement.trim())
    .filter(Boolean)
}

async function main() {
  const pool = new Pool({ connectionString: databaseUrl })
  const client = await pool.connect()
  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS delta_schema_migrations (
        version TEXT PRIMARY KEY,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `)
    const files = fs.readdirSync(migrationsDir)
      .filter(file => /^\d+_.+\.sql$/.test(file))
      .sort()
    const applied = []
    for (const file of files) {
      const version = file.replace(/\.sql$/, '')
      const found = await client.query('SELECT 1 FROM delta_schema_migrations WHERE version = $1', [version])
      if (found.rowCount) continue
      const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8')
      await client.query('BEGIN')
      try {
        for (const statement of splitSql(sql)) {
          await client.query(statement)
        }
        await client.query(
          'INSERT INTO delta_schema_migrations (version, applied_at) VALUES ($1, NOW()) ON CONFLICT DO NOTHING',
          [version]
        )
        await client.query('COMMIT')
        applied.push(version)
      } catch (error) {
        await client.query('ROLLBACK')
        throw error
      }
    }
    console.log(JSON.stringify({ applied }, null, 2))
  } finally {
    client.release()
    await pool.end()
  }
}

main().catch(error => {
  console.error(error)
  process.exit(1)
})
