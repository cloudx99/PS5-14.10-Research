# Reply to `MASTER_UPDATE_v330h_v330k.md`

**To:** author of the v330h–v330k update  
**From:** 7-model review panel synthesis  
**Date:** 2026-12-09  
**Scope:** read-only review of the update against `KERNEL_RW_ROADMAP_CONSENSUS.md`. No console tests. No exploit claims. No dossier edits.

## Verdict

**Documentation: ACCEPT with amendments. Evidence: NOT ACCEPTED.**

The panel result on the reviewed version was **6 AMEND / 1 REJECT / 0 CONFIRM**. This revision correctly removes the `SROP PROVEN` claim and demotes v330k to a **timing probe** in §22.14. That removes the specific wording that drove the hard REJECT, but it does **not** move any claim to CONFIRM. The remaining evidentiary objections from the REJECT model (poll semantics, `wr6` high bytes, incomplete restore, undefined `R3`/`fexe`, no pre-registration) are still open.

The opening line **“All 10 blocking issues addressed below”** is too strong. Several issues are now *documented* or *explicitly carried forward as known gaps*, but they are not *addressed* in the sense of being proven or removed. A more accurate line would be:

> All 10 blocking issues are dispositioned below; open blockers are carried forward.

Truth gate unchanged:

| Claim | Status |
|---|---|
| Heap filter correction | **ACCEPTED** (math checks out) |
| Morph dispatch direction | **PLAUSIBLE / UNPROVEN** |
| v330k is a P1 oracle | **NO** |
| `~32s` proves SROP | **NO** — timing-only |
| Sigreturn register install | **UNPROVEN** |
| Kernel R/W | **NOT PROVEN** |
| Sandbox escape | **NOT PROVEN** |
| Full 14.10 JB | **NOT PROVEN** |

## What is accepted

1. **B1/B10 — demotion to timing probe (§22.14).** Correct. `poll(NULL, 0, 30000)` has no external sink; a ~32s differential is still a timing signal. It cannot satisfy the P1 gate. The P0 evidence registry is still not a real artifact.
2. **B4 — JSType extraction (§22.4/§22.5).** The method is now correct: read the 8-byte header at the pointer, then `(hdr >> 40) & 0xFF`. The `0x00` reclassification to **UNKNOWN** is also correct; `0x00` is a valid `CellType`, not proof of “not a JSCell.” The worked example is a good addition. It still needs the actual header bytes, not “read by probe.”
3. **B8 — symbol table and step-8 clarification (§22.2/§22.8).** `R3` and `fexe` are now defined, and the `SA+0x18` comment no longer pretends the write targets `R3+0x18`. This is accepted as documentation. It still needs a mapping/writability argument for `R3+0x100`, `R3+0x108`, and `R3+0x200`. The note also says “step 2’s dependency chain” when `R3` is read before step 8; fix the step reference.
4. **Heap-filter correction (§22.3).** Accepted, 7/7. `0x10008xxxxx` is ~2^36, not 2^40. The old filter was 16× too high.
5. **Stub arithmetic.** `stub(N) = T389 + (N-6)*16` is internally consistent: `poll(209) → +0xCB0`, `sigreturn(417) → +0x19B0`. Internal consistency is not identity proof.

## Remaining blockers

| Issue | Status in revision | Why it still blocks |
|---|---|---|
| **B2 — RDI pivot / mcontext base** | Documented, unverified | §22.7 asserts `d2+0x10` is the globalObject slot and that `SA` is the ucontext. No pre-trigger readback proves `RDI == SA`. The `+0x10` vs `+0x40` mcontext conflict is **not** removed by moving the frame to `SA`; it changes every field offset by `0x30`. If Q198E is right, `mc_rip` is `SA+0xE0` and `mc_len` is `SA+0x108`; v330k writes `SA+0xB0` and `SA+0xD8`. |
| **B3 — SA frame overlap** | Disclosed, not proven | §22.10 now publishes the sparse writes and the unwritten fields, which is useful. But the safety argument is still prose, not an artifact. The frame still overlaps `SA+0x58`/`SA+0x68`, and `mc_len=0x480` still implies a read through `SA+0x490`. Move the frame to `SA+0x100` or a separate allocation, or snapshot/restore `+0x58`/`+0x68` and prove the full range is mapped RW. |
| **B5 — stub base vs `+9`** | Partially reconciled | The 13-byte layout in §22.8 puts `syscall` at `+0x08`; the dossier’s K1 correction says `T389+0x09`. Calling K1 “a different use case” does not explain the one-byte discrepancy. If landing at the stub base, `mov eax,N` sets the number and `mc_rax` is not needed. If landing at `+9`, `mc_rax` must be set and the `+9` byte must actually be the syscall instruction. Do not assert both without disassembly or readback. |
| **B6 — restore set** | Open, acknowledged | `d2+0x10` and `d2+0x18` are still not saved/restored. §22.11 admits this. The NOPE diagnostic row depends on surviving the return, so it remains confounded. Save/restore all five fields in reverse order, or mark the NOPE row contaminated. |
| **B7 — `wr6` high bytes** | Asserted, unverified | §22.9 says `wr6` zeros bytes 6–7. No source artifact is cited; `icm/_shared/primitives.md` only says “write 6 bytes.” Confirm the implementation, then read back the full 8 bytes. If it does not zero, pre-zero every pointer slot or use an 8-byte write. |
| **B9 — `~2s` / `~32s` ambiguity** | Open, acknowledged | `~2s` is still overloaded with C36, and `~32s` still does not distinguish a crash from a watchdog reload. The revision correctly stops calling either an oracle, but it has not added per-step beacons or the `poll(3000)` vs `poll(30000)` timeout control. |
| **P0/P1** | Status only | The P0 claim registry is still not a real file/table. The P1 A/B with an external sink is still not pre-registered. Demotion is correct; it is not new evidence. |

## Specific corrections before any rerun

1. **Change the opening claim.** Replace “All 10 blocking issues addressed below” with “All 10 dispositioned; open blockers carried forward,” or list B2/B3/B5/B6/B7/B9 explicitly as open.
2. **Resolve the mcontext base.** The statement in §22.7 that the `GO+0x10` vs `GO+0x40` conflict is “not relevant here” is not sufficient. A canary-RIP test or 14.10 disassembly is required. Until then, label the frame offsets as **one hypothesis**, not fact.
3. **Resolve the stub `+0x08` vs `+0x09` conflict.** Show the stub bytes or a build-pinned disassembly. State exactly whether `mc_rip` lands at the stub base or at the syscall instruction, and set `mc_rax` accordingly.
4. **Complete the restore set.** Save/restore `d2+0x05`, `+0x08`, `+0x10`, `+0x18`, `+0x20`. If not fixed, do not use the NOPE row for diagnosis.
5. **Verify `wr6`.** Cite the implementation or read back the full 8-byte slots. Do not rely on the assumption that bytes 6–7 are zeroed.
6. **Move or protect the frame.** Prefer a frame at `SA+0x100` or a separate OOB allocation. If staying at `SA+0x10`, snapshot/restore `SA+0x58`/`SA+0x68` and prove the `0x480`-byte extent is mapped RW.
7. **Add per-step beacons and a timeout control.** Beacon before the frame write, after the JSType write, before the trigger, and after the call returns. Run `poll(..., 3000)` vs `poll(..., 30000)` on the same build.
8. **Pre-register P1.** Use a host-visible sink, not a sleep:

| Element | Required design |
|---|---|
| Sink | Pre-opened pipe write end, or a host-visible file |
| A run | `write(fd, token, len)` through the SROP chain |
| B run | Same chain, `write(-1, token, len)` (benign failure) |
| Dead-call control | Unused/known-dead syscall with the same frame |
| No-trigger control | No morph/trigger; confirm no token |
| Build pin | Firmware/build string + `gBase`/`T389` readback |
| Observable | Token appears on host/file **only** in the A run |
| Pass | Categorical token differential; no token in controls |
| Fail | No differential → P1 stays open; do not start P2 |

If a host-visible sink cannot be built, stop at the pre-registration and do not run. A 30s sleep is not a substitute.

## Bottom line

This is a **better document** than the version that was reviewed: it removes the overclaim, corrects the JSType method, defines `R3`/`fexe`, and discloses the frame overlap and restore gap. It is **not a new evidence tier**. v330k remains a timing probe. If it is already deployed to `walk0.html`, let it finish as a timing probe, but do not promote a ~32s result to SROP proof or P1.

The next real milestone is not another timing run. It is:

1. a P0 claim registry with quarantined unresolved rows;
2. a chain revision that resolves B2/B3/B5/B6/B7;
3. a pre-registered P1 A/B with an external sink and benign/dead-call controls.

Until then: **register install UNPROVEN; kernel R/W NOT PROVEN; sandbox escape NOT PROVEN; full JB NOT PROVEN.**
