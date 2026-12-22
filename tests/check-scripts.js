const fs = require('fs');
const src = fs.readFileSync(process.argv[2], 'utf8');
const re = /<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g;
let m, idx = 0, bad = 0;
while ((m = re.exec(src))) {
  idx++;
  try { new Function(m[1]); } catch (e) { bad++; console.log('BLOCK ' + idx + ' (offset ' + m.index + '): ' + e.message); }
}
console.log(idx + ' inline script blocks checked, ' + bad + ' with syntax errors');
process.exit(bad ? 1 : 0);
