# Q202 — Briefing2 7-Agent Consensus

Date: 2026-12-03
Scope: PS5 14.10 WebKit research; briefing2.md review and ratification.
Console tests: none. This is paper consensus only.

## Result

**7/7 final RATIFY** on the amended plan `A0–A6`.
**7/7 declared `100_PROVEN: NO`.**

No agent produced a proven full 14.10 jailbreak, kernel R/W primitive, or renderer sandbox escape. The panel unanimously agrees that any "100% ultimate JB" statement without kernel R/W + sandbox-escape artifacts would be fabricated.

## Round history

- Round 1 (7 agents): briefing2 checked. Converged: no proven kernel R/W/full JB; mprotect→RWX/JIT plan not credible as written; anti-SROP misframed; many briefing2 claims need artifact verification.
- Round 2 (7 agents): 6 voted `AGREE: NO`, 1 `AGREE: YES` with corrections. Key disputes: att=133/134 not a NULL-dispatch proof, GOT counts/labels overstated, VM mislabeled, T374 unresolved.
- Round 3 (7 agents): 6 `RATIFY` + 1 `AMEND`; amendment folded in (C4 gates as spec-to-verify; C5 loader-context 430 control only, not renderer proof).
- Round 4 (7 agents): **7/7 `RATIFY`**, all `100_PROVEN: NO`.

## Authoritative corrections to briefing2

1. **att=133/134 do not prove NativeExecutable dispatch or a NULL-write crash.** The beacon log shows normal `T1=OK / VT2 / G5 / G6 / BOOT`. Dispatch is supported by att=28 (close), att=39/40 (CTRL3), v44 `wk_ret`, and Q12V.
2. **Argument control is not proven.** `rdi=GO` is established at dispatch; `rsi=CallFrame` remains a hypothesis. Latest att=297 showed NEG / zero GO writes.
3. **GOT map counts are reproducible from scratchpad, but semantics are not.** 422 entries / group counts / 262 "safe" come from `got_final.mjs` heuristics. "Safe" means only "did not crash in a sweep"; 417 was mislabeled safe. Group labels are address-gap clusters, not symbol identification.
4. **`0x1000300000` is the register-file base, not the VM.** It is marked UNTOUCHABLE. The VM was recorded near `0x100021c7f8`. `VM+0x20` as a 32 MB JIT pool is unverified/NULL. JIT is off/LLInt-only.
5. **mprotect→RWX / JIT shellcode is dead.** `mprotect` exec fails; `PROT_EXEC` is stripped at mmap; the device pager refuses exec; no executable user page has been demonstrated.
6. **417 sigreturn is dead/different; 422/423/430 converge on installer RVA `0xa0ac60`.** The 156c `thr_create(430)` positive control is real in loader context (TID `0x18E3D`), but not proven in the renderer/JSC path. CS (`+0xa8`) is never loaded; SS is written unvalidated (#GP hazard). Do not call `+0xC0` "CS".
7. **T374 identity is unresolved.** v15 RED (2.49 s, no `T4:ALIVE`) is uninformative; likely a wrong stub/wrapper, not proof of anti-SROP.
8. **Prolapse/AIO is dead on 14.10.** `aio_submit`/`aio_create` return ENOSYS. Public kernel CVE routes are blocked.
9. **No sandbox escape and no kernel R/W are proven.** Userland execution/controlled syscall dispatch is not kernel R/W, sandbox escape, or full jailbreak.
10. **Timing-only oracles are invalid.** Use categorical side effects/crash markers.

## Ratified plan A0–A6

### A0 — Truth gate
No claim of 100% real jailbreak. `100_PROVEN=NO` until kernel R/W and sandbox-escape artifacts exist. Report each gate separately.

### A1 — Freeze proven base
- FontFace UAF arbitrary userland R/W (as implemented).
- `ne+0x28` dispatch proven by att=28 / att=39/40 / v44 / Q12V, not att=133.
- `rdi=GO` established; `rsi=CallFrame` hypothesis only.

### A2 — Fix measurement
- Add per-attempt fault attribution.
- Use categorical crash/side-effect markers, no timing-only pass/fail.
- Primary frame oracle: 156c mcontext, `rax=6`, `rdi=999` (close), `[RSP]=0xDEAD0001`. Crash at the marker would prove register install.

### A3 — Resolve symbols and identities
- `GOT[0] -> &_DYNAMIC`; parse `.dynsym/.dynstr`.
- Assert `close == T389` as anchor.
- Identify 422/423/430 installer family at RVA `0xa0ac60`.
- Resolve T374 behaviorally; do not use NR-delta identity.

### A4 — Build and fire the 156c frame
- mcontext at `GO`.
- Treat magic `0x480`, flags `<=7`, type `0x10000/0x10002`, and SS selector as **spec-to-verify** until artifacted.
- CS (`+0xa8`) is dead; do not reason from `+0xC0` as CS.
- Canary preflight.
- Fire true installer `base+0xa0ac60`, or a verified mapped stub only.

### A5 — Prove control
- Indirect syscall `close(999)` with `[RSP]=0xDEAD0001`.
- Then controlled-argument dispatch.
- Loader-context 156c `thr_create(430)` positive control (TID `0x18E3D`) is fallback platform only, not renderer/JSC proof.

### A6 — Separate gates
- Sandbox escape: `/system_tmp` sockets / IPC surface; no proven path.
- Kernel R/W: no known CVE/AIO path; separate exploit required.
- Full JB: only after userland control + sandbox escape + kernel R/W + persistence, each artifacted.

## Known dead ends

- `mprotect`→RWX / JIT shellcode.
- Prolapse/AIO (`aio_submit`/`aio_create` ENOSYS).
- ret-ROP in WebProcess (shadow stack); loader ret-chain is a separate platform capability, not renderer proof.
- XOM `.text` gadget scan / backward `.rodata`→`.dynstr` scan.
- `0x1000300000` as VM or code pool; `VM+0x20` as JIT pool.
- `nanosleep` timing as an allow/deny oracle.
- Treating 417 sigreturn as the 422/423/430 installer path.
- GOT-index = syscall-number assumptions.
- Claiming kernel R/W or full JB from userland dispatch/syscall acceptance.

## Next test sequence

1. Add per-attempt fault attribution to the probe.
2. Resolve `.dynsym/.dynstr`; assert `close == T389`.
3. Build the 156c frame at `GO`; canary preflight all written offsets.
4. Fire the true installer at `base+0xa0ac60` (or verified mapped stub).
5. Oracle: `close(999)` with `[RSP]=0xDEAD0001`; record crash RIP/RSP and all beacons.
6. Only after register install is proven: enumerate the renderer syscall allowlist by side effect.
7. Sandbox escape and kernel R/W remain independent, unproven gates.

## Boundary

This document does not claim kernel R/W, sandbox escape, or a full 14.10 jailbreak. It records a unanimous paper plan and the evidence boundaries the panel agreed on.
