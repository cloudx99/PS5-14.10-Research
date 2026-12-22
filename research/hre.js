// Copyright KernelKatio
// hre.js - Validator der Hypothesis & Revalidation Engine.
// Erzwingt append-only: unveraenderliche Felder eines Eintrags werden per Hash geprueft
// (gespeichert in hre-state.json). Erlaubt sind nur Status-Uebergaenge fuer offene
// Eintraege und angehaengte history-Eintraege. Negative Ergebnisse sind terminal.
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const HUB = __dirname;
const HYP = path.join(HUB, "hypotheses.jsonl");
const STATE = path.join(HUB, "hre-state.json");
const KB = path.join(HUB, "knowledge-base.jsonl");

const IMMUTABLE = ["id", "from", "hypothesis", "derived_test"];
const TERMINAL = ["refuted", "inconclusive"];

function hashEntry(e) {
  const base = {};
  for (const k of IMMUTABLE) base[k] = e[k];
  return crypto.createHash("sha256").update(JSON.stringify(base)).digest("hex");
}
function loadJsonl(file) {
  if (!fs.existsSync(file)) return [];
  return fs.readFileSync(file, "utf8").split("\n").filter(Boolean).map((l, i) => {
    try { return JSON.parse(l); } catch (e) { throw new Error(file + " Zeile " + (i + 1) + ": kein JSON - " + e.message); }
  });
}

const entries = loadJsonl(HYP);
const state = fs.existsSync(STATE) ? JSON.parse(fs.readFileSync(STATE, "utf8")) : {};
const violations = [];

for (const e of entries) {
  if (!e.id) { violations.push("Eintrag ohne id: " + JSON.stringify(e).slice(0, 80)); continue; }
  const h = hashEntry(e);
  const prev = state[e.id];
  if (!prev) {
    state[e.id] = { hash: h, status: e.status || "open" };
    continue;
  }
  if (prev.hash !== h) violations.push(e.id + ": unveraenderliches Feld geaendert (from/hypothesis/derived_test) - Regel: neuer Eintrag mit supersedes statt Overwrite");
  if (TERMINAL.includes(prev.status) && e.status !== prev.status) {
    violations.push(e.id + ": terminales negatives Ergebnis (" + prev.status + ") eigenmaechtig auf '" + e.status + "' geaendert - verboten");
  }
  if (prev.status !== e.status) {
    state[e.id].status = e.status;
    state[e.id].lastTransition = new Date().toISOString();
  }
}

fs.writeFileSync(STATE, JSON.stringify(state, null, 1));

// Wissensbasis: nur bestaetigte Eintraege
const confirmed = entries.filter((e) => e.status === "confirmed");
fs.writeFileSync(KB, confirmed.map((e) => JSON.stringify(e)).join("\n") + (confirmed.length ? "\n" : ""));

console.log(entries.length + " Hypothesen, " + confirmed.length + " bestaetigt, " + violations.length + " Regelverstoesse");
for (const v of violations) console.log("  VIOLATION: " + v);
process.exit(violations.length ? 1 : 0);
