# DUAL-RDR OOM BLOCKER REVIEW — Verification Record

**Reviewed document:** `DUAL_RDR_OOM_BLOCKER_REVIEW.md`
**Date:** 2026-12-05
**Console tests:** None.
**Initial check:** 3 CONFIRM / 4 AMEND / 0 REJECT
**Final check:** **7/7 CONFIRM**

---

## 1. Panel

| Agent | Model | Domain | Initial | Final |
|---|---|---|---|---|
| A1 | `opencode/seaglass-alpha-free` | JSC/OOM, live probe, `+0x08` | AMEND | CONFIRM |
| A2 | `opencode/hy4-flash-free` | RSYSCALL/XOM/offline image | AMEND | CONFIRM |
| A3 | `opencode/iceman-free` | GO variability, v15/T374 | CONFIRM | CONFIRM |
| A4 | `opencode/flint-40b-free` | Statistics, options A–F | CONFIRM | CONFIRM |
| A5 | `opencode/deepseek-v4.1-flash-free` | Next steps, `h0` geometry | AMEND | CONFIRM |
| A6 | `opencode/nemotron-3.5-super-vl-free` | Safety, vote, go/no-go | CONFIRM | CONFIRM |
| A7 | `opencode/mimo-v2.6-flash-free` | Whole-document truth gate | AMEND | CONFIRM |

---

## 2. What the second pass caught

### 2.1 Live probe drift

The live `walk0.html` is **not** the v121 single-read baseline described by the blocker document.

As read during this review:

- it runs two synchronous `rdr` cycles,
- it runs a nested 10 ms `rdr` afterward,
- the synchronous second read (`G:`) completed once in a logged run,
- the nested third read (`UP:`) did not.

This scopes the “second `rdr` is fatal” claim to the **nested-timer** case. The review now says to restore the v121 baseline, not to run the live file as-is.

### 2.2 `h0` cannot reach `GO`

`h0` is forward-only from `sa`. `GO` is below `sa`.

Therefore `GO+0x210 - sa` is a **negative property index**, not a memory write. The original sentinel test was geometrically invalid.

The review now uses a dedicated forward scratch/canary target. It explicitly warns against writing into live pointer cells (`self+0x58`, `L2+0x08`, `dd`), because a page death there would be target-confounded.

### 2.3 Live `GO` method is missing

`GO` varies across boots. The probe has no `ne`/`jR` discovery. JS cannot read RDI.

A possible path is the `VM+0xC0` back-pointer recorded in `LOGBOOK.md`, but it is unverified. The review now says frame work is blocked until a live-`GO` method is validated; GO-independent diagnostic steps may still run.

### 2.4 T374 identification was unscheduled

The review made T374/dispatch identity a frame-fire gate without adding a boot to identify it.

The review now schedules a T374/T422 identification boot before any frame fire, using `Q200N_V15_RED_DECISION` Option A or Q198E Boot C.

### 2.5 `+0x08` is not settled by the corpus

The review correctly rejects the ENDBR64 rationale, but the exact `close()` layout is still unresolved.

The direct corpus conflict is:

- `+0x05` in `GOT_CLASSIFICATION_REPORT.md`
- `+0x08` in `ANGLE_F_G_TRIAGE.md`

Other notes place `0f 05` at decimal `+10` for different stubs, so they do not resolve `close()` specifically. The review now treats `+0x08` as plausible but unconfirmed until a real 14.10 libkernel image/dump or offline disassembly exists.

### 2.6 Offline image gate

There is no plaintext 14.10 libkernel image in the corpus. The review now says:

- use a 13.60/proxy image only as ABI inference,
- do not claim a measured 14.10 `close()` prologue,
- GOT[389] pointer identity alone does not prove the text layout.

### 2.7 Step numbering and citation fixes

- The prologue check is the blocker document’s **test-plan step 1**, not step 2.
- A GOT read proves import identity/slot, not text layout.
- `+0x10` was a decimal/hex slip; the review now cites the `+0x05` vs `+0x08` conflict directly.
- v124/v127/v128 failed at E4→OOM with no nested-timer completion; v122/v123 failed after `T=` arrived.

---

## 3. Final state of the review

The review now says:

- **Diagnostic boot:** GO for GO-independent parts (restore baseline, minimal beacons, dedicated forward scratch test).
- **Frame work:** blocked until a live-`GO` method is validated.
- **Frame fire:** NO-GO until all gates pass, including offline stub confirmation, live `GO`, K1.3 canary preflight, a proven frame-write path, and T374/T422 identification.
- **D+F:** do not fire through the v15 dispatch path until T374/dispatch identity is resolved.

The review remains a **diagnostic** document, not an exploit step.

---

## 4. Remaining open blockers

1. No validated live-`GO` discovery method.
2. No plaintext 14.10 libkernel image for `close()` layout confirmation.
3. T374/dispatch identity unresolved.
4. Frame-write path still requires `varr` redirects; `h0` cannot reach `GO`.
5. The live probe is not the v121 baseline and must be restored before a diagnostic run.
6. No console test has validated any of the above.

---

## 5. Truth gate

**Register install: UNPROVEN.**
**Kernel R/W: NOT PROVEN.**
**Full JB: NOT PROVEN.**
**100% claim: REJECTED.**

```text
┌─────────────────────────────────────────────────┐
│ REVIEW VERIFICATION — DUAL-RDR OOM BLOCKER      │
│ Initial: 3 CONFIRM / 4 AMEND / 0 REJECT         │
│ Final: 7/7 CONFIRM                              │
│ Live probe: not v121; extra reads present       │
│ h0→GO: impossible (negative index)              │
│ Live GO method: UNVALIDATED                     │
│ T374 gate: now scheduled                        │
│ +0x08: plausible, not confirmed                 │
│ Frame fire: NO-GO                               │
│ Register install: UNPROVEN                      │
│ Kernel R/W: NOT PROVEN                          │
│ Full JB: NOT PROVEN                             │
└─────────────────────────────────────────────────┘
```
