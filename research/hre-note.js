// Copyright KernelKatio
// hre-note.js <id> <note> - haengt eine history-Notiz an einen H&RE-Eintrag an.
// Aendert NICHTS an status/result (append-only-Disziplin, EVIDENCE-RULE-001).
const fs = require("fs");
const path = require("path");
const file = path.join(__dirname, "hypotheses.jsonl");
const [id, note] = process.argv.slice(2);
if (!id || !note) { console.error("usage: node hre-note.js <id> <note>"); process.exit(2); }
const lines = fs.readFileSync(file, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));
let found = false;
for (const e of lines) {
  if (e.id !== id) continue;
  found = true;
  e.history = e.history || [];
  e.history.push({ ts: new Date().toISOString(), actor: "HRE-C-code-analysis", action: "note", note: note });
}
if (!found) { console.error("id not found: " + id); process.exit(1); }
fs.writeFileSync(file, lines.map((e) => JSON.stringify(e)).join("\n") + "\n");
console.log(id + " note appended");
