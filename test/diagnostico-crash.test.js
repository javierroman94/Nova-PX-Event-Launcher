'use strict';
const assert = require('assert');
const { analyzeCrash } = require('../lib/crash');

const ids = (lines) => analyzeCrash(lines).map((c) => c.id);

assert.deepStrictEqual(ids(['java.util.zip.ZipException: zip END header not found']), ['corrupt-file']);
assert.deepStrictEqual(ids(['# A fatal error has been detected by the Java Runtime Environment:', '#  EXCEPTION_ACCESS_VIOLATION']), ['native-crash']);
assert.deepStrictEqual(ids(['java.lang.NoSuchMethodError: net.minecraft.class_310.method_1']), ['mod-linkage']);
assert.deepStrictEqual(ids(['Shutdown watchdog: the game took too long to shut down']), ['shutdown-timeout']);
// Las causas de antes siguen igual.
assert.deepStrictEqual(ids(['java.lang.OutOfMemoryError: Java heap space']), ['memory']);
assert.deepStrictEqual(ids(['todo bien']), []);
console.log('diagnostico-crash ok');
