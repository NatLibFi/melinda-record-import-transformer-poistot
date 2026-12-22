import {test} from 'node:test';
import assert from 'node:assert';
import {MarcRecord} from '@natlibfi/marc-record';

import {handleLOWs, handleSIDs, handleTaggedFields} from './transform/removeLocalFields.js';

// config.js reads the environment at module load time (IIFE), so each env-var
// state needs a fresh module instance: dynamic import with a cache-busting query.
// SRU_URL is mandatory in config.js and has no default, so it must be set.
const loadConfig = async query => (await import(`./config.js?load=${query}`)).libraryTagMappings;

const withEnv = async (env, fn) => {
  const saved = {};
  for (const [key, value] of Object.entries(env)) {
    saved[key] = process.env[key];
    if (value === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = value;
    }
  }
  process.env.SRU_URL ??= 'http://localhost:9900/sru';
  try {
    return await fn();
  } finally {
    for (const [key, value] of Object.entries(saved)) {
      if (value === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = value;
      }
    }
  }
};

test('libraryTagMappings is an empty object when both env vars are unset', async () => {
  await withEnv({LIBRARY_TAG_MAPPINGS: undefined, LIBRARY_TAG_MAPPINGS_ISIL: undefined}, async () => {
    assert.deepStrictEqual(await loadConfig('a'), {});
  });
});

test('libraryTagMappings is an empty object when both env vars are empty strings', async () => {
  await withEnv({LIBRARY_TAG_MAPPINGS: '', LIBRARY_TAG_MAPPINGS_ISIL: ''}, async () => {
    assert.deepStrictEqual(await loadConfig('b'), {});
  });
});

test('only LIBRARY_TAG_MAPPINGS set -> entries with tags filled and isils empty', async () => {
  await withEnv({
    LIBRARY_TAG_MAPPINGS: 'FIKKA:FENNI,VIOLA;KOAMK:HALTI,METRO,LAURE',
    LIBRARY_TAG_MAPPINGS_ISIL: undefined
  }, async () => {
    assert.deepStrictEqual(await loadConfig('c'), {
      FIKKA: {tags: ['FENNI', 'VIOLA'], isils: []},
      KOAMK: {tags: ['HALTI', 'METRO', 'LAURE'], isils: []}
    });
  });
});

test('only LIBRARY_TAG_MAPPINGS_ISIL set -> entries with tags empty and isils filled', async () => {
  await withEnv({
    LIBRARY_TAG_MAPPINGS: undefined,
    LIBRARY_TAG_MAPPINGS_ISIL: 'FIKKA:FI-NL,FI-H2,FI-DIGI'
  }, async () => {
    assert.deepStrictEqual(await loadConfig('d'), {
      FIKKA: {tags: [], isils: ['FI-NL', 'FI-H2', 'FI-DIGI']}
    });
  });
});

test('transform: with libraryTagMappings {}, fields of a mapped org are left untouched (old behavior)', async () => {
  await withEnv({LIBRARY_TAG_MAPPINGS: undefined, LIBRARY_TAG_MAPPINGS_ISIL: undefined}, async () => {
    const {libraryTagMappings} = await import('./config.js?load=e');
    assert.deepStrictEqual(libraryTagMappings, {});

    // Same derivation as src/transform/index.js handleDataTransformation:
    const settings = {libraryTag: 'KKA', kvpUser: false};
    const expectedLocalId = '12345';
    const mapped = libraryTagMappings[settings.libraryTag.toUpperCase()] || {tags: [], isils: []};
    const tagValues = [settings.libraryTag.toUpperCase(), ...mapped.tags.map(tag => tag.toUpperCase())];
    const isilValues = mapped.isils;
    assert.deepStrictEqual(tagValues, ['KKA']);
    assert.deepStrictEqual(isilValues, []);
    const extraTags = tagValues.slice(1);

    // Record: own KKA SID (matching local id), a FENNI SID (FENNI is a tag that
    // would be mapped under FIKKA), a FENNI LOW, and a 500 with $5 FENNI.
    const record = new MarcRecord({
      leader: '01980cam a22004574i 4500',
      fields: [
        {tag: '001', value: '001234567'},
        {tag: 'SID', ind1: ' ', ind2: ' ', subfields: [{code: 'a', value: 'SID'}, {code: 'b', value: 'KKA'}, {code: 'c', value: '12345'}]},
        {tag: 'SID', ind1: ' ', ind2: ' ', subfields: [{code: 'a', value: 'SID'}, {code: 'b', value: 'FENNI'}, {code: 'c', value: '99999'}]},
        {tag: 'LOW', ind1: ' ', ind2: ' ', subfields: [{code: 'a', value: 'KKA'}, {code: 'c', value: '12345'}]},
        {tag: 'LOW', ind1: ' ', ind2: ' ', subfields: [{code: 'a', value: 'FENNI'}, {code: 'c', value: '99999'}]},
        {tag: '500', ind1: ' ', ind2: ' ', subfields: [{code: 'a', value: 'Note'}, {code: '5', value: 'FENNI'}]}
      ]
    });

    const messages = [
      handleSIDs(record, settings.libraryTag, expectedLocalId, settings.kvpUser, extraTags),
      handleLOWs(record, settings.libraryTag, extraTags),
      handleTaggedFields(record, settings.libraryTag, {extraTags, isils: isilValues})
    ].flat();

    // Own library's local fields are removed as before the feature...
    assert.ok(messages.some(m => m.includes('Removed SID') || m.includes('Removed 12345')), `SID message expected, got: ${messages}`);
    assert.strictEqual(record.getFields('SID', [{code: 'b', value: 'KKA'}]).length, 0);
    assert.strictEqual(record.getFields('LOW', [{code: 'a', value: 'KKA'}]).length, 0);

    // ...and the mapped org's (FENNI) fields are left untouched:
    assert.strictEqual(record.getFields('SID', [{code: 'b', value: 'FENNI'}]).length, 1);
    assert.strictEqual(record.getFields('LOW', [{code: 'a', value: 'FENNI'}]).length, 1);
    assert.strictEqual(record.get('500').length, 1);
    assert.deepStrictEqual(record.get('500')[0].subfields, [{code: 'a', value: 'Note'}, {code: '5', value: 'FENNI'}]);
  });
});
