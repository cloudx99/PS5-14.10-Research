# Q200N Reconciled Spec — Frame/Layout Authority Resolution

**Date:** 2026-12-02  
**Status:** Research reconciliation only — **not console-tested**, **not implemented**  
**Inputs:** `Q200N_CONSENSUS.md`, `Q198E_CONSENSUS.md`, `Q200N_HANDOFF.md`, `HANDOFF_Q198d.md`  
**Authority rule:** For 156c mcontext field placement/gates, **Q198E_CONSENSUS.md wins** (it cites kernel disassembly + measured 156c positive control). For merged-boot sequencing/safety/oracle shape, **Q200N_CONSENSUS.md wins** where it does not contradict 156c layout.

---

## 1. Conflict Resolution

| # | Conflict | Q200N_HANDOFF | Q198E / Q200N_CONSENSUS | **Resolved** | Why |
|---|---|---|---|---|---|
| C1 | `rax` slot | `go+0x88 = 209` | Q198E: `+0x078 rax = 240` | **`GO+0x78 = syscall NR`** | Q198E maps 156c GPRs: `+0x48 rdi ... +0x78 rax ... +0xB8 r15`. `+0x88` is `rbp` in Q198E, not `rax`. |
| C2 | Syscall/oracle | `poll(NULL,0,10000)` NR 209, `rsp=0`, 10s sleep then crash | Q198E: `nanosleep` NR 240, `rdi=RFSP+0x700`, `rsp=RFSP+0x600`, 15s gap | **Primary: nanosleep NR 240 per Q198E.** | Q198E ratified 7/7 with 15s oracle. NR240 has caveat (Q8L "blocked" record) — keep fallback. |
| C3 | `rdi/rsi/rdx` for poll vs nanosleep | `rdi=0,rsi=0,rdx=10000` | `rdi=RFSP+0x700,rsi=0,rdx=0` | **Use nanosleep args** | Follows C2. Timespec at `RFSP+0x700 = {15,0}`. |
| C4 | `rsp` | `+0xF8 = 0` | `+0xF8 = RFSP+0x600` (mapped writable) | **`RFSP+0x600`** | `rsp=0` makes post-syscall fault uncontrolled; Q198E uses mapped stack. Measurement is delay, not landing. |
| C5 | `+0x2F0 fsbase` | Included in T4 frame write | Q198E table omits it; HANDOFF_Q198d listed as "safe field" | **Write `+0x2F0 = fsb` only after canary/readback confirms safe in this boot; treat as optional unless needed.** | Not a 156c mcontext gate field; it's outside `+0x40..+0x118` mcontext region. Writing it is plausible-safe per Q198d but not gate-required. Do not let it block frame. |
| C6 | T3 canary scope | `go+0x108` only | Q200N_CONSENSUS: `GO+0x00..+0x118, RFSP+0x600, RFSP+0x700` sweep | **Full pre-flight canary per Q200N_CONSENSUS + Q198E amendment 2, but do not write `+0x00/+0x08/+0x010..0x03F`.** | Q198E: canary-preflight every 156c offset. Q198d: 13 safe fields proven; 156c writes ~20. Canary means write/readback/restore or verify before fire, never clobber live JSC header. |
| C7 | T6 size | 64 bytes | Q200N_CONSENSUS: 32 bytes | **32 bytes default; 64 acceptable if budget allows.** | Minor. `.dynstr` head only needs magic bytes/strings; 32 is enough for initial check. |
| C8 | T2 `dynLen` | 456 bytes (`gotLo&0xFFF==0x1C8`) | `≤0x1000`, `[alignDown(gotLo,0x1000),gotLo)` | **Compute dynamically: `dynLen = gotLo - alignDown(gotLo,0x1000)`.** | 456 is an instance value; do not hardcode without verifying `gotLo` in-boot. |
| C9 | NR240 oracle caveat | Not mentioned | Q198E caveat 2/3: NR240 never observed sleeping from gate-passing frame; Q8L records NR240 "blocked" | **Keep caveat explicit. 17.5s is strong signal, not absolute proof.** | If 2.4s, ambiguous between frame reject and NR240 blocked — branch to T422/poll fallback per plan. |
| C10 | "Poll" naming in T4 | poll frame | nanosleep frame | **Do not call it poll frame unless using poll fallback.** | Naming confusion caused C1-C4. |

---

## 2. Resolved 156c Frame (Q198E Authority)

`GO = 0x10004f8d68`. `mcontext = GO + 0x40`. Offsets below are **from GO**.  
**Never write:** `GO+0x00`, `GO+0x08`, `GO+0x10..GO+0x3F`.

| GO off | mctx off | Field | Value | Gate/Note |
|---:|---:|---|---|---|
| +0x48 | +0x08 | `rdi` | `RFSP+0x700` | nanosleep arg1: `&timespec` |
| +0x50 | +0x10 | `rsi` | `0` | rem = NULL |
| +0x58 | +0x18 | `rdx` | `0` | |
| +0x60 | +0x20 | `rcx` | `0` | |
| +0x68 | +0x28 | `r8`  | `0` | |
| +0x70 | +0x30 | `r9`  | `0` | |
| +0x78 | +0x38 | `rax` | `240` | **nanosleep** (caveat: Q8L "blocked" record) |
| +0x80 | +0x40 | `rbx` | `0` | |
| +0x88 | +0x48 | `rbp` | `0` | |
| +0x90 | +0x50 | `r10` | `0` | |
| +0x98 | +0x58 | `r11` | `0` | installer never reads |
| +0xA0 | +0x60 | `r12` | `0` | |
| +0xA8 | +0x68 | `r13` | `0` | |
| +0xB0 | +0x70 | `r14` | `0` | |
| +0xB8 | +0x78 | `r15` | `0` | |
| +0xC0 | +0x80 | `cs`  | `0x43` | 156c CS slot |
| +0xC8 | +0x88 | —     | `0` | unused |
| +0xD0 | +0x90 | `flags` | `0` | **gate: must be <= 7** |
| +0xD8 | +0x98 | —     | `0` | unused |
| +0xE0 | +0xA0 | `rip` | `T389+0x08` | `syscall;jb cerror;ret` gate |
| +0xE8 | +0xA8 | CS2   | `0x43` | kernel never loads |
| +0xF0 | +0xB0 | rflags src | `0x202` | masked by `0x254dd5` |
| +0xF8 | +0xB8 | `rsp` | `RFSP+0x600` | mapped writable |
| +0x100 | +0xC0 | `ss` | `0x3B` | RPL 3 |
| +0x108 | +0xC8 | `magic` | `0x480` | **gate: exact** |
| +0x110 | +0xD0 | `type` | `0x10000` | **gate** |
| +0x118 | +0xD8 | subtype | `0` | only if type==0x10002 |

**Timespec** at `RFSP+0x700`: write `tv_sec = 15`, `tv_nsec = 0` (8 bytes each, little-endian). Verify readable/writable in same boot before T5.

**Optional/canary-gated:** `GO+0x2F0 = fsb` (renderer fsbase). Only if canary confirms safe; not required by 156c gates.

---

## 3. Resolved T0-T6 Merged Boot

One boot, one 30s window, single pass. **Pre-allocate all buffers and hold strong refs before any read.** Zero allocations from T4 onward.

| Tick | Action | Address/Range | Size | Pass | Fail |
|---|---|---|---:|---|---|
| **T0** | Emit `PRE` marker with `t=0`, key addrs in hi:lo, fsync | — | — | continue | no T0 = trigger missed (41% tax) |
| **T1** | Control read sentinel | `gBase - 0x3D6FDB` | 32 | expect `"following-sibling"` bytes/pattern as prior probes; `OK` | stale/unexpected => **abort, do not fire** |
| **T2** | `.dynamic` confined read | `[alignDown(gotLo,0x1000), gotLo)`, `gotLo=gBase-0x1960` | `dynLen` | parse DT chain | log raw, **do not widen**, **never block fire** |
| **T3** | Canary/pre-flight | 156c offsets to be written + `RFSP+0x600`, `RFSP+0x700`; readback; verify JS breathing | sweep | all canaries OK | mismatch/crash signal => **abort** |
| **T4** | Write 156c frame | GO offsets per §2 + timespec at `RFSP+0x700` | frame | frame written | — |
| **T5** | Fire | `w6(ne+0x28, T374); za2.push(1)` | — | dispatch | — |
| **T6** | `.dynstr` head (conditional) | `DT_STRTAB` from T2 | 32 | log hex/ascii | only if T2 hit **and** T5 red |

### T2 Matcher (from Q200N_CONSENSUS, kept)
- Walk 8-aligned/16-byte `Elf64_Dyn` candidates; accept chain with **>=6 consecutive** known tags from `{1,3,4,5,6,7,8,9,10,11,12,13,15,16,20,23,25,26,0x6ffffef5}`.
- `DT_NULL` present within final 64 bytes of scanned window (or chain terminator found).
- `DT_SYMTAB(6)` and `DT_STRTAB(5)` both present.
- Both pointers canonical and within `±64MB` of `gBase` (relational sanity, not identity proof).
- If `DT_SYMENT(11)` present, must equal `24`. If `DT_STRSZ(10)` present, `0 < it < 0x40000`.
- **T2 miss never blocks T5.**

### Logging
Emit `PRE`/`OK`/`ERR` around T1,T2,T3,T5,T6 with address hi:lo. `fsync` after T2 and T3 before T4. Re-read T1 sentinel after any non-OK read before deciding to continue.

---

## 4. Oracle & Branching

| Observation | Meaning | Confidence note |
|---|---|---|
| `FIRING -> BOOT ≈ 17.5s` | Frame likely **accepted**; nanosleep(15s) observed; register control plausible | Strong signal, not absolute proof (NR240 caveat) |
| `FIRING -> BOOT ≈ 2.4s` | Frame **rejected** / EINVAL path / process alive | Also ambiguous with NR240-blocked hypothesis; do not overclaim |
| `T5:RED` beacon, quick boot | Dispatch/sigreturn path did not behave as accepted frame | Investigate T374 identity/wrapper |

### Outcome Matrix

| T2 | T5/oracle | Next |
|---|---|---|
| hit | green (~17.5s) | Symbols + likely reg control. Boot 2: `kill(-1,SIGSTOP)` NR37 `rdi=-1,rsi=17` for categorical cross-process proof, or `_longjmp` pivot; budget power cycle. |
| hit | red (~2.4s) | Symbols known, frame rejected. Boot 2: dispatch `T422` directly with identical 156c frame; if still red, audit T374 identity/wrapper and NR240 caveat. |
| miss | green | Frame likely accepted; defer symbols to post-takeover reads. |
| miss | red | Widen `.dynamic` search carefully (still within gotLo page first), try `T422` direct, then poll fallback only with independent validation. |

**Boot 2 rule:** `mincore` only post-green, never as pre-frame oracle.

---

## 5. Poll Fallback (only if NR240 ambiguity remains)

If Boot A gives ~2.4s and NR240-blocked cannot be excluded, a poll fallback may be used **with Q198E layout**, not Q200N handoff layout:

- `rax @ GO+0x78 = 209` (poll), `rdi=0`, `rsi=0`, `rdx=10000` (ms), `r10=0`.
- Keep `rip=T389+0x08`, `rsp=RFSP+0x600`, all gates same.
- Caveat: earlier `poll(nfds=0)` behavior was reported ambiguous/immediate in some contexts; treat as fallback experiment, not primary oracle.

**Do not use `rsp=0` fallback.** It destroys post-syscall observability and adds avoidable fault mode.

---

## 6. Implementation Checklist (for `walk0.html`)

- [ ] Read current `walk0.html` Q200N/Q198e area; do not overwrite unrelated probes.
- [ ] Preallocate: beacon buffers, T1/T2/T6 read buffers, frame scratch, timespec, refs array.
- [ ] Compute `gotLo=gBase-0x1960n/number`, `dynBase=alignDown(gotLo,0x1000)`, `dynLen=gotLo-dynBase`.
- [ ] T0 PRE marker includes addrs hi:lo: `gBase, gotLo, dynBase, GO, RFSP, ne, T374, T389, gate`.
- [ ] T1 sentinel read + verify; abort on mismatch.
- [ ] T2 confined read only; parse DT; no widening; fsync.
- [ ] T3 canary: write/readback/restore or verify-safe for all planned 156c offsets and RFSP+0x600/700; no `+0x00/+0x08/+0x10..+0x3F`.
- [ ] T4 write exact Q198E frame; write timespec `{15,0}`; optional `+0x2F0` only if canary-gated.
- [ ] Zero allocs after T4 starts; no new objects/strings/arrays.
- [ ] T5: `w6(ne+0x28, T374); za2.push(1)` as last actions.
- [ ] T6 conditional on T2 hit and red/oracle branch where process still alive.
- [ ] All beacons durable/batched safely; do not claim green without ~17.5s observation.

---

## 7. Hard Constraints / Dead Ends (do not revisit)

- No W^X violation, no `mprotect`, no JIT-as-RWX assumption.
- No backward rodata->`.dynstr` scan across XOM `.text`.
- No `DT_PLTGOT ≈ gBase` as primary key; no `min(GOT)&~0xFFF==ELF` as BIND_NOW-safe proof.
- No `base = slot-r_offset`; `R_X86_64_RELATIVE` is `slot-r_addend` and needs `.dynamic`.
- No `mincore` pre-frame.
- No frame writes to `jR+0x4000`.
- `kill(-1,SIGSTOP)` can freeze console; budget power cycle.
- Userland dispatch acceptance != kernel R/W != sandbox escape != full jailbreak.

---

## 8. Current Confidence (planning priors, not measurements)

| Milestone | Prior | Evidence |
|---|---:|---|
| Q200N frame/spec reconciled on paper | 95% | This doc resolves known conflicts; still needs review against live `walk0.html` |
| T2 `.dynamic` confined read safe | 85% | Page confinement argument strong; implementation bugs still possible |
| Boot A green (~17.5s) on valid 156c | 60% | Q198E panel median; NR240 caveat unresolved |
| Userland code exec within 6 cycles | 30% | Planning prior from Q200N consensus |
| Full jailbreak over 20 boots | ~6% | Planning prior; no kernel R/W/sandbox escape primitive |

```
┌─ Q200N RECONCILED SPEC ───────────────────────────────────────────────┐
│ Frame authority     Q198E 156c (layout/gates)              [LOCKED]   │
│ Boot sequencing     Q200N merged T0-T6                     [LOCKED]   │
│ rax slot            GO+0x78 (NOT +0x88)                    [FIXED]    │
│ Primary syscall     nanosleep NR240, 15s, rsp=RFSP+0x600   [FIXED]    │
│ NR240 caveat        Q8L "blocked" record                   [OPEN]     │
│ T374 identity       raw 422 vs wrapper                     [OPEN]     │
│ .dynamic anchor     gotLo=gBase-0x1960, confined page      [READY]    │
│ Implementation      walk0.html T0-T6                       [PENDING]  │
│ Console test        awaiting user go-ahead                 [BLOCKED]  │
│ Kernel R/W          no proven primitive                    [0%]       │
│ Full jailbreak      no proven chain                        [0%]       │
└───────────────────────────────────────────────────────────────────────┘
```