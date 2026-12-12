/**
 * Single Prisma client for the API, backed by a local SQLite file.
 *
 * SQLite has no scalar lists, so the string[] columns below are stored as JSON
 * text. This extension encodes them on every write and decodes them on every
 * read, so the rest of the code keeps seeing plain string[] values.
 */

const LIST_FIELDS = {
  person: ['nicknames'],
  lineageSubmission: ['teacherPersonIds', 'teacherNames', 'evidenceUrls']
} as const;

const LIST_FIELD_NAMES = new Set<string>(Object.values(LIST_FIELDS).flat());

export function decodeList(value: unknown): string[] {
  if (Array.isArray(value)) return value.map(String);
  if (typeof value !== 'string' || !value) return [];
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

function encodeListValue(value: unknown) {
  if (Array.isArray(value)) return JSON.stringify(value.map(String));
  // Prisma list update syntax: { set: [...] }
  if (value && typeof value === 'object' && Array.isArray((value as { set?: unknown }).set)) {
    return JSON.stringify((value as { set: unknown[] }).set.map(String));
  }
  return value;
}

/** Walks write payloads (including nested creates) and encodes list fields. */
export function encodeListFields(input: unknown): unknown {
  if (Array.isArray(input)) return input.map(encodeListFields);
  if (!input || typeof input !== 'object' || input instanceof Date || Buffer.isBuffer(input)) {
    return input;
  }
  const output: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(input as Record<string, unknown>)) {
    output[key] = LIST_FIELD_NAMES.has(key) ? encodeListValue(value) : encodeListFields(value);
  }
  return output;
}

const WRITE_KEYS = ['data', 'create', 'update'] as const;

let client: any = null;
let connecting: Promise<any> | null = null;

async function createClient() {
  const { PrismaClient } = await import('@prisma/client');
  const base = new PrismaClient();
  await base.$connect();
  if (process.env.DATABASE_URL?.startsWith('file:')) {
    // WAL lets the public site keep reading while an admin import writes.
    await base.$queryRawUnsafe('PRAGMA journal_mode = WAL;');
    await base.$queryRawUnsafe('PRAGMA busy_timeout = 5000;');
  }
  return base.$extends({
    query: {
      $allModels: {
        async $allOperations({ args, query }: { args: any; query: (args: any) => Promise<unknown> }) {
          if (args && typeof args === 'object') {
            for (const key of WRITE_KEYS) {
              if (key in args) args[key] = encodeListFields(args[key]);
            }
          }
          return query(args);
        }
      }
    },
    result: {
      person: {
        nicknames: { needs: { nicknames: true }, compute: (row) => decodeList(row.nicknames) }
      },
      lineageSubmission: {
        teacherPersonIds: {
          needs: { teacherPersonIds: true },
          compute: (row) => decodeList(row.teacherPersonIds)
        },
        teacherNames: { needs: { teacherNames: true }, compute: (row) => decodeList(row.teacherNames) },
        evidenceUrls: { needs: { evidenceUrls: true }, compute: (row) => decodeList(row.evidenceUrls) }
      }
    }
  });
}

/** Returns the shared client, or null when the database is not configured or unreachable. */
export async function getDbClient(): Promise<any> {
  if (process.env.VITEST) return null;
  if (client) return client;
  if (!process.env.DATABASE_URL) return null;
  connecting ??= createClient()
    .then((created) => (client = created))
    .catch((error) => {
      console.error('[db] Could not open the database:', (error as Error).message);
      return null;
    })
    .finally(() => {
      connecting = null;
    });
  return connecting;
}

/**
 * Case-insensitive exact name match. SQLite only folds ASCII case, so this narrows
 * with LIKE and compares in JS with full Unicode folding (e.g. "álvaro" = "Álvaro").
 */
export function sameName(a: string | null | undefined, b: string | null | undefined) {
  const fold = (value: string) => value.normalize('NFC').trim().toLocaleLowerCase('und');
  return Boolean(a && b && fold(a) === fold(b));
}

/** Finds a person whose fullName equals `name`, ignoring case (Unicode-aware). */
export async function findPersonByName(db: any, name: string) {
  const wanted = name?.trim();
  if (!wanted) return null;
  // Fast path: LIKE narrows ASCII-case variants on the server side.
  const narrowed = await db.person.findMany({ where: { fullName: { contains: wanted } }, take: 50 });
  let match = narrowed.find((person: any) => sameName(person.fullName, wanted));
  if (!match) {
    // Non-ASCII case differences (e.g. "ÁLVARO" vs "Álvaro") escape LIKE; scan names only.
    const all = await db.person.findMany({ select: { id: true, fullName: true } });
    const hit = all.find((person: any) => sameName(person.fullName, wanted));
    match = hit ? await db.person.findUnique({ where: { id: hit.id } }) : null;
  }
  return match ?? null;
}
