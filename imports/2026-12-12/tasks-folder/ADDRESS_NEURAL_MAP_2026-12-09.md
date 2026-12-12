---
title: PS5 14.10 Address Neural Map
date: 2026-12-09
tags:
  - ps5
  - 14.10
  - webkit
  - address-map
  - evidence
aliases:
  - Address Neural Map
  - PS5 14.10 Address Map
status: active
---

# PS5 14.10 Address Neural Map

> [!info] Scope
> Evidence-derived address/connection map generated from all `*.log` files under `D:\ps5-14.10-research` plus key dossier docs (462 log files + 6 docs). Extracted **34,618** unique `0x...` tokens, **13,313** connections/edges, **6,467** run observations.

> [!warning] Evidence-safe
> Observed/per-boot values are labeled observed. Formulas are derived. Raw token index includes non-pointer constants/offsets. **No kernel R/W, no sandbox escape, no full 14.10 jailbreak proven.**

## Artifacts

- Visual map (Obsidian Canvas): [[ADDRESS_NEURAL_MAP_2026-12-09.canvas]]
- Full searchable raw index (HTML): [ADDRESS_NEURAL_MAP_2026-12-09.html](ADDRESS_NEURAL_MAP_2026-12-09.html)
- Machine export: `ADDRESS_NEURAL_MAP_2026-12-09.json`

## Core address chain (derived formulas)

| From | Relation | To / Formula | Evidence / note |
|---|---|---|---|
| `VT` | formula | `gBase = VT + 0x106000` | Probe / MASTER_UPDATE |
| `gBase` | read | `T / T389 = rdG(gBase + 0xC28)` | Probe / XOM_BLOCKER |
| `T389` | formula (candidate) | `pollStub = T + 0xCB0` | Stub bytes unproven (XOM) |
| `T389` | formula (candidate) | `sigreturn = T + 0x19B0` | Stub bytes unproven (XOM) |
| `T389` | formula (candidate) | `GOT[388] target = T - 0x190` | Benign import candidate for dispatch control |
| `SA` | read | `R3 = rdG(SA + 0x18)` | E1W beacons (before A10 clobber) |
| `R3` | formula | `fexe = R3 + 0x100` | Probe |
| `R3` | formula | `RSP = R3 + 0x200` | Probe (C36: heap address risk) |
| `SA` | mode A10 | `frame = SA + 0x10` (`mo=0x00`) | A10 E1W |
| `SA` | mode B40 | `frame = SA + 0x40` (`mo=0x30`) | B40 E1W |

## Confirmed run observations (A10 / B40)

| Field | A10 E1W R2 (08:24:59) | B40 E1W R3 (08:29:57) |
|---|---|---|
| SA | `0x10008a8840` | `0x100089cc00` |
| VT | `0x8078fdb28` | `0x82b0f5b28` |
| T / T389 | `0x819c3ec10` | `0x80ac0ac10` |
| R3 | `0x10007f5650` | `0x10002d56c0` |
| RB_RIP | `0x819c3f8c0` (= `T+0xCB0`) | `0x80ac0b8c0` (= `T+0xCB0`) |
| RB_EXEC | `0x819c405c0` (= `T+0x19B0`) | `0x80ac0c5c0` (= `T+0x19B0`) |
| RB_RSP | `0x10007f5850` (= `R3+0x200`) | `0x10002d58c0` (= `R3+0x200`) |
| D2P | `0x10008a8840` (= `SA`) | `0x100089cc00` (= `SA`) |
| D2E / fexe | `0x10007f5750` (= `R3+0x100`) | `0x10002d57c0` (= `R3+0x100`) |
| Common readbacks | `JST=0x7 CS=0x43 RFL=0x202 SS=0x3b LEN=0x480 FP=0x10002` | same |
| Outcome | Readbacks match; `FIRE 08:25:01.477 -> BOOT 08:25:03.361` = **1.884s fast restart** | Readbacks match; `FIRE 08:29:59.651 -> BOOT 08:30:01.480` = **1.829s fast restart** |

> [!note] Interpretation
> Both runs: all readbacks matched, both fast-restarted (~1.8s). This means the `varr` write primitive and frame/layout bytes written were observed as matching readback, but it does **not** prove sigreturn frame consumption, register install, stub validity, or kernel effect. The simple `SA+0x10` vs `SA+0x40` base swap alone did not discriminate.

## Constraints / blockers

- **XOM**: libkernel `.text` is execute-only on 14.10; userland stub-byte readback/disassembly is blocked.
- **Dispatch-control next test**: live fixed-URL probe is `T13N-DISPATCH-GOT388` (`MODE-GOT388`, `s330k-got388-1`), target `T389-0x190` (GOT[388]). Signals: `E1-PRE-TRIGGER` / `E1-CALL-RETURNED` / `E1-CALL-THREW` / `E1-POST-TRIGGER`. No SROP.
- **C32/C33/C36** still constrain post-SROP path (chained sigreturn blocked, return-to-JS broken, post-syscall crash); K2 matrix not started.
- No proven kernel R/W, no sandbox escape, no full 14.10 jailbreak.

## Fixed anchors (reference)

| Address | Name | Note |
|---|---|---|
| `0x1000300000` | RegFile base | Fixed. UNTOUCHABLE |
| `0x10001c8230` | jR / JSC CodeBlock | Cross-boot stable target |
| `0x1000306ad8` | RFSP | R-segment frame stack anchor |
| `0x10004f8d68` | GO (historical) | Contested/stability not assumed; read live |

## Sources scanned

- `D:\ps5-14.10-research\**\*.log` (462 files; includes beacon logs)
- `C:\Users\Next Level\tasks\ps5-14.10-research\LOGBOOK.md`
- `C:\Users\Next Level\tasks\ps5-14.10-research\MASTER_UPDATE_v330h_v330k.md`
- `C:\Users\Next Level\tasks\ps5-14.10-research\MASTER_ALL_FINDINGS_STAGES_NEXT.md`
- `C:\Users\Next Level\tasks\ps5-14.10-research\XOM_BLOCKER_AND_SETCONTEXT_PATH.md`
- `C:\Users\Next Level\tasks\ps5-14.10-research\KERNEL_RW_PLAN_14_10.md`
- `C:\Users\Next Level\tasks\ps5-14.10-research\KERNEL_RW_ROADMAP_CONSENSUS.md`
