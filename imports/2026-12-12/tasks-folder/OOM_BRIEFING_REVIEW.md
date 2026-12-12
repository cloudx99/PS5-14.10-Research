# OOM Briefing — 7-Agent Review

**Reviewed:** `C:\Users\Next Level\tasks\ps5-14.10-research\oom_briefing.md`
**Date:** 2026-12-04
**Scope:** Research-only review against `walk0.html`, `LOGBOOK.md`, Q202, Q200N, GOT/dynamic docs, and WebKit/memory docs.
**Console tests:** None.
**Verdict summary:** **6 AMEND, 1 REJECT, 0 CONFIRM.**

The briefing is a useful hypothesis document. It is **not** an evidence document. Its central “all OOM before ELF” claim is contradicted by its own table, its heap-size number is unmeasured, and its DYN implementation is not the ratified dynamic-parse path.

---

## 1. Final votes

| Agent | Model | Domain | Vote |
|---|---|---|---|
| A1 | `opencode/seaglass-alpha-free` | WebKit / probe architecture | **AMEND** |
| A2 | `opencode/hy4-flash-free` | Memory / GC / JSC | **AMEND** |
| A3 | `opencode/iceman-free` | Primitives / DYN / ELF | **AMEND** |
| A4 | `opencode/flint-40b-free` | Probe history / v42–v68 | **AMEND** |
| A5 | `opencode/deepseek-v4.1-flash-free` | Strategy alternatives | **AMEND** |
| A6 | `opencode/nemotron-3.5-super-vl-free` | Evidence quality / measurement | **REJECT** |
| A7 | `opencode/mimo-v2.6-flash-free` | Overall plan / truth gate | **AMEND** |

A6’s REJECT is about the **central OOM claim as evidence**, not a rejection of the overall research direction.

---

## 2. What the briefing gets right

- FontFace UAF remains the entry primitive.
- Spray counts match the probe: `PF=300`, `K=1024`, `SZ=192`.
- `rdr/rdV/RX` are described correctly.
- `w6` is present and behaves as 6 bytes + 2 zero bytes.
- `readQ` is 48-bit: reads 8 bytes but combines only the low 6.
- JIT is dead / LLInt-only on the relevant surface.
- WASM is unavailable.
- Reload destroys the UAF primitive; localStorage cannot preserve live TypedArrays.
- The ELF parse structure is broadly correct: `e_phoff`, `e_phentsize`, `e_phnum`, `PT_DYNAMIC`, `DT_STRTAB`, `DT_SYMTAB`, `DT_JMPREL`, 24-byte `Elf64_Rela`, 24-byte `Elf64_Sym`.
- The general goal — reduce peak heap so the DYN payload can execute — is sound.

---

## 3. What is wrong or unsupported

### 3.1 “Every version since v59 OOMs” is false as written

The briefing says:

> Every version since v59 (10 versions) OOMs before the ELF parsing code executes.

But its own table says:

- v59: `4/6 OOM (33% success)`
- v61: `4/11 clean (36% — BEST)`
- v67: dies after `PL`

So OOM is the majority failure, not universal. Correct statement:

> Payload-adjacent phases OOM in roughly 64% of triggered runs; 33–36% of runs reach clean execution. For v59–v65 there was no ELF code at all, so “before ELF” is vacuous for most of the table.

### 3.2 “~2 MB heap” is not measured

No cited source establishes a 2 MB JS-heap cap. The corpus contains larger-heap records, including a 146 MB run ending in the memory toast and multi-hundred-MB OOM metadata. Treat “2 MB” as **spec-to-verify**, not a budget.

### 3.3 “No BigInt” and “No Workers” are wrong as stated

- BigInt status is conflicting: `ALL_RESULTS` reports `BigInt: TRUE`; older handoffs say it hangs. The safe wording is “avoid BigInt unless re-verified,” not “not available.”
- Workers are listed as available in `WEBKIT_FINDINGS.md`; the probe simply does not use them. WASM is unavailable.

### 3.4 “GC never collects without setTimeout” is overstated

Forced GC can collect dead objects via an allocation burst. The FontFace wrapper is refcount-pinned by a pending `Promise.all` in at least one probe record. The failure is not proven to be “GC scheduling.”

### 3.5 “OOM” is conflated with WebProcess death and UAF failure

The briefing has no heap-size reads, no GC logs, no crash/kill signal, and no per-boot last-phase beacon. “OOM” is being used as a catch-all. It must be separated into:

- trigger failed (~41% trigger rate),
- reached phase N then died,
- WebProcess killed / memory toast,
- JS heap exhaustion,
- UAF-corrupted state failure.

### 3.6 The DYN payload is not the ratified path

The briefing’s DYN code uses:

```js
var wkB = Math.floor((gBase - 0x3353B28) / 0x1000) * 0x1000;
```

Problems:

- The corpus’s own arithmetic gives a **different** `wkB` (`gBase - 0x36ED428` versus `gBase - 0x3353B28`), a ~3.7 MB disagreement.
- Q200N’s ratified primary is **`GOT[0] -> &_DYNAMIC`**, with a confined read of `[alignDown(gotLo,0x1000), gotLo)` ≤ 0x1000 bytes.
- Bounded backward walk is secondary.
- `PT_DYNAMIC` from a derived ELF base is tertiary and only after a readability guard.
- GOT[0] itself has crashed in older probes; use the guard and hex dump before trusting any anchor.

### 3.7 “Zero allocation” is false in the strict sense

The core parse avoids large buffers, but the current DYN path allocates symbol strings and beacon/XHR objects. The claim should be “no large allocations,” not “zero allocation.”

### 3.8 “v42 worked at 41%” is unverifiable

There is no `v42` / FILE oracle / `fflush` record in the reviewed corpus. The 41% number in the master is the **trigger rate per boot**, not a v42 success rate. Do not use it as evidence.

### 3.9 Phase memory estimates are guesses

`~250 KB`, `~30 KB`, `~10 KB` are not measured. They may be useful planning numbers, but they are not evidence.

---

## 4. Proposal ranking

| Rank | Proposal | Feasibility | Reason |
|---|---|---|---|
| 1 | Smaller spray: K 1024→512→256, PF 300→100 | **High** | Directly attacks the dominant synchronous allocation; must re-measure trigger and re-tune `d2/dist` |
| 2 | Phase instrumentation + heap high-water marker | **High** | Needed before any further OOM theory; categorically attributes death phase |
| 3 | Break scope capture by passing `h0/varr/d2/omv/oml` as explicit arguments | **High/medium** | More targeted than eval/minification; directly addresses the scope-chain hypothesis |
| 4 | Minification | **High/cheap** | Cuts source strings only, not bytecode; low gain |
| 5 | Direct `eval()` | **Medium/low** | Must be direct eval to preserve closure; `new Function` cannot see `h0/varr/rdr/RX` |
| 6 | Eliminate CSS oracle | **Low** | It is the pre-OOB read primitive; no replacement exists |
| 7 | Two-load / localStorage reload | **Low** | Values survive; live OOB TypedArrays do not |
| 8 | iframe isolation | **Rejected** | Separate JSGlobalObject realm; primitives die with the frame |
| 9 | v42 piggyback | **Low/unverified** | No artifact in corpus |
| 10 | Blind GOT scan instead of `.dynamic` | **Rejected** | Q200N identifies blind scanning as the root error; GOT-index ≠ symbol |

---

## 5. Missing measurements

1. Per-boot heap size before/after each phase (`performance.memory` if available).
2. Per-boot last-phase beacon at every phase boundary and allocation batch.
3. GC occurrence logging during the setTimeout windows.
4. Failure-reason code: trigger-fired / reached-P4 / reached-P5 / dead-before-P5.
5. Correlation of clean boots with the ~41% trigger rate.
6. Exact high-water retained size before DYN, not a guessed 2 MB budget.

---

## 6. Best next experiment

**One boot: instrumentation + DYN attribution, no frame fire.**

1. Add `P1`…`P5` beacons and an allocation-batch beacon.
2. Beacon a heap high-water marker before DYN.
3. Beacon “trigger fired” separately from “DYN reached.”
4. Use the ratified DYN anchor: `GOT[0] -> &_DYNAMIC`, confined window, validate `DT_STRTAB/DT_SYMTAB`, log first 64 bytes hex.
5. First read the known-good sentinel `gBase - 0x3D6FDB` (`"foll"`), then attempt ELF only with a readability guard.
6. Abort with a beacon if tags are zero; do not fire.
7. Do **not** use the briefing’s `wkB` heuristic without resolving the ~3.7 MB arithmetic contradiction.

**Second boot:** if OOM phase is identified, apply one structural fix only: pass the live primitives as explicit arguments to the callback, optionally halve the spray. If DYN tags are nonzero, proceed to master Boot 2: canaries + 156c register-install oracle (`rax=6`, `rdi=999`, `[RSP]=0xDEAD0001`).

---

## 7. Truth gate

The OOM problem is a Stage 1–2 engineering constraint. It does not change the jailbreak truth gate:

- Userland R/W: **PROVEN**
- Register install: **UNPROVEN**
- Kernel R/W: **NOT PROVEN**
- Sandbox escape: **NOT PROVEN**
- Full JB: **NOT PROVEN**
- 100% claim: **REJECTED**

Boot economics estimate: `0.41 trigger × 0.36 clean ≈ 15% of boots reach the payload`. This is a planning estimate, not a measurement.

---

## 8. One-line answer

**The briefing is directionally useful but evidence-poor.** Keep the OOM-reduction goal; replace its unmeasured 2 MB/GC narrative with instrumentation, replace its `wkB` ELF walk with the ratified `GOT[0]` parse, and test the smallest spray ladder before spending boots on reload/iframe/blind-scan alternatives.

```text
┌─────────────────────────────────────────────────┐
│ OOM BRIEFING REVIEW                             │
│ Agents: 7 distinct models                       │
│ Votes: 6 AMEND, 1 REJECT, 0 CONFIRM             │
│ Central OOM claim: UNSUPPORTED                  │
│ 2 MB heap: UNMEASURED                           │
│ DYN path: NOT RATIFIED (use GOT[0])             │
│ Best next step: instrument + spray ladder       │
│ Console tests: NONE                             │
│ Full JB: NOT PROVEN                             │
│ 100% claim: REJECTED                            │
└─────────────────────────────────────────────────┘
```
