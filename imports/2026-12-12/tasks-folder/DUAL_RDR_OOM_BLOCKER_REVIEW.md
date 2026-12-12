# DUAL-RDR OOM BLOCKER — 7-Agent Review

**Document reviewed:** `DUAL_RDR_OOM_BLOCKER.md`
**Date:** 2026-12-05
**Console tests:** None. Research-only review.
**Vote:** **0 CONFIRM / 6 AMEND / 1 REJECT**

The `REJECT` is of the document's recommended **frame-fire path** (`trust T389+0x08 and fire D+F`). It is not a rejection of using the document as the basis for one **diagnostic-only** boot.

---

## 1. Panel

| Agent | Model | Domain | Verdict |
|---|---|---|---|
| A1 | `opencode/seaglass-alpha-free` | JSC/OOM mechanism, callback bytecode, scope pinning | **AMEND** |
| A2 | `opencode/hy4-flash-free` | `rdr`/`varr`/`h0` mechanics, frame writes | **AMEND** |
| A3 | `opencode/iceman-free` | T389 identity, `+0x08`, frame/oracle correctness | **AMEND** |
| A4 | `opencode/flint-40b-free` | Probe statistics, OOM artifacts, ops | **AMEND** |
| A5 | `opencode/deepseek-v4.1-flash-free` | Options A–F, one-rdr designs | **AMEND** |
| A6 | `opencode/nemotron-3.5-super-vl-free` | Recommendation safety, K1 gates | **REJECT** |
| A7 | `opencode/mimo-v2.6-flash-free` | Whole-document truth gate | **AMEND** |

---

## 2. Strongest claim

**T389's low 12 bits are `0xC10`.**

The document cites four boots. The corpus adds three more across two probe families:

- `0x8063fec10`
- `0x813d7ec10`
- `0x81f046c10`

That is **7/7 consistent** so far. The claim is well supported as an observation. It is still not a proof of the full address or of the close-stub identity.

---

## 3. Weakest claim

**The JSC/OOM causal model is unmeasured.**

The document's explanation depends on:

- a `~100–150` character lazy-compilation threshold,
- inline RX restoring varr metadata,
- the second `rdr` being inherently fatal,
- `wr6`/`rdV` allocating enough heap to trigger the watchdog,
- the `+10 ms` callback having room for exactly one cycle.

None of these has a heap measurement, GC log, or per-phase beacon. The table also confounds callback length, inline RX, second `rdr`, nested timers, and extra beacons.

The observations are useful. The mechanism is a hypothesis.

---

## 4. Major factual corrections

### 4.1 `T389+0x08` is not ENDBR64

The document assumes `close()` starts with ENDBR64 and the syscall entry is at `+0x08`.

The corpus describes a 13-byte FreeBSD `RSYSCALL` stub:

```text
mov r10, rcx      ; 3 bytes
mov eax, 6        ; 5 bytes
syscall           ; at +0x08
jb cerror         ; at +0x0A
ret               ; at +0x0C
```

So `+0x08` is likely the correct syscall instruction, but the ENDBR64 rationale is wrong. The prologue is not an ENDBR64 prologue.

**Caveat:** the corpus contains a direct `+0x05` vs `+0x08` conflict for RSYSCALL-shaped stubs (`GOT_CLASSIFICATION_REPORT.md` vs `ANGLE_F_G_TRIAGE.md`). Other notes place `0f 05` at decimal `+10` for different stubs, so they do not resolve `close()` specifically. Treat the exact `close()` layout as unresolved until a 14.10 libkernel image/dump or an offline disassembly of the actual `close` stub is available. The review does not claim a measured 14.10 prologue.

### 4.2 `rdr` cannot read the prologue from XOM text

`rdr(t,12)` reads data through the corrupted ArrayBuffer. It cannot read libkernel `.text` if that text is execute-only.

The document's test-plan step 1 — “read T389's prologue to confirm ENDBR64” — is therefore not a valid runtime check. It is also circular: it requires the second `rdr` that is already failing.

Correct validation path:

- offline disassembly of the actual `close` stub from a known image/dump; if no 14.10 libkernel image exists, use a 13.60/proxy image only as an ABI inference, not a 14.10 measurement;
- confirm the stub contains `mov eax, 6` and a `syscall` at the observed offset; do not treat GOT[389] pointer value alone as prologue proof;
- a data-only read of the GOT entry serves only import-identity/slot checks, not text-layout confirmation.

### 4.3 v121/v126 do not support “~36% per boot”

The table records:

- v121: 1/1
- v126: 1/1

The **~36%** figure is the v61 clean-run rate from `OOM_BRIEFING_REVIEW.md`, not the v121/v126 callback success rate. The document conflates the series clean rate with per-probe reliability.

### 4.4 `GO` is not cross-boot stable

The document lists `GO` under “Fixed addresses (cross-boot stable)” but then notes v15 showed a different value.

Observed values include:

- `0x10004f8d68`
- `0x10004fe868`

This is a real difference, not cosmetic. The 156c frame and canaries target `GO+0x40..+0x118`. A wrong `GO` makes preflight and frame writes meaningless or destructive.

`GO` must be re-read live in the boot that writes the frame. Option F's “prewrite constants” cannot assume a fixed `GO`.

### 4.5 The recommended D+F path repeats an uninformative v15 result

`Q200N_V15_RED_DECISION` already recorded a full 156c frame fire using `rip = T389 + 0x08`:

- result: RED
- `FIRING→BOOT = 2.49 s`
- no `T4:ALIVE`
- most likely T374 is not the sigreturn/setcontext entry

The document does not mention v15 or T374. Firing D+F again through the same ambiguous dispatch path would likely reproduce the same uninformative RED.

### 4.6 Option A's “wr6/rd6 are global” premise is false

In the live probe, `wr6` and `rd6` are function-scoped inside `phase()`, not global. A global `stage2` cannot call them.

The viable variant is primitive-only: export `d2`, `h0`, `varr`, `vt`, `sa`, and use global `wr48`/`le48`, or define the six-byte helpers inline in `stage2`. Exporting `rdr`/`rdV` still pins the `gotViaOOB` scope.

### 4.7 Option B's strict-mode objection is wrong, but the memory claim is still unproven

`walk0.html` starts with `'use strict';`. Direct eval in strict mode can read the enclosing scope, so the “non-strict” risk is not the issue.

The parse-time bytecode rationale is still unmeasured, and v128 at 202 characters contradicts the stated 100–150 character threshold.

### 4.8 Option C is circular

The low 12 bits are already known. The upper bits still require a read. Replacing one GOT read with another does not remove the second `rdr` requirement. The VT→libkernel ASLR correlation has no evidence.

### 4.9 Option E/F's `h0`→`GO+0x40` overlap is unverified

`rdr` redirects `varr`, not `h0`. `h0` is the OOB buffer used to restore `varr` metadata. No probe shows `h0` reaching `GO+0x40`.

Option F as written still needs a second `rdr` to write RIP at `GO+0xE0` after `varr` was pointed at GOT[389]. It is not a one-rdr design unless the `h0` overlap is proven.

---

## 5. What survives

These parts are supported:

- v121/v126 single-read callback works in its recorded boots.
- Inline restore (`RX` in the blocker document; `X()` in the live probe) restores the six-byte backing-store pointer and four-byte length.
- `rdr` writes six pointer bytes at `d2+0x10..0x15` and four length bytes at `d2+0x18..0x1B`; `d2+0x16`/`d2+0x17` are unchanged before restore.
- `rdV` reads six bytes through the redirected `varr`.
- The current callback reads `gBase+0xC28`.
- `T389` low 12 bits are `0xC10` across 7/7 cited observations (a floor; more exist in beacon logs).
- Second-read attempts v124/v127/v128 failed at E4→OOM; the source records no nested-timer completion.
- Nested-timer attempts v122/v123 killed the page after `T=` arrived.
- Extra beacons in v125 coincided with OOM.
- The live `walk0.html` is **not** the v121 baseline: it now runs two synchronous `rdr` cycles and a nested 10 ms callback. A 2026-12-05 log shows the synchronous second read (`G:`) completed once, while the nested third read (`UP:`) did not. This is new evidence, not a proven design.

These are observations, not a full causal model.

---

## 6. Missing option: synchronous frame write

The document frames the problem as “all must run inside one `setTimeout` callback.” It does not test the simpler alternative:

1. In `gotViaOOB`, after marker search, do the single `rdr(GOT[389])` / `rdV` / inline RX.
2. While still synchronous, redirect `varr` to `GO+0x40` and write the constant frame fields **and** the RIP field from the T389 value read in step 1.
3. `setTimeout` only fires NE dispatch.

This still uses two `rdr` cycles, but it avoids putting the second cycle inside the callback. If the OOM is callback-bytecode or callback-heap driven, this may work. If the OOM is caused by the second `rdr` itself, it will fail.

**Prerequisites the review does not solve:** live `GO` discovery, an NE-dispatch/landing mechanism (`ne`/`za2` are not present in the live probe), and canary preflight. This is a hypothesis, not an executable step in the current probe.

This should be tested before accepting “second `rdr` is inherently fatal,” but the claim must be scoped to the nested-timer case because the live probe has already completed a synchronous second `rdr` once.

---

## 7. Recommended next step

### Offline, no boot

1. Obtain/confirm a 14.10 libkernel image or dump. If unavailable, use a 13.60/proxy stub only as ABI inference.
2. Confirm the actual `close` stub layout and the `syscall` offset (`+0x08` is plausible but not the only corpus shape).
3. Confirm the GOT slot used by the probe is the `close` stub (NR 6). Do not claim a symbol-name proof from the numbered stub table alone.

This removes the need for the impossible runtime prologue read. It does **not** remove the need to measure `GO` or T374.

### Diagnostic boot (conditional)

No frame write, no dispatch.

1. **Restore the v121 single-read baseline** from `DUAL_RDR_OOM_BLOCKER.md` (or an equivalent minimal callback). The current live file, as read for this review, contains extra reads beyond the quoted v121 block (`rdr` on `gBase` plus a nested `rdr`); verify the actual file before running.
2. Re-measure `GO` live by a validated method before any frame write. **Open issue:** no validated method exists in this probe. JS cannot read RDI; the probe has no `ne`/`jR` discovery; the two known `GO` values differ. A possible path is the `VM+0xC0` back-pointer recorded in `LOGBOOK.md`, but it is unverified. If no validated method is available, frame work is blocked; the GO-independent diagnostic steps can still run.
3. Run with minimal phase beacons only (extra beacons can OOM):
   - `ENTER`
   - `AFTER1`
   - `AFTERRX`
   - `CB`
4. Run an `h0` **forward-reach** test, not a GO frame test:
   - `h0` is forward-only from `sa`; `GO < sa`, so `GO+0x210 - sa` is a negative property index, not a memory write;
   - use a **dedicated scratch/canary target**, not a live pointer cell. Do not write a unique value into `self+0x58`, `L2+0x08`, or a `dd` cell; corrupting a live pointer can kill the page and confound the result;
   - guard the target the same way as `walk0.html`’s `dd+5===40`/length checks, and do not use an unguarded blind `sa+0x1000` write;
   - write a unique value and read it back independently;
   - beacon both the written value and the read-back value;
   - keep the read path alive (do not null the read primitive before the read-back).
5. Do not touch `GO+0x00..0x3F` or `jR+0x4000`.

**Pass:** the dedicated forward scratch target persists and is independently readable.

**Meaning:** `h0` can reach a forward scratch target. It does **not** prove that `h0` can reach `GO`; `GO` is below `sa`, so frame writes still require a `varr` redirect.

**Fail:** if a dedicated scratch target is unavailable, do not perform the write; the test is not executable. If a dedicated target fails, `h0` is unreliable for forward scratch targets, not necessarily for all forward targets.

### Only after that

- Before frame fire, run a T374/T422 identification boot: `Q200N_V15_RED_DECISION` Option A (read GOT[374]/offset) or the Q198E Boot C T422-direct test, and record the artifacts.
- If a frame-write path is proven: one gated frame-fire boot with live `GO`, full 156c frame, canary preflight, and Oracle A.
- If no live-`GO` method or no frame-write path exists: do not fire; return to the probe design.
- Do not fire D+F through the v15 dispatch path until T374/dispatch identity is resolved.

---

## 8. Go/no-go

**Diagnostic boot:** GO for the GO-independent parts (restore baseline, minimal beacons, forward `h0` reach test). Frame work is blocked until a live-`GO` method is validated.

**Frame fire:** NO-GO until:

1. `close` stub layout/offset is confirmed offline from a real image (or explicitly treated as a proxy inference).
2. `GO` is measured live by a specified method.
3. K1.3 canary preflight passes.
4. A forward `h0` reach test passes, and a frame-write path is proven. `h0`→GO is expected negative; frame writes require a `varr` redirect.
5. T374/dispatch identity is resolved enough to attribute a RED, with a scheduled T374/T422 identification boot.
6. The probe is restored to a known baseline and includes the K1.2/K1.3/K1.4 gates from `KERNEL_RW_PLAN_14_10.md`.

---

## 9. Truth gate

The document is useful as a blocker log and a diagnostic starting point. It is not yet a validated one-rdr design, and its recommended frame fire is not safe.

**Register install: UNPROVEN.**
**Kernel R/W: NOT PROVEN.**
**Full JB: NOT PROVEN.**
**100% claim: REJECTED.**

```text
┌─────────────────────────────────────────────────┐
│ DUAL-RDR OOM BLOCKER — REVIEW                   │
│ Vote: 0 CONFIRM / 6 AMEND / 1 REJECT            │
│ Strongest: T389 low12 = 0xC10 (7/7)             │
│ Weakest: JSC/OOM causal model (unmeasured)      │
│ +0x08: likely RSYSCALL, not ENDBR64             │
│ Prologue read: impossible via XOM               │
│ D+F fire: NO-GO (repeats v15 RED)               │
│ Diagnostic boot: only if live GO method           │
│ Frame fire: NO-GO until gates pass              │
│ Kernel R/W: NOT PROVEN                          │
│ Full JB: NOT PROVEN                             │
└─────────────────────────────────────────────────┘
```
