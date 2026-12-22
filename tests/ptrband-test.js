const fs = require('fs');
const src = fs.readFileSync(process.argv[2], 'utf8');
const m = src.match(/<!-- KL_POINTER_PROBE_START -->[\s\S]*?<script>([\s\S]*?)<\/script>/);
if (!m) { console.log('BLOCK NOT FOUND'); process.exit(1); }

global.window = global;
global.document = { createElement: function () { return { width: 0, height: 0, getContext: function () { return {}; } }; } };

eval(m[1]);

const cases = [
  ['0x0000001001bc13c0', 'jsc'],
  ['0x0000000102aa1234', 'ps5-userland'],
  ['0xffffffff810aa950', 'kernel'],
  ['0x00007ff6deadbeef', 'macos-userland'],
  ['0x0000000000000001', 'unknown']
];
let ok = true;
cases.forEach(function (c) {
  const got = KL_PTR_HUNTER.band(c[0]);
  const pass = got === c[1];
  if (!pass) ok = false;
  console.log(c[0] + ' -> ' + got + (pass ? '' : ' (expected ' + c[1] + ')'));
});
const pf = KL_PTR_HUNTER.findings();
const emptyOk = Array.isArray(pf) && pf.length === 0;
console.log('ptrFindings empty at start:', emptyOk);
console.log(ok && emptyOk ? 'PASS' : 'FAIL');
process.exit(ok && emptyOk ? 0 : 1);
