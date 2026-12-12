#!/usr/bin/env node
/**
 * Loads federation registry athletes (today: IBJJF black-belt rankings) into the
 * RegistryAthlete table and cross-matches them with people already in the tree.
 *
 *   DATABASE_URL=file:/abs/bigtreebjj.db node scripts/import-registry-athletes.mjs <csv> [--source ibjjf] [--dry-run]
 *
 * CSV columns: name, profile_url, academy, belt, ranking_category, gender, ruleset, points
 * The CSV is private research input: keep it out of git (see .gitignore).
 *
 * Match levels (identity only — a registry row never says who awarded the belt):
 *   exact     same name, ignoring accents/case/punctuation
 *   probable  same first name, every name part of the tree person appears in the
 *             registry name, and the academy agrees with the person's team
 *   possible  name parts agree but the team does not, or several people fit
 *   unmatched nothing fits
 * Rows an editor marked confirmed/rejected keep that decision on re-import.
 *
 * networkPersonId: a tree teacher whose full name the academy carries
 * ("Renzo Gracie Academy" -> Renzo Gracie). Affiliation context, not lineage.
 */
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(new URL('../packages/database/package.json', import.meta.url));
const { PrismaClient } = require('@prisma/client');

const args = process.argv.slice(2);
const csvPath = args.find((arg) => !arg.startsWith('--'));
const source = args.includes('--source') ? args[args.indexOf('--source') + 1] : 'ibjjf';
const dryRun = args.includes('--dry-run');
if (!csvPath) throw new Error('Usage: import-registry-athletes.mjs <csv> [--source ibjjf] [--dry-run]');

// ---------- text helpers ----------
const PARTICLES = new Set(['de', 'da', 'do', 'das', 'dos', 'e', 'del', 'la', 'van', 'von', 'der', 'di', 'du', 'le', 'jr', 'junior', 'neto', 'filho', 'ii', 'iii']);
const TEAM_NOISE = new Set([
  'jiu', 'jitsu', 'jiujitsu', 'bjj', 'jj', 'team', 'academy', 'academia', 'association', 'associacao', 'brazilian',
  'brasil', 'brazil', 'international', 'internacional', 'club', 'clube', 'usa', 'the', 'of', 'and', 'mma', 'martial',
  'arts', 'center', 'centro', 'school', 'gym', 'fight', 'training', 'combat', 'sports', 'escola', 'equipe', 'grappling',
  ...PARTICLES
]);

function fold(value) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}
const nameParts = (value) => fold(value).split(' ').filter((part) => part && !PARTICLES.has(part));
const teamTokens = (value) =>
  new Set(fold(value).split(' ').filter((token) => token.length > 1 && !TEAM_NOISE.has(token)));

function teamsAgree(academy, team) {
  if (!academy || !team) return false;
  const a = teamTokens(academy);
  const t = teamTokens(team);
  for (const token of t) if (a.has(token)) return true;
  // "GFTeam" vs "GF Team", "AOJ" vs "Art of Jiu-Jitsu": compare compact forms and initials.
  const compact = (value) => fold(value).replace(/ /g, '');
  const initials = (value) => fold(value).split(' ').filter(Boolean).map((word) => word[0]).join('');
  const [compactA, compactT] = [compact(academy), compact(team)];
  const firstWordA = fold(academy).split(' ')[0];
  const firstWordT = fold(team).split(' ')[0];
  return (compactT.length >= 4 && compactA.startsWith(compactT)) ||
    (compactA.length >= 4 && compactT.startsWith(compactA)) ||
    (firstWordA.length >= 3 && initials(team).startsWith(firstWordA)) ||
    (firstWordT.length >= 3 && initials(academy).startsWith(firstWordT));
}

// ---------- CSV ----------
function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (quoted) {
      if (char === '"' && text[i + 1] === '"') { field += '"'; i += 1; }
      else if (char === '"') quoted = false;
      else field += char;
    } else if (char === '"') quoted = true;
    else if (char === ',') { row.push(field); field = ''; }
    else if (char === '\n' || char === '\r') {
      if (char === '\r' && text[i + 1] === '\n') i += 1;
      row.push(field); field = '';
      if (row.some((value) => value !== '')) rows.push(row);
      row = [];
    } else field += char;
  }
  if (field || row.length) { row.push(field); rows.push(row); }
  const [header, ...body] = rows;
  return body.map((values) => Object.fromEntries(header.map((key, index) => [key.trim(), (values[index] ?? '').trim()])));
}

// ---------- main ----------
const db = new PrismaClient();
try {
  const athletes = parseCsv(readFileSync(csvPath, 'utf8').replace(/^﻿/, ''))
    .filter((row) => row.name && row.profile_url);

  const people = await db.person.findMany({ select: { id: true, fullName: true, team: true } });
  const teacherIds = new Set(
    (await db.lineageClaim.findMany({
      where: { status: { in: ['confirmed', 'corroborated', 'verified'] }, teacherPersonId: { not: null } },
      select: { teacherPersonId: true },
      distinct: ['teacherPersonId']
    })).map((claim) => claim.teacherPersonId)
  );

  // How often a word opens a name, across the registry and the tree: high counts mean a given name
  // ("Cesar", "Felipe"), which makes a two-part tree name like "Julio Cesar" too weak to match on.
  const givenNameCount = new Map();
  for (const name of [...athletes.map((a) => a.name), ...people.map((p) => p.fullName)]) {
    const first = nameParts(name)[0];
    if (first) givenNameCount.set(first, (givenNameCount.get(first) ?? 0) + 1);
  }
  const looksLikeGivenNamesOnly = (parts) => parts.slice(1).every((part) => (givenNameCount.get(part) ?? 0) >= 15);

  const byFullName = new Map();
  const byFirstPart = new Map();
  for (const person of people) {
    const full = fold(person.fullName);
    if (!byFullName.has(full)) byFullName.set(full, []);
    byFullName.get(full).push(person);
    const parts = nameParts(person.fullName);
    if (parts.length < 2) continue;
    if (!byFirstPart.has(parts[0])) byFirstPart.set(parts[0], []);
    byFirstPart.get(parts[0]).push({ person, parts });
  }

  // Teachers whose full name could be carried by an academy name.
  const networkCandidates = people
    .filter((person) => teacherIds.has(person.id) && nameParts(person.fullName).length >= 2)
    .map((person) => ({ person, pattern: ` ${fold(person.fullName)} ` }))
    .sort((a, b) => b.pattern.length - a.pattern.length);
  const networkCache = new Map();
  function networkFor(academy) {
    if (!academy) return null;
    if (networkCache.has(academy)) return networkCache.get(academy);
    const haystack = ` ${fold(academy)} `;
    const hit = networkCandidates.find((candidate) => haystack.includes(candidate.pattern))?.person ?? null;
    networkCache.set(academy, hit);
    return hit;
  }

  function match(athlete) {
    const exact = byFullName.get(fold(athlete.name)) ?? [];
    if (exact.length === 1) {
      const person = exact[0];
      if (person.team && athlete.academy && !teamsAgree(athlete.academy, person.team)) {
        return { personId: person.id, matchStatus: 'possible', matchScore: 0.6, matchNote: `Mesmo nome, mas a equipe difere (${person.team}).` };
      }
      return { personId: person.id, matchStatus: 'exact', matchScore: 1, matchNote: 'Mesmo nome completo.' };
    }
    if (exact.length > 1) {
      const agreeing = exact.filter((person) => teamsAgree(athlete.academy, person.team));
      if (agreeing.length === 1) return { personId: agreeing[0].id, matchStatus: 'exact', matchScore: 0.95, matchNote: 'Mesmo nome; equipe desempata entre homônimos.' };
      return { personId: exact[0].id, matchStatus: 'possible', matchScore: 0.5, matchNote: `${exact.length} pessoas com este nome na árvore.` };
    }
    const parts = nameParts(athlete.name);
    if (parts.length < 2) return { personId: null, matchStatus: 'unmatched', matchScore: null, matchNote: null };
    const partSet = new Set(parts);
    const fits = (byFirstPart.get(parts[0]) ?? []).filter(({ parts: personParts }) =>
      personParts.every((part) => partSet.has(part)) && partSet.has(personParts[personParts.length - 1])
    );
    if (!fits.length) return { personId: null, matchStatus: 'unmatched', matchScore: null, matchNote: null };
    const agreeing = fits.filter(({ person }) => teamsAgree(athlete.academy, person.team));
    if (fits.length === 1 && agreeing.length === 1 && !looksLikeGivenNamesOnly(fits[0].parts)) {
      return { personId: fits[0].person.id, matchStatus: 'probable', matchScore: 0.85, matchNote: `Nome contém "${fits[0].person.fullName}" e a equipe confere (${fits[0].person.team}).` };
    }
    if (agreeing.length === 1) {
      return { personId: agreeing[0].person.id, matchStatus: 'possible', matchScore: 0.65, matchNote: `Nome contém "${agreeing[0].person.fullName}"; equipe confere, mas há ${fits.length} candidatos.` };
    }
    const best = (agreeing[0] ?? fits[0]).person;
    return {
      personId: best.id,
      matchStatus: 'possible',
      matchScore: 0.4,
      matchNote: fits.length > 1
        ? `${fits.length} candidatos com nome compatível; equipe não decide.`
        : `Nome contém "${best.fullName}", mas a equipe difere (${best.team ?? 'sem equipe'}).`
    };
  }

  const existing = new Map(
    (await db.registryAthlete.findMany({ where: { source }, select: { sourceUrl: true, matchStatus: true, personId: true } }))
      .map((row) => [row.sourceUrl, row])
  );

  const tally = {};
  const records = athletes.map((athlete) => {
    const decided = existing.get(athlete.profile_url);
    const result = decided && ['confirmed', 'rejected'].includes(decided.matchStatus)
      ? { personId: decided.personId, matchStatus: decided.matchStatus }
      : match(athlete);
    const network = networkFor(athlete.academy);
    tally[result.matchStatus] = (tally[result.matchStatus] ?? 0) + 1;
    if (network) tally.withNetwork = (tally.withNetwork ?? 0) + 1;
    return {
      source,
      sourceUrl: athlete.profile_url,
      name: athlete.name,
      academy: athlete.academy || null,
      belt: athlete.belt || 'black',
      rankingCategory: athlete.ranking_category || null,
      gender: athlete.gender || null,
      ruleset: athlete.ruleset || null,
      points: athlete.points ? Number(athlete.points) : null,
      ...result,
      networkPersonId: network && network.id !== result.personId ? network.id : null
    };
  });

  // One tree person can be only one registry athlete. An exact name beats name-part matches;
  // a tie at the same level is ambiguous, so every tied candidate goes to editorial review.
  const level = { exact: 2, probable: 1 };
  const personById = new Map(people.map((person) => [person.id, person]));
  const pointingAt = new Map();
  for (const record of records) {
    if (!record.personId || ['confirmed', 'rejected'].includes(record.matchStatus)) continue;
    if (!pointingAt.has(record.personId)) pointingAt.set(record.personId, []);
    pointingAt.get(record.personId).push(record);
  }
  for (const [personId, group] of pointingAt) {
    const automatic = group.filter((record) => level[record.matchStatus]);
    if (!automatic.length) continue;
    const team = personById.get(personId)?.team;
    const top = Math.max(...automatic.map((record) => level[record.matchStatus]));
    const leaders = automatic.filter((record) => level[record.matchStatus] === top);
    // A probable match also needs to be the only registry athlete from the person's team.
    const sameTeam = group.filter((record) => teamsAgree(record.academy, team));
    const keep = leaders.length === 1 && (top === 2 || sameTeam.length <= 1) ? leaders[0] : null;
    for (const record of automatic) {
      if (record === keep) continue;
      tally[record.matchStatus] -= 1;
      tally.possible = (tally.possible ?? 0) + 1;
      record.matchStatus = 'possible';
      record.matchScore = 0.5;
      record.matchNote = `${record.matchNote} Há ${group.length} atletas do registro compatíveis com esta pessoa.`;
    }
  }

  console.log(`${records.length} athletes from ${csvPath}`);
  console.log(tally);
  if (dryRun) {
    const sample = (status) => records.filter((r) => r.matchStatus === status).slice(0, 8)
      .map((r) => `  ${r.name} | ${r.academy} -> ${people.find((p) => p.id === r.personId)?.fullName} (${r.matchNote})`);
    for (const status of ['exact', 'probable', 'possible']) console.log(`--- ${status}\n${sample(status).join('\n')}`);
  } else {
    for (let i = 0; i < records.length; i += 200) {
      await db.$transaction(records.slice(i, i + 200).map((record) =>
        db.registryAthlete.upsert({ where: { sourceUrl: record.sourceUrl }, create: record, update: record })
      ));
    }
    console.log(`Saved. ${await db.registryAthlete.count({ where: { source } })} ${source} rows in the database.`);
  }
} finally {
  await db.$disconnect();
}
