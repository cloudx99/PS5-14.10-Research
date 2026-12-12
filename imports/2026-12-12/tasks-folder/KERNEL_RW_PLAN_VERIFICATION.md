# Kernel R/W Plan — 7-Agent Verification Record

**Plan:** `KERNEL_RW_PLAN_14_10.md`
**Date:** 2026-12-05
**Console tests:** None. Research-only review.
**Final vote:** **7/7 CONFIRM**

---

## 1. Panel

| Agent | Model | Domain |
|---|---|---|
| A1 | `opencode/seaglass-alpha-free` | Truth gate, current position, primary ranking |
| A2 | `opencode/hy4-flash-free` | K1.1/K1.2 dynamic parse |
| A3 | `opencode/iceman-free` | K1.3-K1.5 frame/canary/oracles |
| A4 | `opencode/flint-40b-free` | K2 renderer syscall surface |
| A5 | `opencode/deepseek-v4.1-flash-free` | K3A image/static audit |
| A6 | `opencode/nemotron-3.5-super-vl-free` | K3B probes, no-go, ops |
| A7 | `opencode/mimo-v2.6-flash-free` | Whole-plan feasibility and truth gate |

---

## 2. Round 1 — 0 CONFIRM / 7 AMEND / 0 REJECT

All seven reviewers returned `AMEND`. The plan was technically incomplete, not rejected.

### Key defects found

1. **T2 was treated as a hard gate.**
   - `Q200N_DYNAMIC_FIX.md` and `Q200N_RECONCILED_SPEC.md` say a symbol miss must not block the 156c frame fire.
   - The draft said “zero tags → abort; do not fire.”
   - Fix: `T2:MISS` is logged, symbols are deferred, and the fire continues.

2. **The crash marker was treated as a clean oracle.**
   - With `[RSP]=0xDEAD0001`, the syscall returns into an invalid address and faults. It cannot produce a clean `close(999) == -1`.
   - Fix: split **Oracle A** (crash-attributed register install) from **Oracle B** (return-safe dispatch with a landing stub).

3. **Dispatch entry and frame RIP were conflated.**
   - `base+0xa0ac60` is the setcontext installer/dispatch path.
   - `T389+0x08` is the frame RIP.
   - Fix: separate the two roles explicitly.

4. **PKTINFO contradicted itself.**
   - `IPV6_2292PKTOPTIONS` is feature-blocked; `IPV6_PKTINFO` was measured negative under `INP_WLOCK`.
   - The draft closed it in one place and scheduled it as a primary backup in another.
   - Fix: keep it closed except for one queued retest.

5. **Copy-out and static claims overreached.**
   - The copy-out class is closed as a proven arbitrary-read route.
   - 13.60 is a partial structural proxy, not 14.10 truth.
   - Fix: residual copy-out candidates are testable hypotheses only; a real 14.10 candidate requires K3A.1.

6. **K4 read validation was circular.**
   - The draft proposed validating a kernel read against a kernel image that did not exist.
   - Fix: K4.1 is conditional on K3A.1 or another independent validator.

7. **Verification protocol lacked re-vote and artifact rules.**
   - Fix: added AMEND re-vote, fallback quorum, `M`-grade artifact requirement, and offline constant re-derivation.

---

## 3. Round 2 — 5 CONFIRM / 2 AMEND / 0 REJECT

Five reviewers confirmed. Two found remaining factual issues.

### Remaining issues

1. **CFI overgeneralized.**
   - “CFI hijack yields only 934 stubs” ignored the 35- and 4-entry whitelists.
   - Only 4,794/16,396 indirect call sites (29.2%) carry a local check.
   - Fix: “a guarded site admits only its own stub set; CFI is not universal.”

2. **Unreachable residuals listed as reachable.**
   - 640 table write, 634 ucontext, and 638 `jbe` are not user-reachable on 14.10.
   - `curthread+0x140` needs a kernel write and is theoretical.
   - Fix: moved to a defect-only/future-firmware list.

3. **Live-dump pass artifact was too narrow.**
   - A live dump may lack ELF/FreeBSD strings.
   - Fix: file image requires ELF/FreeBSD/x86-64 markers; live dump requires x86-64 prologues and entropy ≈6.4–6.6, not 7.999.

4. **Zero-tag precedence conflict.**
   - The MASTER says stop on zero tags; Q200N says fire.
   - Fix: K0 and K1.2 now state Q200N governs the fire decision and supersedes the MASTER Boot-1/Stage-2 line.

5. **Pivot-vs-stop contradictions.**
   - K1/K2 failures said “pivot to Track C,” while no-go said “stop the plan.”
   - Fix: a Track A failure stops Track A; the whole plan stops only when Track C/offline also produce no candidate.

6. **Track C gate conflict.**
   - K3B said “only after K2 passes,” but Track C is independent.
   - Fix: Track C runs when Track A stops at K2, or in parallel if a loader/game slot is available.

---

## 4. Round 3 — final re-votes

| Agent | Verdict |
|---|---|
| A1 | CONFIRM |
| A2 | CONFIRM |
| A3 | CONFIRM |
| A4 | CONFIRM |
| A5 | CONFIRM |
| A6 | CONFIRM |
| A7 | CONFIRM |

**Final: 7/7 CONFIRM.**

---

## 5. What the plan now says

### Primary

Browser → K1 verified dispatch → K2 renderer syscall surface → K3 candidate hunt.

This is the strongest available route, but K1 is incomplete and the kernel surface is untested.

### Backup

SO_SNDBUF TOCTOU first; PKTINFO one retest only.

Poll/close is dormant unless a same-sub-zone reclaim source appears.

### Parallel offline

Acquire a plaintext 14.10 kernel image and audit reachable handlers.

This is the highest-leverage non-console work and is required for a credible K4 validator.

### Closed

Public CVEs, AIO, copy-out as an arbitrary-read route, blockpool, poll/close reclaim, IPV6_MSFILTER, device ioctl, and timing-only oracles.

---

## 6. Success criteria

Kernel R/W is proven only when:

1. at least 8 bytes are read from two chosen supervisor VAs with independent validation;
2. at least 8 bytes are written, read back, and restored on two kernel addresses;
3. the same primitive works on both addresses with categorical evidence.

A crash, a timing change, a userland `-1`, or a controlled syscall dispatch does **not** count.

---

## 7. Truth gate

**Kernel R/W: NOT PROVEN.**
**Full jailbreak: NOT PROVEN.**
**100% claim: REJECTED.**

The plan is a gated search. It does not promise that a kernel bug exists on 14.10, and it does not attach a likelihood or deadline to K3/K4.

---

## 8. Immediate next actions

1. Implement K1.1/K1.2 in `walk0.html`: attempt IDs, `T0:PRE`, heartbeats, `GOT[0] -> &_DYNAMIC`, tag validation, `T2:MISS` non-gate.
2. Implement K1.3 canary preflight for every 156c offset that will be written.
3. Implement Oracle A and Oracle B separately; do not call a crash a clean return.
4. Start K3A.1/K3A.2 offline in parallel; no console cost.
5. Do not run a console boot until the user gives the go-ahead.

```text
┌─────────────────────────────────────────────────┐
│ KERNEL R/W PLAN — VERIFIED                      │
│ Final vote: 7/7 CONFIRM                         │
│ Round 1: 0 CONFIRM / 7 AMEND / 0 REJECT         │
│ Round 2: 5 CONFIRM / 2 AMEND / 0 REJECT         │
│ Round 3: 7/7 CONFIRM                            │
│ Primary: browser → K1 dispatch → WebProcess     │
│ Backup: SO_SNDBUF TOCTOU → one PKTINFO retest   │
│ Parallel: acquire 14.10 kernel image            │
│ Kernel R/W: NOT PROVEN                          │
│ Full JB: NOT PROVEN                             │
│ 100% claim: REJECTED                            │
└─────────────────────────────────────────────────┘
```
