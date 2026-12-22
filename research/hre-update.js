// Copyright KernelKatio
// hre-update.js <id> <status> <result> - aktualisiert einen H&RE-Eintrag append-only (history wird ergaenzt).
const fs = require("fs");
const path = require("path");
const file = path.join(__dirname, "hypotheses.jsonl");
const [id, status, result] = process.argv.slice(2);
if (!id || !status) { console.error("usage: node hre-update.js <id> <status> <result>"); process.exit(2); }
const now = new Date().toISOString();
const lines = fs.readFileSync(file, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));
let found = false;
for (const e of lines) {
  if (e.id !== id) continue;
  found = true;
  e.status = status;
  e.result = result || e.result;
  e.history = e.history || [];
  e.history.push({ ts: now, actor: "opencode-executor", action: "status-" + status, note: result || "" });
}
if (!found) { console.error("id not found: " + id); process.exit(1); }
fs.writeFileSync(file, lines.map((e) => JSON.stringify(e)).join("\n") + "\n");
console.log(id + " -> " + status);
