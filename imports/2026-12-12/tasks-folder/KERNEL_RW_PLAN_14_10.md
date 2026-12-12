# PS5 14.10 — Kernel R/W Plan

**Status:** Research plan. Kernel R/W is **not achieved**.
**Target:** PS5 14.10, `10.99.99.73`.
**Scope:** A falsifiable plan to reach a proven kernel read/write primitive, with subagent verification at every gate.
**Console tests in this document:** None.

---

## 0. Truth gate

**No one has produced a supervisor-range read or write on this 14.10 console.**

The plan may promise:

- a verified userland position,
- a measured renderer syscall surface,
- a set of closed or open kernel candidates,
- categorical pass/fail artifacts for each experiment.

The plan may **not** promise:

- that a kernel bug exists on 14.10,
- that a known route will work,
- that kernel R/W will be reached in a fixed number of boots,
- a likelihood, deadline, or success percentage for K3/K4.

Planning priors remain priors, not measurements:

- full jailbreak: ~6% over 20 boots,
- userland code execution: ~30% within 6 cycles.

### 0.1 Definition of success

Kernel R/W is proven only when all three are true:

1. **Read:** at least 8 bytes are read from a chosen supervisor virtual address, and the value is validated against independent known data.
2. **Write:** at least 8 bytes are written to a chosen supervisor virtual address, read back, and restored without a crash.
3. **Control:** the same primitive works on at least two different kernel addresses, not one hard-coded side effect.

The following do **not** count:

- a userland `-1`/`EFAULT`,
- a crash at a kernel address,
- a timing difference,
- a kernel image base recovered by a fault oracle,
- a userland arbitrary R/W primitive,
- a controlled syscall dispatch that only reaches an allowed handler.

---

## 1. Current position

### 1.1 What is proven

| Capability | Status |
|---|---|
| Guide/browser unsigned JS | Proven |
| Lua loader userland code execution | Proven, separate process |
| FontFace UAF userland arbitrary R/W | Proven |
| Renderer controlled syscall dispatch | **Partial**; register install unproven |
| Kernel image base by fault oracle | Proven per boot |
| Kernel R/W | **Not proven** |

### 1.2 What is closed or dormant

Do not spend console boots on these unless a new artifact reopens them:

- public FreeBSD/PS5 CVEs that provide kernel R/W, except the explicitly retained Track C candidates;
- AIO / Prolapse kernel stage;
- AF_ROUTE / RTM_GET KASLR leak;
- W^X / `mprotect`→RWX / JIT shellcode;
- 17+ syscall-side KASLR techniques;
- copy-out class as a proven arbitrary-read route; residual offline candidates are K3A hypotheses only;
- blockpool R1 without a new type-0xb producer;
- poll/close UAF without a same-sub-zone reclaim source: confirmed but not exploitable, dormant;
- `IPV6_2292PKTOPTIONS` Prolapse leak: feature-blocked on 14.10;
- `PKTINFO`/`IPV6_PKTINFO` proper-spray retest: measured negative under `INP_WLOCK`; at most one queued retest, not a primary route;
- Sony 601/622/532/637/643 as write primitives;
- device ioctl sweep;
- timing-only oracles;
- GOT-index = syscall-number.

### 1.3 The actual gap

The kernel image base is known. The missing piece is **content access**:

- a kernel read primitive,
- then a kernel write primitive,
- then stabilization.

No current route supplies that primitive.

---

## 2. Strategy: three tracks

### Track A — Primary: browser → verified dispatch → WebProcess kernel surface

This is the strongest available route, but it is not fully proven: userland R/W is proven; dispatch/argument control is partial; K1 is incomplete; the kernel surface is untested.

The kernel half is genuinely untested: the WebProcess syscall and capability surface has never been enumerated. The loader's surface has been enumerated and swept, but residual measurement-only candidates remain in the candidate register; the renderer's surface is not enumerated.

### Track B — Offline: obtain or derive a 14.10 kernel image

This is the highest-leverage non-console work. It should run from K0 in parallel with the browser work. A plaintext 14.10 kernel image plus symbol map would let us:

- resolve 14.10 handler RVAs,
- diff against 13.60,
- audit reachable handlers for memory-safety defects,
- stop treating 13.60 behavior as 14.10 truth.

The 13.60 image is a partial structural proxy, not a 14.10 stand-in:

- no ELF header,
- no `.rodata`/strings,
- data gap `0xCC0000–0x1000000`,
- `0xE6E5C0` bytes versus the much larger mapped 14.10 image,
- 14.10 sysent RVA unproven.

### Track C — Backup: socket-layer races from loader/game context

Low odds, cheap to test:

- `SO_SNDBUF` resize TOCTOU: untested open candidate; reachability and lock status unknown;
- `PKTINFO` proper-spray retest: measured negative; one queued retest only;
- poll/close: confirmed UAF, but reclaim is blocked by zone isolation; reopen only if a same-sub-zone reclaim source is identified.

This track is a backup, not the main plan.

### Track D — Closed

Everything in §1.2.

---

## 3. Stage K0 — Evidence freeze and baseline

**Goal:** Make the plan falsifiable before spending boots.

### Actions

1. Freeze authority:
   - `Q202_BRIEFING2_CONSENSUS.md`
   - `Q198E_CONSENSUS.md`
   - `Q200N_RECONCILED_SPEC.md`
   - `Q200N_DYNAMIC_FIX.md`
   - `MASTER_ALL_FINDINGS_STAGES_NEXT.md`
   - **Precedence:** `Q200N_DYNAMIC_FIX.md` / `Q200N_RECONCILED_SPEC.md` govern the zero-tag fire decision. The MASTER Boot-1/Stage-2 zero-tag stop is superseded for that decision.
2. Build one evidence table with columns:
   - claim,
   - source,
   - console artifact,
   - verdict: proven / partial / unproven / dead.
3. Confirm no active plan uses a withdrawn claim:
   - att=133/134 dispatch proof,
   - `0x1000300000` as VM,
   - GOT-index = syscall-number,
   - `T422 = T389 + delta`,
   - mprotect→RWX,
   - timing-only success.
4. Start K3A.1/K3A.2 offline in parallel; they cost no boots.

### Pass

- Evidence table exists.
- Every planned experiment has a categorical pass/fail.
- No experiment depends on a withdrawn claim.

### Fail

- The plan cannot name the artifact that would prove or disprove the experiment.

---

## 4. Stage K1 — Finish the renderer dispatch proof

**Goal:** Prove the 156c frame installs registers and reaches a known syscall stub from the renderer.

This is the prerequisite for any renderer-side kernel hunt. Without it, every later kernel probe is ambiguous.

### K1.1 Instrumentation (A2)

Implement in `walk0.html`:

- unique attempt ID on every beacon;
- explicit `T0:PRE`, `FIRING`, `T1`, `T2`, `T3`, `T4:ALIVE`;
- preallocate beacon/read/frame buffers and refs before any read;
- `T0:PRE` with hi:lo addresses;
- per-attempt fault attribution: GOT slot, frame address, preflight result;
- heartbeats before and after destructive writes;
- `fsync` after T2/T3;
- categorical crash markers: RIP, RSP, `GO+0x210`, canaries;
- no timing-only scoring.

**Pass:** one boot produces a parseable timeline naming the exact failure stage.

### K1.2 Dynamic symbol resolution (A3)

Implement:

- primary anchor: `GOT[0] -> &_DYNAMIC`;
- validate candidate alignment and canonical form;
- bound the candidate to `gBase ±0x20000`;
- require a `DT_NULL` terminator;
- require `DT_STRSZ` nonzero and `<0x10000` (or documented `<0x40000`);
- require `DT_SYMENT == 24`;
- require printable ASCII at `DT_STRTAB`;
- parse `.dynsym` / `.dynstr` from that anchor;
- fallback anchors: readable-floor guard, bounded secondary backward walk at `gBase` (cap `0x10000`), then `link_map->l_ld`;
- assert `close == T389` (NR 6);
- keep 417 (`sigreturn`) separate from the installer family 422/423/430;
- identify 422/423/430 by symbol/address/RVA `0xa0ac60`, never NR-delta math;
- resolve T374 behaviorally;
- if tags are zero, emit `T2:MISS` with raw dumps and continue; T2 is a bonus, not a gate. `Q200N_DYNAMIC_FIX` / `Q200N_RECONCILED_SPEC` govern this decision; the MASTER Boot-1/Stage-2 zero-tag stop is superseded for the fire decision.

**Pass:** nonzero `DT_STRTAB(5)` and `DT_SYMTAB(6)`, `close` resolves to the expected stub, and the candidate passes the alignment/bounds/terminator checks.

**Miss:** `T2:MISS` is logged, symbols are deferred, and T3/T4/T5 continue. A miss must never block the 156c frame fire.

### K1.3 Canary preflight (A4)

Check before firing:

- every 156c offset that will be written is readable/writable;
- `GO+0x108` readable and holds the expected live pointer before overwrite;
- `RFSP+0x600` and `RFSP+0x700` readable/writable;
- `GO+0x40` frame region writable;
- `GO+0x210` untouched sentinel;
- timespec area `RFSP+0x700` content matches the chosen oracle.

**Pass:** all canaries logged and sane; no frame write to `GO+0x00..0x3F`, no write to `jR+0x4000`.

### K1.4 Register-install and dispatch oracles (A5)

Separate the two roles:

- **dispatch path:** the setcontext installer (`base+0xa0ac60`, source `MCONTEXT_INSTALL_14_10.md`) or a verified mapped dispatch stub;
- **frame RIP:** the syscall stub `T389+0x08`.

Frame completeness:

- 156c mcontext at `GO+0x40`;
- `rax=6` (`close`);
- `rdi=999` (nonexistent fd);
- `rsi`/`rdx` as required by the handler;
- `magic +0x108=0x480`;
- `flags +0xD0=0`;
- `type +0x110=0x10000`;
- `rfl +0xF0=0x202`;
- `ss +0x100=0x3B`;
- `[RSP]` is either the crash marker or a return-safe landing address.

#### Oracle A — crash-attributed register install

- `[RSP]=0xDEAD0001`.
- Expected: syscall entry executes, then `ret` faults at `0xDEAD0001` with RSP `RFSP+0x608`.
- This is a **categorical crash marker**, not a clean return. It may reboot.
- It proves frame/register/syscall-entry reachability only if the fault address and register state match.
- It does **not** prove a clean syscall return, `cerror`, or dispatch acceptance.

#### Oracle B — return-safe dispatch acceptance

- `[RSP]` points to a pre-mapped executable landing stub that records `rax`/`rdx` and parks.
- Expected: `close(999)` returns `-1`, `cerror` survives, and the landing stub emits a beacon.
- This is the only oracle that can claim controlled syscall dispatch.
- If no safe landing stub exists, claim only Oracle A.

**GREEN:** a categorical artifact attributable to the frame, matching the chosen oracle.

**RED:** immediate crash/reboot with no matching artifact. RED is ambiguous: frame rejected, wrong dispatch/identity, or blocked NR/path. Record RIP/RSP and all beacons; do not claim frame-write failure from RED alone.

### K1.5 Controlled syscall dispatch

Only after Oracle B is GREEN:

- repeat with `getpid(20)` and `close(6)`;
- use the same return-safe landing mechanism;
- compare categorical artifacts, not timing;
- confirm one frame primitive can reach at least two distinct syscalls.

**Pass:** two distinct syscalls, two distinct categorical artifacts.

### K1 stop rule

If Oracle A is RED three times with three different dispatch mappings, stop renderer kernel work and pivot to Track C/offline. This is an operational heuristic, not evidence. Keep categorical fault attribution and distinguish dispatch-entry mapping from frame RIP.

---

## 5. Stage K2 — Enumerate the renderer/WebProcess kernel surface

**Goal:** Replace assumptions with a measured syscall and capability matrix for the renderer.

This stage has never been done. The loader matrix is not the renderer matrix.

### K2.1 Build a safe call harness

- one syscall per attempt or small batch;
- `SIGSYS` ignored where the interface allows it; a kill under `SIG_IGN` means **fault**, not absence;
- all pointers mapped and sentinel-filled;
- no `kill(-1,SIGSTOP)`;
- no receive-only `kevent` with zero timespec;
- record return value, errno, buffer changes, crash RIP/RSP;
- explicit no-sweep list, because these are lethal or blocking:
  - 601 cmds `0x03`/`0x04` process-kill;
  - 622 `0x400-0x493` kills on successful `copyin`;
  - 631, 561, 573 nosys-kill;
  - 628 container `0xFFFFFFFF` panics the console;
  - 390 `kenv` blocks the loader forever.

### K2.2 Allowlist by side effect

Start from known results, but mark provenance and retest in renderer before trust:

- `getpid(20)`, `close(6)`, `close(999)` — renderer-proven;
- `fstat(189)` with a valid fd — loader-proven, retest;
- `getrlimit(194)` — loader-proven, retest;
- `kevent` with a valid kqueue — loader-proven, retest;
- `pipe(42)` — loader-proven, retest;
- `mmap(477)` with anonymous flags — loader-proven, retest;
- `mprotect(74)` on own mapped page — loader-proven, retest;
- `query_memory_protection(547)` on own mapping — loader-proven, retest;
- `sysconf`/`gettimeofday`/`clock_gettime` as safe controls.

**Pass:** a **renderer-only** matrix of reachable calls with categorical evidence and per-item provenance.

### K2.3 Kernel-VA argument probes

For each reachable handler that accepts a pointer/length:

- pass a known unmapped user VA first;
- pass a mapped user VA second;
- pass a kernel VA third;
- record `-1`/`EFAULT`/crash/other.

Do not re-run the closed paths:

- `547(kernel VA, out24)` returns `-1` on all tested kernel VAs;
- `mprotect(74, kernel VA, 0x1000, 3)` early-returns on kernel addresses;
- kernel-address-to-user-access-helper is closed.

New targets must be **unmeasured Sony handlers or unmeasured shapes** only, and results must be reported as a difference from the measured floor: in 532–676, every pointer-touching handler answered `EFAULT` for a supervisor pointer.

**Pass:** at least one unmeasured handler shows a categorical difference between a user VA and a kernel VA, or explicitly validates the address.

**Fail:** every handler returns the same `-1`/`EFAULT`; then the renderer surface has no kernel-VA oracle.

### K2.4 Sandbox boundary

Measure, do not assume:

- which syscalls the renderer can call;
- which file descriptors/objects it inherits;
- whether it can open sockets or device nodes;
- whether it can reach IPC services;
- whether `is_in_sandbox` (585) and `0x800D0219` behave differently from the loader. These are distinct mechanisms, not one flag.

**Pass:** a renderer capability matrix, even if restrictive.

**Fail:** no syscall dispatch; Track A stops and Track C becomes the active backup.

---

## 6. Stage K3 — Candidate discovery

**Goal:** Find one reachable kernel defect that can produce a read or write.

There are two parallel sub-tracks.

### K3A — Offline kernel image and static audit

#### K3A.1 Acquire a 14.10 image

Try, in order:

1. same-version PUP decryption path on a 14.10 console — **unproven hypothesis**, not a known step;
2. a plaintext kernel artifact from the scene/public source;
3. a live dump once a kernel read exists (catch-22; last resort);
4. 13.60 `kernel_text.bin` as a structural proxy only.

**Pass artifact:** for a file image, ELF/FreeBSD/x86-64 markers; for a live dump, x86-64 prologues and entropy ≈6.4–6.6 (not 7.999), plus a symbol map.

**Pass:** a plaintext 14.10 kernel image plus symbol map.

**Fail:** no image; static work remains 13.60-proxy.

#### K3A.2 13.60→14.10 transfer test

- resolve the 145 handler bins (532–676) `E9` targets against the 679-entry sysent table;
- build sysent→body map;
- sample handlers with measured 14.10 behavior:
  - 638 timezone read,
  - 661/668 ENOSYS,
  - 662 AIO gate;
- cite separate docs before adding 601/657/622/643;
- define the sample and threshold for “predictions match.”

**Pass:** all trampolines resolve or are documented absent; sampled 14.10 results match predictions within the defined threshold.

**Fail:** unexplained divergence; 13.60 is not a 14.10 stand-in.

#### K3A.3 Static audit targets

Audit only handlers reachable from the chosen context:

- open residuals: `0x2590b0` body, 639 `localtime`;
- unrun analyses: indirect dispatch, `td_retval` stores;
- unmeasured Sony handler shapes;
- VM/map handlers;
- thread/ucontext handlers;
- socket/sockopt handlers;
- IPC/service handlers.

Defect-only/future-firmware list, not reachable on 14.10: 640 table write, 634 ucontext, 638 `jbe`, `curthread+0x140` credential borrows (needs a kernel write; theoretical).

Look for:

- user-controlled length/index/destination;
- object lifetime/UAF;
- type confusion;
- integer truncation;
- signed index;
- unchecked copyin with a new shape; named residual copy-out only;
- race windows with a reachable second thread.

Constraints:

- a guarded CFI site admits only its own stub set (934/35/4 whitelists); CFI is not universal: 4,794/16,396 indirect call sites (29.2%) carry a local check;
- SMAP makes raw user-pointer derefs `#PF`;
- W^X forbids code injection.

Require **data-only, SMAP-safe** candidates.

**Pass without K3A.1:** a **testable hypothesis**, not a real 14.10 candidate.
**Pass with K3A.1:** a real candidate with a reachable handler and a controlled primitive.

**Fail:** no candidate; close.

### K3B — Dynamic candidate probes

Track C is independent of the browser dispatch. Run it when Track A stops at K2, or in parallel if a loader/game test slot is available.

Priority order:

1. **SO_SNDBUF resize TOCTOU** — untested open candidate; reachability and lock status unknown.
2. **PKTINFO proper-spray retest** — measured negative; one queued retest only, and only if a new artifact reopens the path.
3. **poll/close same-sub-zone reclaim** — confirmed UAF but not exploitable; reopen only if a same-sub-zone object is identified.
4. **Custom Sony handlers** — only shapes not already measured; no repeated six-zero sweeps.
5. **Device ioctl** — only if a new command class is identified from the kernel image; no more blind 32M-call sweeps.

**Pass:** categorical corruption/read/write side effect with a control.

**Fail:** 0/N powered run, or an artifact explained by allocator/precision noise.

### Candidate register

| Candidate | Status | First test |
|---|---|---|
| 604 `dl_get_metadata` identity gate | measurement only; not R/W | K2.4 credential-context oracle |
| 656 dynlib debug predicates | measurement only | K2.2 |
| 572 flag mask | measurement only | K2.2 |
| 639 `localtime_to_utc` | only live copy-out residual; bounded | static + one shape test |
| sysent tail 705/713/733 | unknown | static only |
| SO_SNDBUF TOCTOU | untested backup | K3B.1 |
| PKTINFO | measured negative | one retest only |
| poll/close | confirmed UAF, reclaim blocked | dormant |
| blockpool 653/654/655 | closed without new producer | no boot |

---

## 7. Stage K4 — Primitive engineering

**Goal:** Turn a candidate defect into a reproducible read, then write.

### K4.1 Kernel read

- aim the primitive at a chosen kernel VA;
- read a known kernel object/data;
- validate against independent known data:
  - timezone table via 638 as a known-read oracle, if the address is known;
  - a kernel string/data block verified from the 14.10 image;
  - a page-fault oracle to confirm mapped/unmapped status.
- repeat on a second address.

**Dependency:** K4.1 requires K3A.1 or another independent validator. Without it, read-validation is circular and cannot pass.

**Pass:** two different kernel VAs read with validated content.

### K4.2 Kernel write

- choose a non-destructive target:
  - a kernel object owned by our process,
  - a per-thread scratch field,
  - a designated data slot identified from the image.
- write a marker, read it back, restore the original.
- repeat on a second slot.

**Pass:** write/readback/restore on two kernel addresses without a crash.

### K4.3 Stabilization

- run the read/write sequence 10 times in one boot;
- no crash, no reboot, no stale-handle failure;
- log every attempt.

**Pass:** 10/10 categorical successes.

### K4.4 Boundary

If K4 passes, kernel R/W is proven. It is **not** sandbox escape, hypervisor bypass, or full jailbreak. Those remain separate gates.

---

## 8. Experiment queue

| # | Stage | Experiment | Pass | Fail / kill |
|---|---|---|---|---|
| 1 | K1.2 | `GOT[0] -> &_DYNAMIC`, parse tags | tags valid, `close` resolves, checks pass | `T2:MISS` logged; symbols deferred; fire continues |
| 2 | K1.3 | Canary preflight | all canaries sane; forbidden offsets untouched | any forbidden write → abort |
| 3 | K1.4A | Crash-attributed `close(999)` | fault at `0xDEAD0001`, RSP `RFSP+0x608`, matching beacons | 3 RED → pivot |
| 4 | K1.4B | Return-safe `close(999)` | `-1`, `cerror`, landing beacon, no reboot | no return-safe landing → claim only Oracle A |
| 5 | K1.5 | `getpid(20)` + `close(6)` | two distinct categorical artifacts | one syscall only → dispatch incomplete |
| 6 | K2.2 | Renderer allowlist | renderer-only matrix with provenance | no dispatch → pivot |
| 7 | K2.3 | Kernel-VA argument probes | categorical difference on unmeasured shape | all `-1`/`EFAULT` → no oracle |
| 8 | K3B.1 | SO_SNDBUF TOCTOU | categorical side effect with control | 0/N → close |
| 9 | K3B.2 | PKTINFO retest | categorical side effect, if reopened | 0/N → close |
| 10 | K3A.1 | 14.10 image acquisition | plaintext image + symbols | no image → proxy only |
| 11 | K3A.2 | 13.60 transfer test | predictions match threshold | divergence → stop proxy |
| 12 | K3A.3 | Reachable-handler audit | testable hypothesis; real candidate only with K3A.1 | none → close |
| 13 | K4.1 | Kernel read at two VAs | validated content; independent validator exists | crash/`-1`/circular → candidate invalid |
| 14 | K4.2 | Kernel write/readback/restore | two slots | crash/corruption → stop |
| 15 | K4.3 | 10× stabilization | 10/10 | any failure → not proven |

---

## 9. No-go criteria

Stop the plan if any of these hold:

1. K1 Oracle A fails three times with three different dispatch mappings, and Track C/offline produce no candidate; a Track A failure alone stops Track A, not the whole plan.
2. K2 finds no renderer syscall dispatch and Track C produces no candidate.
3. K3A.2 shows unexplained 13.60→14.10 divergence and no 14.10 image exists.
4. K3B produces 0/N on SO_SNDBUF and K3A.3 is empty; a Track C failure alone closes Track C, not the plan.
5. K3A.3 finds no reachable handler defect.
6. K4 cannot read two kernel VAs or write/restore two slots.
7. Any “success” is only a crash, timing change, or userland `-1`.

A stop is a result. It closes a route; it does not get reinterpreted.

---

## 10. Subagent verification protocol

Every stage must be verified by **seven agents with seven distinct models**.

### 10.1 Panel

| Agent | Model | Domain |
|---|---|---|
| A1 | `opencode/seaglass-alpha-free` | WebKit/entry/primitive |
| A2 | `opencode/hy4-flash-free` | Memory/GC/JSC |
| A3 | `opencode/iceman-free` | GOT/SROP/ucontext/threads |
| A4 | `opencode/flint-40b-free` | Sandbox/syscalls/IPC |
| A5 | `opencode/deepseek-v4.1-flash-free` | Kernel/CVE/AIO/HV |
| A6 | `opencode/nemotron-3.5-super-vl-free` | Probe/measurement/ops |
| A7 | `opencode/mimo-v2.6-flash-free` | Public/strategy/truth gate |

### 10.2 Rules

1. Each agent reads the stage document and the cited sources.
2. Each returns `CONFIRM`, `AMEND`, or `REJECT`.
3. Any `AMEND` must quote the exact line and corrected text.
4. Any `REJECT` blocks the stage until the defect is fixed and the rejecting agent reconfirms.
5. Any `AMEND` requires the revised text to go back to the amending agent for a re-vote; a `CONFIRM` from that agent is required before the stage advances.
6. If a panel model is unavailable, substitute a model from the same domain and record the substitution; a fallback quorum is seven confirmed agents, not seven silent timeouts.
7. A stage advances only on **7/7 CONFIRM**.
8. Console results are appended to `LOGBOOK.md` with artifact paths.
9. Every cited console capture must be graded `M` in `results/INDEX.md`; a `V` void capture is not evidence.
10. Any cited RVA/constant must be re-derived offline with a test before it is used in a console experiment.
11. No stage may claim kernel R/W from userland dispatch, a crash, or timing.

### 10.3 Required evidence table

For every stage:

| Claim | Source | Console artifact | Verdict |
|---|---|---|---|
| | | | |

`Verdict` is one of: proven, partial, unproven, dead.

---

## 11. Ops and safety

- PS5: `10.99.99.73`; PC: `10.99.99.78:443`.
- Beacon server needs a manual restart.
- Batch 8 entries per `sendBeacon`.
- Never write frames to `jR+0x4000`.
- `kill(-1,SIGSTOP)` may freeze the console; power cycle required.
- One UAF per reboot is the operational rule.
- Trigger rate ~41%; reboot ~2 min; user performs reboots manually.
- No automatic reboot; no `ps5upload` reboot.
- Use number-only arithmetic; avoid BigInt unless re-verified.
- No receive-only `kevent` with zero timespec.
- Any kernel write test must be non-destructive and restorable.

---

## 12. Best primary and backup

### Primary

**Browser → K1 dispatch → K2 renderer syscall surface → K3 candidate hunt.**

This is the strongest available route: userland R/W is proven, but K1 dispatch is not complete and the kernel surface is untested.

### Backup

**Socket layer: SO_SNDBUF TOCTOU first; PKTINFO one retest only.**

Low odds, cheap, and independent of the browser dispatch. Poll/close stays dormant unless a same-sub-zone reclaim source appears.

### Parallel offline

**Acquire a plaintext 14.10 kernel image and audit reachable handlers.**

Highest leverage, no console cost, and required for a real K4 validator.

### Closed

Everything in §1.2.

---

## 13. One-line answer

**The plan is a gated search, not a promise.** Finish the renderer dispatch proof, enumerate the untested WebProcess syscall surface, acquire a 14.10 kernel image for static audit, and keep exactly one socket-layer backup. Kernel R/W remains unproven until at least 8 bytes are read from two chosen supervisor VAs with independent validation, and at least 8 bytes are written, read back, and restored on two kernel addresses with categorical evidence.

```text
┌─────────────────────────────────────────────────┐
│ KERNEL R/W PLAN — PS5 14.10                     │
│ Primary: browser → K1 dispatch → WebProcess     │
│ Backup: SO_SNDBUF TOCTOU → one PKTINFO retest   │
│ Parallel: acquire 14.10 kernel image            │
│ Closed: public CVEs, AIO, copyout, blockpool,   │
│         poll/close, msfilter, device ioctl      │
│ Success: ≥8B read ×2 VAs, ≥8B write/restore ×2  │
│ Kernel R/W: NOT PROVEN                          │
│ Full JB: NOT PROVEN                             │
│ 100% claim: REJECTED                            │
│ Verification: 7 agents, 7/7 CONFIRM per stage   │
└─────────────────────────────────────────────────┘
```
