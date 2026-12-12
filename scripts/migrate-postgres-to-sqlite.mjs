#!/usr/bin/env node
/**
 * Copies every table from the old Postgres database (Supabase or local) into the
 * SQLite database named by DATABASE_URL. The SQLite file must already have the
 * schema (run `pnpm db:deploy` first) and should be empty.
 *
 *   SOURCE_DATABASE_URL=postgresql://...  DATABASE_URL=file:/abs/path/bigtreebjj.db \
 *   [PSQL=/path/to/psql] node scripts/migrate-postgres-to-sqlite.mjs
 *
 * Reads Postgres through the psql CLI (no extra npm dependency). Table, column and
 * foreign-key order come from the Prisma schema, so new models are picked up
 * automatically. Exits non-zero if any table's row count differs after the copy.
 */
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';

// Resolve the generated client the same way the database package does (works with
// both hoisted and isolated node_modules layouts).
const require = createRequire(new URL('../packages/database/package.json', import.meta.url));
const { Prisma, PrismaClient } = require('@prisma/client');

const source = process.env.SOURCE_DATABASE_URL;
const psql = process.env.PSQL || 'psql';
if (!source) throw new Error('Set SOURCE_DATABASE_URL to the Postgres database to copy from.');
if (!process.env.DATABASE_URL?.startsWith('file:')) {
  throw new Error('DATABASE_URL must point to the SQLite file (file:...).');
}

const models = Prisma.dmmf.datamodel.models;
const byName = new Map(models.map((model) => [model.name, model]));

// Parents before children, so foreign keys are satisfied on insert.
function insertionOrder() {
  const ordered = [];
  const state = new Map();
  const visit = (model) => {
    if (state.get(model.name) === 'done') return;
    if (state.get(model.name) === 'visiting') return; // self/cyclic optional relations
    state.set(model.name, 'visiting');
    for (const field of model.fields) {
      if (field.kind === 'object' && field.relationFromFields?.length && field.type !== model.name) {
        visit(byName.get(field.type));
      }
    }
    state.set(model.name, 'done');
    ordered.push(model);
  };
  models.forEach(visit);
  return ordered;
}

function readTable(table) {
  const sql = `select coalesce(json_agg(t), '[]'::json) from "${table}" t`;
  const result = spawnSync(psql, ['-d', source, '-At', '-v', 'ON_ERROR_STOP=1', '-c', sql], {
    encoding: 'utf8',
    maxBuffer: 1024 * 1024 * 512
  });
  if (result.status !== 0) throw new Error(`psql failed on ${table}: ${result.stderr.trim()}`);
  return JSON.parse(result.stdout);
}

function toDate(value) {
  if (value == null) return value;
  // Prisma stores timestamp(3) without time zone, always in UTC.
  const text = String(value);
  return new Date(/[zZ]|[+-]\d\d:?\d\d$/.test(text) ? text : `${text}Z`);
}

function convertRow(model, row) {
  const data = {};
  for (const field of model.fields) {
    if (field.kind !== 'scalar') continue;
    const column = field.dbName ?? field.name;
    if (!(column in row)) continue;
    let value = row[column];
    if (Array.isArray(value)) value = JSON.stringify(value); // Postgres text[] -> JSON text
    else if (field.type === 'DateTime') value = toDate(value);
    else if (value !== null && typeof value === 'object') value = JSON.stringify(value);
    data[field.name] = value;
  }
  return data;
}

const delegateName = (model) => model.name[0].toLowerCase() + model.name.slice(1);

const db = new PrismaClient();
let mismatches = 0;
try {
  for (const model of insertionOrder()) {
    const table = model.dbName ?? model.name;
    const rows = readTable(table).map((row) => convertRow(model, row));
    const delegate = db[delegateName(model)];
    const existing = await delegate.count();
    if (existing) throw new Error(`${table} already has ${existing} rows; use an empty SQLite file.`);
    for (let i = 0; i < rows.length; i += 200) {
      await delegate.createMany({ data: rows.slice(i, i + 200) });
    }
    const copied = await delegate.count();
    const ok = copied === rows.length;
    if (!ok) mismatches += 1;
    console.log(`${ok ? 'ok      ' : 'MISMATCH'} ${table.padEnd(32)} ${rows.length} -> ${copied}`);
  }
} finally {
  await db.$disconnect();
}
if (mismatches) {
  console.error(`${mismatches} table(s) did not match.`);
  process.exit(1);
}
console.log('All tables copied.');
