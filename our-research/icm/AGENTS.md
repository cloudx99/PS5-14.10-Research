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

- **Active stage**: `03_syscall/` — finding the real sigreturn GOT entry
- **Last probe**: v230 (GOT cluster boundary scan — finding where libkernel entries start)
- **Next probe**: v231 — continue cluster boundary scan; then identify sigreturn by address pattern
- **Blocking question**: Which GOT entry is sigreturn? GOT[374] was WRONG (crashes on dispatch, NOT a standard syscall stub). Need to find the real one among the libkernel GOT cluster (GOT[374..389]).
- **Key findings (v204-v230)**:
  - v214 "OOM" was actually LLInt exception-check SIGSEGV (m_globalObject=2 dereferenced)
  - v217 proved dispatch works: close(huge_fd) → EBADF → returns → DONE ✓
  - v221/v224 confirmed GOT[374] crashes on dispatch (NOT a fluke)
  - v222 confirmed GOT[374] value = T389-0x380 (address is correct, function crashes)
  - v223 ruled out sigreturn-succeeded hypothesis (mc_len at JSGlobalObject+0xD8 ≠ 0x320)
  - GOT[0] at gBase is a CODE pointer (XOM), not .dynamic — no standard 3-entry header
  - GOT[-3..-1] also code pointers (0x813xxxxxxx) — different library from close (0x808xxxxxxx)
  - GOT[390..392] are -757M from close — different library → cluster ENDS at GOT[389]
  - GOT[374] low12=0x890 is BEFORE stub_base (0xBB0) → NOT a syscall stub, likely a wrapper function
- **Dead ends**: NE dispatch (JSType=8), GOT overwrite (Full RELRO), .data fn ptrs (zeros), JSType=7 (not found), WASM (dead), `r===-1` detection (JSValue type mismatch), GOT[374] as sigreturn (crashes, not a stub)

## Shared references

- `_shared/addresses.md` — cross-boot stable addresses, GOT layout
- `_shared/constraints.md` — platform constraints, exploit invariants
- `_shared/primitives.md` — the R/W toolkit available inside the payload
