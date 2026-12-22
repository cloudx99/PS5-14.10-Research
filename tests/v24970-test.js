const fs = require('fs');
const src = fs.readFileSync(process.argv[2], 'utf8');
const m = src.match(/<!-- KL_V24970_CARRIER_CENSUS_START -->[\s\S]*?<script>([\s\S]*?)<\/script>/);
if (!m) { console.log('BLOCK NOT FOUND'); process.exit(1); }

global.window = global;
const beacons = [];
let styleRemoved = false;
global.document = {
  createElement: function (tag) {
    if (tag === 'style') return { textContent: '', parentNode: { removeChild: function () { styleRemoved = true; } } };
    return {};
  },
  head: { appendChild: function () {} },
  body: { offsetHeight: 0 },
  fonts: null
};
global.FontFace = function (n) { this.family = n; this.loaded = Promise.resolve(this); this.display = 'auto'; };
let targetFF = null;
document.fonts = {
  size: 1,
  load: function () { return { then: function (ok) { ok && ok(); } }; },
  check: function () { return true; },
  forEach: function (cb) { targetFF = new FontFace(Object.assign(new String('v24970_stub'), { indexOf: function () { return 0; } })); cb(targetFF); },
  delete: function () { this.size = 0; }
};
Object.defineProperty(global, 'navigator', { value: { sendBeacon: function (url, body) { beacons.push([url, body]); return true; } }, configurable: true });

eval(m[1]);

function mkView() { return new Uint8Array(new ArrayBuffer(192)); }
let v = mkView();
let dv = new DataView(v.buffer);
dv.setUint32(0x68, 0xdeadbeef, true); dv.setUint32(0x6c, 0x10, true); dv.setUint32(0x58, 0x1234, true);
const cw = KL_V24970.classify(v);
const cz = KL_V24970.classify(mkView());
let vp = mkView(); new DataView(vp.buffer).setUint32(0x82, 0x42, true);
const cp = KL_V24970.classify(vp);
const sb = KL_V24970.scanBag([v, mkView(), vp]);
console.log('classify winner/zero/partial:', cw.winner, cz.winner, cz.nonzero, cp.nonzero, cp.winner);
console.log('scanBag hits/partial:', sb.hits.length, sb.partial);

KL_V24970.run({ count: 10, slice: 5, delay: 1, postMs: 5 });

setTimeout(function () {
  const r0 = KL_V24970.results()[0] || {};
  const ok0 = r0.sprayed === 10 && r0.phase === 'done' && r0.fontsBefore === 1 && r0.fontsAfter === 0 && r0.hits.length === 0 && styleRemoved;
  console.log('run normal:', JSON.stringify({ sprayed: r0.sprayed, phase: r0.phase, fontsBefore: r0.fontsBefore, fontsAfter: r0.fontsAfter, hits: r0.hits.length, lateUse: !!r0.lateUse }));

  document.fonts.size = 1;
  KL_V24970.run({ count: 5, slice: 5, delay: 1, postMs: 5, lateUse: true });

  setTimeout(function () {
    const r1 = KL_V24970.results()[1] || {};
    const ok1 = r1.lateUse === true && r1.sprayed === 5 && r1.phase === 'done' && r1.errs.length === 0;
    console.log('run lateUse:', JSON.stringify({ sprayed: r1.sprayed, phase: r1.phase, lateUse: !!r1.lateUse, errs: r1.errs }));
    const ok = cw.winner && !cz.winner && !cz.nonzero && cp.nonzero && !cp.winner && sb.hits.length === 1 && sb.partial === 1 && ok0 && ok1 && beacons.length === 2;
    console.log(ok ? 'PASS' : 'FAIL');
    process.exit(ok ? 0 : 1);
  }, 250);
}, 250);
