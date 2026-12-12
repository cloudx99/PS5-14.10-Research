# P0 Evidence Freeze + Claim Registry (PS5 14.10)

Date: 2026-12-10
Scope: WebKit 14.10 research toward kernel R/W. No sandbox-escape, persistence or full-jailbreak claim.
Truth gate: **kernel R/W NOT PROVEN · sandbox escape NOT PROVEN · full 14.10 jailbreak NOT PROVEN · zero supervisor R/W artifacts.**

Status legend

| Status | Meaning |
|---|---|
| PROVEN | Reproduced artifact(s) in this project, scope stated in the row. |
| PARTIAL | Some artifact exists, but the claim is narrower, contested, or not independently validated. |
| UNVERIFIED | No artifact in this project; hypothesis/formula/inference only. |
| DEAD | Tested and failed, or blocked by a standing constraint. Do not retry without new reopen evidence. |
| QUARANTINED | A lead that must not be used as proof; kept for the record. |
| BLOCKED | Cannot proceed without a missing external artifact (image, console log, etc.). |

---

## A. Userland primitives

| ID | Claim | Evidence / artifact | Build | Status | Owner / next check |
|---|---|---|---|---|---|
| A1 | FontFace UAF gives arbitrary userland R/W (`readQ`, `rdr`, `w6`, `wr6`) | Many beacon logs + LOGBOOK; current probes still use it | 14.10 | PROVEN (userland only) | master. Not a kernel primitive. |
| A2 | UAF trigger rate ~36-41% per boot; one UAF per reboot | Beacon logs | 14.10 | PARTIAL (observed range) | master. Measure again only if a test needs statistics. |
| A3 | JSType morph `d2+0x05 0x28 -> 0x1B` drives native dispatch | v312, v324R, v330k; LOGBOOK | 14.10 | PROVEN (morph dispatch exists) | master. Exact dispatch semantics per target remain separate. |
| A4 | Fake ExecBase `m_function` overwrite dispatches to the chosen target | 2026-12-10 arms: A (`GOT[388]`) returns, B (`0xdead0001`) faults, C (original) returns; R94/R97 A returns | 14.10 | PROVEN (userland dispatch-to-target control) | master. Scope: call returns/faults as the target dictates; target semantics unknown. |
| A5 | `GOT[388]` target identity / side effect | Returning oracle R114: target returns `-1` as a JS number | 14.10 | PARTIAL (returns; identity unknown) | Needs build-matched libkernel image or symbol map. |
| A6 | libkernel `.text` is XOM (userland code reads fault) | v134-v136; LOGBOOK | 14.10 | PROVEN (constraint) | Do not attempt stub-byte readback. |
| A7 | Stub-byte readback / disassembly from userland | Attempts faulted | 14.10 | DEAD | Offline image required. |

## B. SROP / frame

| ID | Claim | Evidence / artifact | Build | Status | Owner / next check |
|---|---|---|---|---|---|
| B1 | `T389` = `close`, NR 6, low12 `0xC10` | Multi-boot observations; boot count recorded inconsistently (16/16 vs "21 boots") | 14.10 | PARTIAL (identity agreed; count discrepancy noted) | master. Re-count from logs if needed. |
| B2 | `sigreturn stub = T389 + 0x19B0` | Formula `stub(N)=T389+(N-6)*16` only; no bytes | 14.10 | UNVERIFIED | Needs offline libkernel disassembly. |
| B3 | `poll stub = T389 + 0xCB0` | Same formula only | 14.10 | UNVERIFIED | Same. |
| B4 | `stub(N) = T389 + (N-6)*16` | Inference from stub spacing. 2026-12-10 returning oracle: `T389` (close) returned through `varr.pi`; `T389+0xE0` did not return | 14.10 | UNVERIFIED (not validated) | Oracle matrix arms `T+0x110/+0x120/+0x210` pending user run. |
| B5 | Syscall instruction at `T389+0x08` vs `T389+0x09` | Contradictory notes (K1 oracle correction says `+0x09`) | 14.10 | CONTESTED | Offline disassembly. |
| B6 | `T374` = `setcontext` | Behavioral context restore; raw vs wrapper open | 14.10 | PARTIAL | Offline symbol map. |
| B7 | `mc_len=0x480`, `mc_fpformat=0x10002` written and read back | v324X; A10/B40/R99-R107 readbacks | 14.10 | PROVEN (write/readback) | Kernel acceptance of these values UNVERIFIED. |
| B8 | Frame base is `SA+0x10` (A10) or `SA+0x40` (B40 / Q198E) | Both bases read back; both fast-restart; canary and poll runs non-discriminating | 14.10 | CONTESTED (neither proven) | Needs crash RIP or a new in-band oracle. |
| B9 | sigreturn consumes the written frame | No categorical artifact | 14.10 | UNVERIFIED | Crash RIP `0xdead0001` would settle it. |
| B10 | Register install from frame | No categorical artifact | 14.10 | UNVERIFIED | P1/P1.5 gate. |
| B11 | Single-shot SROP reaches kernel with one syscall (v327q) | Crash/no-return; no external oracle | 14.10 | PARTIAL | Register install and syscall identity unproven. |
| B12 | Poll timeout is a frame-consumption oracle | 2026-12-10 R104-R107: all arms ~0.8-1.1 s, no timeout tracking | 14.10 | DEAD | Do not retry as-is. |
| B13 | Canary crash RIP readback | No console crash log accessible to the user | 14.10 | BLOCKED | Needs console crash report/dump or a new in-band oracle. |

## C. Standing constraints

| ID | Claim | Evidence / artifact | Build | Status | Owner / next check |
|---|---|---|---|---|---|
| C1 | C32: one sigreturn per thread; chaining dead | v327s/v327t; LOGBOOK | 14.10 | PARTIAL (standing constraint) | Do not retry chained sigreturn. |
| C2 | C33: no return-to-JS / no return value / no errno oracle | v327z-d-f; LOGBOOK | 14.10 | PARTIAL (scope contested: morph path vs all dispatch; Q7B `-1` return unreconciled) | Reconcile offline before using as a universal claim. |
| C3 | C36: ~2 s post-syscall crash with heap RSP outside thread stack | LOGBOOK | 14.10 | PARTIAL | Stack-landing design is a P1 prerequisite. |
| C4 | `mprotect(PROT_EXEC)` denied | v324Y EPERM | 14.10 | PROVEN (denied) | DEAD for RWX route. |
| C5 | `socket`/AF_INET blocked in renderer | p-series sweeps | 14.10 | PROVEN (blocked) | Sockets live in NetworkProcess. |
| C6 | JIT / W^X / RWX shellcode | Multiple failures | 14.10 | DEAD | Do not retry. |
| C7 | 17+ kernel-pointer leak routes | KASLR deep dives | 14.10 | DEAD (for those routes) | P3B remains an explicit gate. |
| C8 | Kernel image base via fault-code oracle | Crash-behavior inference; no content | 14.10 | PARTIAL | Address estimate only; not K4-usable. |

## D. Kernel / jailbreak gates

| ID | Claim | Evidence / artifact | Build | Status | Owner / next check |
|---|---|---|---|---|---|
| D1 | Supervisor (kernel) read/write | None | - | NOT PROVEN | P4 gate. |
| D2 | Sandbox escape | None | - | NOT PROVEN | Separate gate. |
| D3 | Full 14.10 jailbreak / persistence | None | - | NOT PROVEN | Separate gate. |
| D4 | Known reachable 14.10 kernel defect | None | - | NONE KNOWN | P3 candidate hunt. |
| D5 | Build-matched plaintext 14.10 kernel image + symbols | 14.10 update PUP is now local at `F:\PS5UPDATE.PUP` (user-attested 14.10; encrypted SLB2/SELF, SHA-256 `c1738494...`). The extracted `kernel.bin` from the 14.10 PUP is opaque (7.999994 bits/byte, no ELF/FreeBSD magic) - inner protection unsolved. Only the 13.60 proxy dump is plaintext | - | BLOCKED | P3: needs inner-decryption or a live 14.10 kernel dump. |
| D6 | Runtime kernel base / slide-independent targeting for two addresses | AF_ROUTE RTM_GET leaked kernel text, kernel stack/direct-map pointers, canary and stack guard on our unit (2026-12-10, full 0x1c8 reply parsed); absolute base still needs 14.10 RVAs, and two-address targeting/write is not established | - | PARTIAL | P3B gate: derive RVAs offline. |
| D7 | Independent K4 validator | Not established | - | BLOCKED | Needs D5. |
| D8 | Renderer/WebProcess K2 syscall matrix | Not started | - | UNVERIFIED | Oracle-gated after P1. |

## E. Quarantined leads (must not be used as proof)

| ID | Lead | Why quarantined | Status |
|---|---|---|---|
| E1 | `mmap477` | Returns a user VA, not a kernel pointer; loader-proven at most; renderer claim has no artifact | QUARANTINED |
| E2 | `thr_create(430)` | Loader-context only; successful calls have panicked the console | QUARANTINED |
| E3 | `galberik` | Community bench 2026-12-09 (PR #350 sec 16.1): the galberik-userland chain completed stock on a second retail 14.10 unit; our unit not tested | QUARANTINED (cross-bench report only) |
| E4 | `RTM_GET` | REPRODUCED on our 14.10 unit 2026-12-10: AF_ROUTE RTA_AUTHOR layout 0x1f0/0x41 leaked kernel text pointers, lock class, canary and &__stack_chk_guard (read-only, 0x1c8 bytes, 2/2 successful chain runs) | PROVEN (read-only info leak; NOT kernel R/W) |
| E5 | AIO / `aio_*` | Dead or gated on 14.10 | QUARANTINED / DEAD |
| E6 | Prolapse | Needs renderer sandbox escape + kernel stage; patched in 14.20 | BLOCKED |
| E7 | Canvas UAF (CVE-2026-43720) | Live but info-leak blocked | LEAD |
| E8 | Relapse | 14.10 scope-leak route dead | DEAD |

## F. Timing / overclaim traps

| ID | Claim | Status | Rule |
|---|---|---|---|
| F1 | v330k ~32 s = SROP proof | DEAD | Timing-only; no external sink, no controls. |
| F2 | ~1.8-2 s fast restart = frame rejected | NOT A RESULT | Overloaded: dispatch, frame, stub, sandbox, C36, watchdog, **and OOM** (console error shows Out of Memory; v324Y recorded OOM ~2.17 s after GO). |
| F3 | `FIRE` / no `NOPE` = syscall success | NOT A RESULT | Needs categorical artifact. |
| F4 | Matching `RB-*` readbacks = execution | NOT A RESULT | Proves the write, not consumption. |
| F5 | `-1` / `EFAULT` / `EPERM` / `ENOSYS` = kernel proof | NOT A RESULT | No reliable errno oracle (C33). |

---

## G. Contradictions and dispositions

| # | Contradiction | Disposition |
|---|---|---|
| G1 | `T389` boot count: 16/16 vs "21 boots" | Not material: both agree on close/NR6 and low12 `0xC10`. Recorded as "multi-boot; count discrepancy". Re-count from logs if needed. |
| G2 | Frame base `SA+0x10` vs `SA+0x40` | UNRESOLVED. Both bases read back; every test so far is non-discriminating. Neither is marked correct. |
| G3 | Syscall instruction `T389+0x08` vs `+0x09` | UNRESOLVED. Offline image needed. |
| G4 | C33 scope (morph path vs all dispatch); Q7B `-1` return counterexample | UNRESOLVED. C33 kept as PARTIAL, not universal. |
| G5 | "Kernel base known per boot" vs "17+ leak routes dead" | Fault-oracle base is an address estimate without content; the leak-route finding is separate. Marked PARTIAL, not K4-usable. |
| G6 | v327q "syscall reached kernel" vs "register install unproven" | PARTIAL: entry evidence only; register install stays UNPROVEN. |
| G7 | v317g 3-syscall chain vs C32 | v317g is CONTESTED/DEAD under C32; do not use as proof. |
| G8 | v330k ~32 s vs poll differential (2026-12-10, all ~1 s) | 32 s is not reproducible as a timeout effect; v330k stays DEAD as proof. |
| G9 | `wr6` "zeros high bytes" vs "leaves bytes 6-7" | Correction: `wr6` writes six bytes and leaves bytes 6-7. Pre-zero them explicitly. |
| G10 | `readQ` as full QWORD readback | PARTIAL: 48-bit combine; not a full uncorrupted QWORD readback. |
| G11 | OOM vs canary fault after `FIRE` | UNRESOLVED: the console reports Out of Memory; a canary fault and an OOM kill are indistinguishable from beacons alone. No frame-consumption claim until separated. |
| G12 | K2 calibration drift (`tableOff=0x33a0`, dash hit +1) | OPEN: the +1 object fails `EARLY_PLAN_GEOMETRY_DRIFT` (different winner/table/wrapper), so it is not the target; drift patches reverted to stock. Retry until a good heap layout (`0x35d0`/`0x36c0` seen working). |

---

## H. P0 pass checklist

- [x] One row per claim with artifact/run ID or explicit "none".
- [x] Truth grade per row.
- [x] Contradictions listed with disposition (resolved or explicitly unresolved).
- [x] Quarantined leads kept, not deleted.
- [x] No active plan uses a withdrawn claim (GOT-index = syscall number; `T422 = T389 + delta`; `0x1000300000` as VM; timing-only success).
- [x] Every unresolved contradiction (G2, G3, G4) accepted as explicit open blockers: G2 needs a discriminating frame oracle, G3 needs offline libkernel disassembly, G4 needs an offline image or a counterexample run. None can be closed from the current artifacts.
- [x] Oracle A / Track C / "mapping" / "RED" definitions locked into the plan (Section I).

P0 pass (conditional): every active row has a source artifact or an explicit "none", a truth grade, and the Oracle A / Track C / mapping / RED definitions are locked (Section I). G2/G3/G4 are accepted open blockers that require new artifacts (offline 14.10 image or console crash RIP). No console test is part of P0.

---

## I. Oracle and track definitions (P0 lock)

These definitions are fixed so later PASS/RED claims cannot drift.

- **Oracle A** - the primary renderer oracle for a controlled syscall's *external* effect. It is categorical, not timing: a pre-registered sink (pre-opened fd / host-visible file / server-side readback) must show a differential effect that appears only in the chosen-syscall run, with a paired run differing only in the syscall or argument, a benign negative control, a known-dead-call control, and a no-trigger control. `FIRE`, no-`NOPE`, `-1`, `EFAULT`, `EPERM`, `ENOSYS`, matching `RB-*` readbacks, a beacon PC, or the ~2 s crash are **not** Oracle A output.
- **RED** - a run that crashes/reboots with no matching artifact for the pre-registered signal. RED is *ambiguous by definition*: it cannot distinguish frame rejection, wrong dispatch/identity, blocked syscall, bad stub, or C36. A RED result counts toward the stop rule only when it occurs three times with three distinct mappings.
- **Mapping** - the per-boot address layout actually used by a run, identified by its beacons (`SA`, `VT`, `T/T389`, `R3`, `D2P`, `D2E`, frame base). "Three distinct mappings" means three different per-boot address sets, not three repeats of the same layout.
- **Track C** - the non-renderer / kernel-static track: verififed 14.10 image and symbols, sysent and handler audit, reachable-defect candidates, runtime base/KASLR work, and supervisor R/W validation. It runs in parallel and becomes the primary track when the renderer track hits its stop rule.

Stop rules (restated): Oracle A RED 3x with 3 distinct mappings -> stop renderer kernel work, pivot to Track C/offline. No categorical P1 oracle within the boot budget -> P2 stays unstarted. No plaintext 14.10 image -> K3 stays a hypothesis. No runtime base/fixed target -> K4 unreachable.
