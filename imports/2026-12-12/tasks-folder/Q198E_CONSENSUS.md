# Q198e — Panel Consensus: the frame was wrong, and the fix was already on disk

**Date:** 2026-12-02
**Input:** `HANDOFF_Q198d.md` (Q198d results: poll/nanosleep show no delay, ~2.1–2.5 s regardless of NR, args or `mc_fpformat`)
**Method:** 7 OpenCode Zen content agents, 4 deliberation rounds, shared brief per round, cross-examination, final ratification
**Outcome:** **7 / 7 YES** on a corrected frame + a 15 s sleep oracle

---

## 1. The question

Q198d concluded that the kernel "rejects the ucontext" and offered four hypotheses:

| | Hypothesis |
|---|---|
| **A** | `mc_len` ≠ `sizeof(mcontext_t)` |
| **B** | `mc_cs` ≠ `0x43` |
| **C** | Sony SIGKILLs on an invalid ucontext |
| **D** | `T374` is not `setcontext` |

The panel was asked to check the handoff and agree on what to do next.

---

## 2. The decisive find

After Round 1 the panel was split on a factual question — *where does `mc_rip` actually live?* — with three incompatible answers (+0xB0, +0xC0, +0xE0). That question turned out to be already answered, twice, on disk:

### 2.1 `docs/MCONTEXT_INSTALL_14_10.md` — static disassembly of the PS5 kernel

Syscalls **430, 422 and 423 all converge on one installer** at RVA `0xa0ac60` (call sites `0x437dd1`, `0xc379d2`, `0xc37b4c`). With `rsi = mcontext base`:

```asm
a0ac8c  cmp  qword [rsi+0xc8], 0x480     ; magic  — must be EXACTLY 0x480
a0ac9d  mov  r10d, [rsi+0x90]
a0aca4  cmp  r10d, 7                     ; flags  — must be <= 7
        [rsi+0xd0] must be 0x10000 or 0x10002        ; type
        if 0x10002, [rsi+0xd8] in {0x20000..0x20003} ; subtype
a0af2e  [rsi+0xa0] -> pcb_rip
a0af45  [rsi+0xb8] -> pcb_rsp
a0af54  [rsi+0xc0] -> pcb_ss
a0af3d  rflags = (pcb+0xf8 & 0xffffffffffdab22a) | ([rsi+0xb0] & 0x254dd5)
        CS = mcontext+0xa8, and NOTHING loads it
```

and `copyin(user_ctx, 0x500)` followed by **`rsi = ctx + 0x40`**, i.e. `uc_mcontext = user_ctx + 0x40`.

### 2.2 `docs/UCONTEXT_FAMILY_14_10.md` — measured on the console

| layout | fields | `thr_create(430)` result |
|---|---|---|
| **156a** | CS +0x98, RIP +0x90, RSP +0xA8, SS +0xB0, magic +0x118 | **−1, EINVAL** |
| **156c** | **CS +0xC0, RIP +0xE0, RSP +0xF8, SS +0x100, magic +0x108 = 0x480, flags +0xD0 = 0, type +0x110 = 0x10000**, GPRs +0x48..+0xB8 | **0, TID 0x18E3D, live thread** |

**156c is a positive control. It has already been made to work on this console.**

### 2.3 The collision

Q198d used RIP **+0xB0**, flags **+0xA0**, rsp **+0xC8**, ss **+0xD0**, len **+0xD8**, fpformat **+0xE0**. That matches neither 156c nor 156a — it is a fourth layout, the stock-FreeBSD table applied at the wrong base.

Run against the real gates, the Q198d frame fails **at the first instruction**:

- `[GO+0x108]` was never written → magic ≠ `0x480` → **EINVAL at check 1**
- `[GO+0xD0]` = `0x3B` (the ss value they put there) → **59 > 7 → EINVAL at check 2**
- `[GO+0x110]` was never written → type check fails
- RIP is read from **`GO+0xE0`**, where they wrote `mc_fpformat = 0x10002`

The panel's conclusion is blunt: **Q198d never reached `setcontext`'s restore at all.** Its 13-field readback proved writing, not consumption. Every conclusion drawn from those boots about kernel policy, `mc_rsp`, `mc_cs`, or Sony's sandbox is void.

---

## 3. Round-by-round convergence

### Round 1 — the split (before the docs were surfaced)

| Agent | Position | Confidence |
|---|---|---|
| HY4-FLASH | `mc_rsp = 0` is the killer; A is "eliminated"; table correct at base `GO+0x10` | 60% |
| NEMOTRON | "not found" on every public-source question; A first | ≤40% |
| ICEMAN | A > B > D > E > C; `+0x00/+0x08` is a JSC header kill | 55% |
| SEAGLASS | table correct at base `0x10`; a ucontext cannot live in a live GlobalObject | 60% |
| DEEPSEEK | table off by one field; `GO+0xB0` is `mc_ds`, RIP is `+0xC0` | 80% |
| FLINT | the single timing number cannot separate four failures; build a beacon oracle | 70% |
| BIG-PICKLE | "2-frame with valid args" is falsified; the linker was never tested; wants a write-only control | 25% |

### Round 2 — the collision

Every agent was handed the two kernel documents and told to reconcile. **All seven changed position.** HY4-FLASH conceded its table was the stock one shifted by exactly **+0x30**. DEEPSEEK conceded its `+0xC0` was off by **0x20**. SEAGLASS and ICEMAN both moved to the measured layout. BIG-PICKLE scored its own Q197b prediction as *"a test with no positive control"*.

Nobody defended hypothesis B (CS) once the disassembly showed CS is never loaded. Nobody defended C (SIGKILL) once 156a was shown to return a clean `−1`.

### Round 3 — amendments

All seven accepted the 156c transplant; four amendments were raised and folded in:

1. **nanosleep, not poll** (HY4) — their upstream Finding 10 measured `poll(nfds = 0)` returning `0` immediately, which would fake a rejection at 2.4 s.
2. **In-boot canary pre-flight** (ICEMAN) — Q198d proved only 13 offsets safe; 156c writes ~20.
3. **No separate write-only boot** (BIG-PICKLE) — Q198d already ran it: the page survived 1.4 s after the clobber and died only at the push.
4. **`kill` is NR 37, not 505** (SEAGLASS). `SIGSTOP` = 17.

### Round 4 — ratification

SEAGLASS was the lone NO. It withdrew its three objections when confronted with the fact that its `nanosleep` evidence came from a frame that never passed gate 1, and that its two-stage route still requires frame A to be accepted first. Final vote:

| Agent | Vote | Confidence in the ~17.5 s outcome |
|---|---|---|
| HY4-FLASH | **YES** | 60% |
| NEMOTRON | **YES** | 90% |
| ICEMAN | **YES** | 58% |
| SEAGLASS | **YES** (on the planned branches) | 35% |
| DEEPSEEK | **YES** | 60% |
| FLINT | **YES** | 80% |
| BIG-PICKLE | **YES** | 60% |

**Median ≈ 60%. Unanimous on the plan.**

---

## 4. The corrected frame (Q198e)

`GO = 0x10004f8d68`. `mcontext = GO + 0x40`. Offsets are **from GO**.

| GO offset | mctx offset | field | value | note |
|---:|---:|---|---|---|
| +0x000 | — | `uc_link` | **DO NOT TOUCH** | zeroing kills the renderer |
| +0x008 | — | `uc_sigmask` | **DO NOT TOUCH** | zeroing kills the renderer |
| +0x010..0x03F | — | unknown | **DO NOT TOUCH** | |
| +0x048 | +0x08 | `rdi` | `RFSP+0x700` | → timespec |
| +0x050 | +0x10 | `rsi` | `0` | rem = NULL |
| +0x058 | +0x18 | `rdx` | `0` | |
| +0x060 | +0x20 | `rcx` | `0` | |
| +0x068 | +0x28 | `r8` | `0` | |
| +0x070 | +0x30 | `r9` | `0` | |
| +0x078 | +0x38 | `rax` | **`240`** | nanosleep |
| +0x080 | +0x40 | `rbx` | `0` | |
| +0x088 | +0x48 | `rbp` | `0` | |
| +0x090 | +0x50 | `r10` | `0` | |
| +0x098 | +0x58 | `r11` | `0` | installer never reads it |
| +0x0A0 | +0x60 | `r12` | `0` | |
| +0x0A8 | +0x68 | `r13` | `0` | |
| +0x0B0 | +0x70 | `r14` | `0` | |
| +0x0B8 | +0x78 | `r15` | `0` | |
| +0x0C0 | +0x80 | CS | `0x43` | 156c's CS slot |
| +0x0C8 | +0x88 | — | `0` | unused |
| +0x0D0 | +0x90 | **flags** | **`0`** | **gate 2: must be ≤ 7** |
| +0x0D8 | +0x98 | — | `0` | unused |
| +0x0E0 | +0xA0 | **RIP** | **`T389+0x08`** | `syscall; jb cerror; ret` |
| +0x0E8 | +0xA8 | CS2 | `0x43` | kernel never loads it |
| +0x0F0 | +0xB0 | rflags src | `0x202` | masked by `0x254dd5`; harmless |
| +0x0F8 | +0xB8 | **RSP** | **`RFSP+0x600`** | mapped, writable |
| +0x100 | +0xC0 | **SS** | **`0x3B`** | RPL 3 |
| +0x108 | +0xC8 | **magic** | **`0x480`** | **gate 1: exact** |
| +0x110 | +0xD0 | **type** | **`0x10000`** | **gate 3** |
| +0x118 | +0xD8 | subtype | `0` | only needed if type = `0x10002` |

Timespec at `RFSP+0x700`: `{ tv_sec = 15, tv_nsec = 0 }`.
`[RFSP+0x600]` may stay zero: the gate's `ret` pops it **after** the sleep has already happened, and faults — which is fine, because the measurement is the delay, not the landing.

**Do not write `+0x00` or `+0x08`.** They are live JSC and kill the renderer instantly.

---

## 5. The oracle

```
frame accepted  →  setcontext never returns to JS
                →  RIP = gate → syscall(nanosleep, 15 s)
                →  FIRING→BOOT ≈ 17.5 s

frame rejected  →  EINVAL returns up the stub into JSC
                →  JSC dies immediately
                →  FIRING→BOOT ≈ 2.4 s
```

The two outcomes are **fifteen seconds apart**. No beacon sequencing is needed, and FLINT confirmed its B0/B_pre/B_post oracle is now redundant: `B_pre` cannot fire inside a blocking `nanosleep`, so the gap itself is the readout.

---

## 6. The boot plan

**Boot A — Q198e (the test).**
Canary-preflight every 156c offset (write, read back, confirm JS still breathing), then write the frame above and push.
- **~17.5 s → green.** The frame is valid, `setcontext` accepts it, and arbitrary-syscall dispatch works. Go to Boot B.
- **~2.4 s → the frame is exonerated and the entry is indicted.** Go to the branch below, not to a blind retry.

**Boot B — categorical cross-process proof.**
Same frame, `rax = 37`, `rdi = -1`, `rsi = 17` (`kill(-1, SIGSTOP)`). This is the first externally observable effect that is not a crash. **Budget a power cycle**: a frozen console may have no recovery path.

**Boot C — the wrapper branch (only after a 2.4 s result).**
Dispatch **`GOT[422]` directly** with the identical 156c frame.
- 422 gives ~17.5 s, T374 gives 2.4 s → T374 is a wrapper (likely sigreturn 417) that misreads a ucontext. Retarget.
- Both give 2.4 s → the frame or the gate entry is wrong on 14.10. Next: enter at `T389+0xB` (`pop rdi; ret`) with a pushed return address instead of a bare `syscall`.

---

## 7. Recorded caveats

SEAGLASS's dissent was withdrawn but its caveats are kept on the record:

1. **`mc_len = 0x480`, `mcontext = +0x40` and the live-JSC overlay are still unproven together.** The canary proves the write sticks; it cannot prove the kernel reads that field at that base. The kernel documents come from the **13.60** image, not 14.10.
2. **`nanosleep` has never been observed to sleep from a gate-passing frame** on this console. If Boot A returns 2.4 s, that is ambiguous between "frame rejected" and "NR 240 blocked". Fallback: `clock_nanosleep` (244), or a `poll` variant after independently proving `poll(0,0,t)` sleeps.
3. **`Q8L` in the repo records NR 240 as "blocked"** and conflicts with the assumption that `nanosleep` sleeps. This is a one-line risk, not a blocker.

Additional risk noted by DEEPSEEK: `RFSP+0x600` and `RFSP+0x700` must be **read-verified in the same boot** before use — mapped on one boot does not imply touched on the next.

---

## 8. Corrections to the record

| Claim in circulation | Correction |
|---|---|
| `GOT[415] = sigreturn` | **False.** T415 is not in libkernel (`0x8164c3350`). The "sigreturn self-loop" dead end was never a sigreturn test. |
| `kill` is NR 505 | **False.** `kill` is **37** on this kernel. `SIGSTOP` = 17. |
| The frame lives at `RFSP+0x400` | **Outdated.** Dispatch forces `rdi = GO`, so the ucontext must be at `GO`. |
| `mc_rip @ GO+0xB0`, `mc_len @ GO+0xD8` | **Wrong base.** Those are the stock-FreeBSD offsets with no `+0x40` prefix. Real: RIP `+0xE0`, magic `+0x108`. |
| `T374 − T389 = −0x380` identifies T374 | **No.** The import table is not NR-sorted; the delta is link order. Identity is behavioural only. |
| The linker was tested and is broken | **Never tested.** `za2.push(1)` never returns, so frame 2 has never executed. |

---

## 9. What is still unproven

- That Q198d's four negatives mean anything about kernel policy — **they do not**; they tested an invalid frame.
- That 156c (measured through 430, a privileged loader context) transfers to the JSC dispatch path on 14.10.
- That T374 is raw 422 rather than an Orbis wrapper.
- That the ~20 offset writes for 156c are all survivable in a live `JSGlobalObject` before the push.
- Kernel R/W, UI escape, and Prolapse: **unchanged, still no path.**

---

## 10. Bottom line

The panel's unanimous verdict:

> **Q198d did not fail to escape a sandbox. It failed to write a valid ucontext. The correct layout has been sitting in `docs/` since 2026-11-05, measured on this console, with a positive control at `thr_create`. Q198e transplants it, changes one word (the syscall number), and reads the answer off a fifteen-second gap.**

```
┌─ PROGRESS ─────────────────────────────────────────────────────────────┐
│ Q198d handoff review      ████████████████████  7/7 examined      done │
│ Round 1  positions        ████████████████████  7 reports         done │
│ Round 2  cross-exam       ████████████████████  7 converged       done │
│ Round 3  amendments       ████████████████████  4 folded          done │
│ Round 4  ratification     ████████████████████  7 YES / 0 NO      done │
│ 156c frame spec           ████████████████████  byte-exact        done │
│ Q198e boot A              ░░░░░░░░░░░░░░░░░░░░  awaiting console  next │
│ Q198e boot B (kill)       ░░░░░░░░░░░░░░░░░░░░  gated on A             │
│ Q198e boot C (T422)       ░░░░░░░░░░░░░░░░░░░░  gated on 2.4 s         │
│ Kernel R/W                ░░░░░░░░░░░░░░░░░░░░  no path               │
├────────────────────────────────────────────────────────────────────────┤
│ panel median confidence that boot A shows ≈17.5 s ..............  60%  │
│ expected boots to a new bit (BIG-PICKLE) .......................  ~2   │
│ verdict ..................................... UNANIMOUS: REWRITE FRAME │
└────────────────────────────────────────────────────────────────────────┘
```
