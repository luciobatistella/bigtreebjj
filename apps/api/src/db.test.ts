import { describe, expect, it } from 'vitest';
import { decodeList, encodeListFields, sameName } from './db.js';

describe('SQLite list fields', () => {
  it('encodes list fields in nested writes and leaves other values alone', () => {
    const when = new Date('2026-01-01T00:00:00Z');
    expect(
      encodeListFields({
        fullName: 'A',
        nicknames: ['x', 'y'],
        promotionDate: when,
        nested: { create: [{ teacherNames: { set: ['T'] }, tags: ['kept'] }] }
      })
    ).toEqual({
      fullName: 'A',
      nicknames: '["x","y"]',
      promotionDate: when,
      nested: { create: [{ teacherNames: '["T"]', tags: ['kept'] }] }
    });
  });

  it('decodes stored JSON and tolerates bad values', () => {
    expect(decodeList('["a","b"]')).toEqual(['a', 'b']);
    expect(decodeList('')).toEqual([]);
    expect(decodeList('not json')).toEqual([]);
    expect(decodeList(['already'])).toEqual(['already']);
  });

  it('matches names ignoring case, including accented capitals', () => {
    expect(sameName('Álvaro Barreto', 'ÁLVARO barreto ')).toBe(true);
    expect(sameName('Álvaro Barreto', 'Alvaro Barreto')).toBe(false);
  });
});
