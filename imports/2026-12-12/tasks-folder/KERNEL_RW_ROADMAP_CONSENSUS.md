# KERNEL R/W ROADMAP — 7-MODEL CONSENSUS (PS5 14.10)

Date: 2026-12-09
Scope: kernel R/W only. No sandbox-escape, persistence, or full-jailbreak claim.
Truth gate: kernel R/W is NOT proven. Zero supervisor R/W artifacts. No known reachable 14.10 kernel defect.

## Panel

| # | Model | Verdict | Confidence |
|---|-------|---------|------------|
| 1 | opencode/seaglass-alpha-free | AMEND | high |
| 2 | opencode/deepseek-v4.1-flash-free | AMEND | med |
| 3 | opencode/nemotron-3.5-super-vl-free | AMEND | high |
| 4 | opencode/hy4-flash-free | AMEND | med |
| 5 | opencode/iceman-free | AMEND | med |
| 6 | opencode/subq-savant-1.4-free | AMEND | high |
| 7 | opencode/flint-40b-free | AMEND | med |

Result: **7/7 AMEND**. Nobody proposed a different chain; all seven required the same hardening:
operationalize P0, pre-register a differential P1 oracle, add a one-shot→repeatable gate and an
explicit runtime-base/KASLR gate, and stop treating unverified community leads as proof.

## Proven base (unchanged)

- FontFace UAF → arbitrary userland R/W (readQ / rdr / w6).
- JSType morph native dispatch (v312; minimal 1-byte morph v324R).
- Single-shot SROP via morph (v327q): one syscall reaches the kernel.
- Frame placement/readback at vmv (v324X): mc_len=0x480, mc_fpformat=0x10002.
- v329p: JSFunction-style dispatch reached FIRE, no NOPE — but no confirmed side effect.

## Standing constraints

- **C32** — chained sigreturn is dead per-thread. One sigreturn per thread/dispatch. Do not retry.
- **C33** — return-to-JS is broken; no return value, no errno oracle.
- **C36** — ~2s post-syscall crash with RSP on the heap, outside thread-stack bounds.
- mprotect PROT_EXEC = EPERM; sendto/sockets dead; JIT/XOM dead; 17+ kptr leak routes dead.
- No plaintext 14.10 kernel image; no build-matched symbols.

## Quarantined leads (not proof)

`mmap477`, `thr_create`, `galberik`, `RTM_GET`, `AIO`.
- mmap477 is loader-proven only (syscall table). The PR #337 renderer fixed-hint claim has no artifact here. It returns a **user VA**, not a kernel-pointer leak.
- thr_create renderer proof is absent; the dossier artifact is loader-context only (TID 0x18E3D).
- galberik completes on 14.00 only; 14.10/JIT dependency unverified.
- RTM_GET and AIO are unverified / not transferable to 14.10.

## Gated roadmap

Each phase has exactly one pass artifact. A failed gate stops the next phase.

### P0 — Evidence freeze + claim registry
One row per claim: `claim | artifact/run ID | build | status (PROVEN/PARTIAL/DEAD/UNVERIFIED) | owner`.
- Quarantine unresolved rows; never delete them.
- Reconcile: C32 vs v317g 3-chain; K1-incomplete vs v327q; mmap477 label; SQ22/SQ24/SQ26.
- Define Oracle A, Track C, "mapping", "RED".
- Start P3 image acquisition in parallel (offline, no console).
- Pass: every active row has a source artifact and a truth grade; zero unexplained contradictions.

### P1 — Lock + run one external oracle
Pre-register before the run: syscall number, sink (pre-opened fd / file / host readback),
expected observable, firmware/build pin.
- Paired runs differing only in syscall/arg.
- Benign negative control + a known-dead-call control.
- Record beacon, timeline, crash time, mapping address.
- A beacon PC alone is not an oracle.
- Pass: differential external effect attributable to the chosen syscall. Not FIRE, no-NOPE, -1, TLS-only bytes, or the ~2s crash.
- Fail: do not start P2; fix the oracle design and retry within the boot budget.

### P1.5 — One-shot → repeatable bridge
N independent re-triggers/re-entries, one sigreturn each, distinct syscall per attempt, per-attempt logs.
- C32: no chaining.
- C36: RSP in a mapped stack or a crash-marker oracle.
- Pass: N independent single-shot executions with distinct external effects.

### P2 — K2 WebContent syscall matrix (oracle-gated)
Freeze the call list and schema before execution: `call/args/pre-state/expected observable/result class/repro count`.
- Result class: allowed / EPERM / ENOSYS / crash / UNKNOWN.
- Prefer safe or read-only variants.
- No risky setters (sysctl, SO_*, proc, kevent, MAP_FIXED) without a rollback plan.
- Pass: renderer-only matrix with provenance and categorical results; UNKNOWN where errno is unobservable.

### P3 — K3 candidate hunt (offline first)
- Build-matched plaintext 14.10 image + symbols + checksums.
- Diff 13.60; audit only P2-reachable handlers; rank candidates.
- Validate one at a time; read-only reachability first.
- Fallback if no image: exit as a hypothesis; do not promote 13.60/14.22 facts.
- Pass: one reachable defect producing a read or write of a chosen kernel address.

### P3B — Runtime kernel base / KASLR
- A leak or slide-independent addressing path that can target two kernel addresses.
- 17+ leak routes are dead, so this is an explicit gate, not an assumption.
- Pass: verified runtime base or fixed-address target. If none, K4 is unreachable.

### P4 — K4 supervisor R/W proof
- Primitive bridge: userland R/W → one supervisor R/W candidate.
- Designated writable scratch symbol: read original → write a known distinct value → independent readback → restore → verify restore.
- Negative controls: wrong value; unmapped kernel VA.
- Per-attempt re-exploit; panic/reboot recovery path.
- Pass: read/write two chosen supervisor addresses in different pages, with independent validation and verified restore. Only then: kernel R/W.

## Stop rules

- Oracle A RED 3× with 3 distinct mappings → stop renderer kernel work; pivot to Track C/offline.
- No categorical P1 oracle within the boot budget → P2 stays unstarted; never infer syscall success from timing.
- No plaintext 14.10 image → K3 stays a hypothesis; 13.60/14.22 diffs are not 14.10 facts.
- No runtime base or fixed-address target → K4 is unreachable.
- Never count FIRE, no-NOPE, -1, TLS-only bytes, or the ~2s crash as kernel R/W.

## Dossier edits made from this consensus

- Added the P0–P4 roadmap panel to the Kernel tab (05).
- Added K3B (runtime base) to the K0–K4 gate table; corrected K1/K1.5/K3/K4 states.
- Corrected the K1 oracle frame RIP from `T389+0x08` to the syscall at `T389+0x09`.
- Fixed stale "5 open questions (SQ27–SQ31)" text in the hero, latest-state card, and question rows.
- Demoted v317g chain card/task to CONTESTED / dead (C32).
- Fixed the duplicate `srop-chain` task id; multi-syscall task is now `blocked`.
- Downgraded community mmap477 / thr_create from PROVEN to LEAD / UNVERIFIED.
- SQ22/SQ24/SQ26 statuses corrected from `resolved` to `contested`/`answered` with evidence-safe resolution text.
- Removed the "GPU mmap = kernel VA leak" category error from SQ34/SQ38 wording.
- Added roadmap tasks and two neural-map nodes (P1 oracle, runtime kernel base).
