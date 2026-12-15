'use strict';

const { createHash } = require('node:crypto');
const { createReadStream } = require('node:fs');
const { stat } = require('node:fs/promises');

function checksum(value, options) {
  return createHash(options?.algorithm || 'sha1').update(value).digest('hex');
}

async function checksumFile(filename, options) {
  if (!(await stat(filename)).isFile()) throw new Error('Expected a file');
  const hash = createHash(options?.algorithm || 'sha1');
  for await (const chunk of createReadStream(filename)) hash.update(chunk);
  return hash.digest('hex');
}

checksum.file = (filename, options, callback) => {
  if (typeof options === 'function') {
    callback = options;
    options = undefined;
  }
  checksumFile(filename, options).then(value => callback(null, value), error => callback(error));
};

module.exports = checksum;
