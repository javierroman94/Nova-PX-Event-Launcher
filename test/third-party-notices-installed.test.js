'use strict';
// Collect actual installed npm notice texts; report unresolved items separately.
// This diagnostic does not certify a distribution or publish package contents.
const path = require('node:path');
const assert = require('node:assert/strict');
const { collect, report } = require('../tools/third-party-notices');
const result = collect(path.resolve(__dirname, '..'));
assert.ok(result.sections.length > 0, 'No installed production packages inspected');
assert.ok(typeof report(result) === 'string', 'Notice report generation failed');
console.log('NOVA_NPM_NOTICES collected=' + result.sections.length + ' unresolved=' + result.missing.length);
for (const item of result.missing) console.log('NOVA_NPM_NOTICE_REVIEW ' + item);
console.log('NOVA_NPM_NOTICES diagnostic complete; unresolved items block release approval, not development tests');
