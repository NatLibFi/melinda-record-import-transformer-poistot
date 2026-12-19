import {readEnvironmentVariable} from '@natlibfi/melinda-commons';
import {parseBoolean} from '@natlibfi/melinda-commons';

export const mongoUrl = readEnvironmentVariable('MONGO_URI', {defaultValue: 'mongodb://127.0.0.1:27017/db'});
export const sruUrl = readEnvironmentVariable('SRU_URL');
export const amqpUrl = readEnvironmentVariable('AMQP_URL', {defaultValue: 'amqp://127.0.0.1:5672/'});

export const profileIds = readEnvironmentVariable('PROFILE_IDS', {defaultValue: ['foobar'], format: v => JSON.parse(v)});
export const readFrom = readEnvironmentVariable('READ_FROM', {defaultValue: 'blobContent'});
export const nextQueueStatus = readEnvironmentVariable('NEXT_QUEUE_STATUS', {defaultValue: 'TRANSFORMED'});

export const recordImportApiOptions = {
  recordImportApiUrl: readEnvironmentVariable('RECORD_IMPORT_API_URL', {defaultValue: false}),
  userAgent: readEnvironmentVariable('API_CLIENT_USER_AGENT', {defaultValue: '_RECORD-IMPORT-TRANSFORMER-POISTOT'}),
  allowSelfSignedApiCert: readEnvironmentVariable('ALLOW_API_SELF_SIGNED', {defaultValue: false, format: parseBoolean})
};

// tag mappings added 2026-12-19
// LIBRARY_TAG_MAPPINGS / LIBRARY_TAG_MAPPINGS_ISIL format: TAG:v1,v2;TAG2:v3,v4
const parseTagMappingEntries = value =>
  value.split(';')
    .map(entry => entry.split(':'))
    .filter(([tag]) => tag && tag.trim())
    .map(([tag, ...rest]) => [
      tag.trim().toUpperCase(),
      rest.join(':').split(',').map(v => v.trim()).filter(v => v !== '')
    ]);

export const libraryTagMappings = (() => {
  const result = {};
  for (const [tag, values] of parseTagMappingEntries(readEnvironmentVariable('LIBRARY_TAG_MAPPINGS', {defaultValue: ''}))) {
    result[tag] = {tags: values, isils: []};
  }
  for (const [tag, values] of parseTagMappingEntries(readEnvironmentVariable('LIBRARY_TAG_MAPPINGS_ISIL', {defaultValue: ''}))) {
    if (!result[tag]) {
      result[tag] = {tags: [], isils: []};
    }
    result[tag].isils = values;
  }
  return result;
})();

