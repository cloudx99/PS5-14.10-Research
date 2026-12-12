# PS5 14.10 WebKit → Kernel — ICM Workspace

Exploit chain research for PS5 firmware 14.10. FontFace UAF → arbitrary R/W → syscall execution → SROP payload.

## Where everything lives

| What | Path |
|------|------|
| **This workspace** | `C:/Users/Next Level/tasks/ps5-14.10-research/icm/` |
| **Probe code** | `D:/ps5-14.10-research/probes/phase13_webkit/walk0.html` |
| **Beacon server** | `D:/ps5-14.10-research/tools/browser_runner/serve.py` |
| **Artifacts (ELFs, bins)** | `D:/ps5-14.10-research/artifacts/` |
| **Historical docs** | `D:/ps5-14.10-research/docs/` |
| **Deliberation docs** | `C:/Users/Next Level/tasks/ps5-14.10-research/*.md` |
| **Dossier** | `C:/Users/Next Level/tasks/ps5-14.10-research/PS5_14_10_COMPLETE_DOSSIER.html` |
| **Strategy** | `C:/Users/Next Level/tasks/ps5-14.10-research/XOM_BLOCKER_AND_SETCONTEXT_PATH.md` |
| **Memory (DO NOT EDIT)** | `~/.claude/projects/C--Users-Next-Level/memory/ps5-14.10-kernel-research.md` |
| **Splice scripts** | session scratchpad (ephemeral, rebuilt each session) |

## Pipeline

```
01_primitives  →  02_dispatch  →  03_syscall  →  04_payload
   (DONE)          (DONE)        (IN PROGRESS)    (BLOCKED)
```

Read the stage you need: each has a `CONTEXT.md` with inputs, the job, outputs, and a check.

## Current state (update after each probe)

- **Active stage**: `03_syscall/` — SROP via morph dispatch (redirecting native function pointer)
- **Last probe**: v327p (dump d2 layout — find nativeFunction offset for SROP redirect) — DEPLOYED, awaiting test
- **Next probe**: v327q+ (write T+0x19B0 to nativeFunction offset, vmv to globalObject offset, SROP frame to vmv, trigger morph)
- **Blocking question**: Which d2 offset holds nativeFunction (currently T/close) and which holds globalObject (currently SA)?
- **Key findings (v324R–v327p)**:
  - v324R: **ARCHITECTURAL PIVOT** — minimal morph (1-byte JSType) + frame at vmv
  - v324V: Minimal morph validated (OK389 + RET)
  - v324X: **FRAME VALIDITY CONFIRMED** — mc_len=0x480, mc_fpformat=0x10002 readback correct
  - v324Y: **mprotect EPERM** — sandbox blocks PROT_EXEC from WebProcess (constraint 13)
  - v322h: **XOM CONFIRMED** — code pages execute-only (constraint 14)
  - v325/v325b: **sendto on renderer fds 3–30: ALL FAIL** — zero DGRAM sockets (constraint 15)
  - v326a-v326t: JIT recon — JSGlobalObject fields read, G18 found, binary .data/.bss scanned (ALL ZEROS)
  - v326w: **JSGlobalObject = 192 bytes exactly**. m_vm via Structure only.
  - v327i: MarkedBlock footer ALL zeros. No inline m_vm.
  - v327l/m: **VM FOUND** via SA→PT(+0x58)→Structure(SID=2-3)→VM(+0x08). vtable=VT, SA at +0x10.
  - v327n: **VM+0x28 (5.3TB) UNREADABLE** — entire 5-6TB VA inaccessible. JIT dual-mapping DEAD (constraint 30).
  - v327o: VM+0x18 and VM+0x78 explored — both dead ends. **VM object graph FULLY EXHAUSTED.**
  - v327p: **PIVOT** — dump d2 layout (64B) to find nativeFunction and globalObject offsets for SROP redirect
- **Strategy**: SROP via morph dispatch. The morph dispatch already works (constraint 6). Currently calls T (close) with SA as RDI. Plan: overwrite nativeFunction pointer from T → T+0x19B0 (sigreturn), overwrite globalObject from SA → vmv (SROP frame address). Frame at vmv gives full register control → arbitrary syscall.
- **Dead ends (v324+)**: frame at JSGlobalObject (GC race, 5/5 OOM), nanosleep (disabled), mprotect PROT_EXEC (sandbox EPERM), sendto on existing fds (no DGRAM sockets), JIT dual-mapping injection (5-6TB VA unreadable), VM object graph (fully exhausted, no path to JIT RW), binary .data/.bss scan (all zeros)

## Shared references

- `_shared/addresses.md` — cross-boot stable addresses, GOT layout
- `_shared/constraints.md` — platform constraints, exploit invariants
- `_shared/primitives.md` — the R/W toolkit available inside the payload
