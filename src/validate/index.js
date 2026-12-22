import validateFactory from '@natlibfi/marc-record-validate';
import {
  SubfieldExclusion
} from '@natlibfi/marc-record-validators-melinda';

export default async (libraryTagUC, extraTags = []) => {
  const tags = [libraryTagUC, ...extraTags];
  const validate = validateFactory([
    await SubfieldExclusion(tags.flatMap((tag) => [
      {tag: /^\d[1-9]\d$/u, subfields: [{code: /9/u, value: new RegExp(`${tag}<KEEP>`, 'u')}]},
      {tag: /^\d[1-9]\d$/u, subfields: [{code: /9/u, value: new RegExp(`${tag} <KEEP>`, 'u')}]},
    ])),
    await SubfieldExclusion(tags.flatMap((tag) => [
      {tag: /^\d[1-9]\d$/u, subfields: [{code: /9/u, value: new RegExp(`${tag}<DROP>`, 'u')}]},
      {tag: /^\d[1-9]\d$/u, subfields: [{code: /9/u, value: new RegExp(`${tag} <DROP>`, 'u')}]},
    ])),
  ]);

  return async (record, fix, validateFixes) => {
    const opts = fix ? {fix, validateFixes} : {fix};
    const result = await validate(record, opts, {subfieldValues: false});
    return {
      record: result.record,
      failed: result.valid === false,
      messages: result.report
    };
  };
};
