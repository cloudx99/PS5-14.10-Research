# V129-V136 Critique Review

**Date:** 2026-12-05  
**Input:** user critique of `DUAL_RDR_OOM_BLOCKER_REVIEW_VERIFICATION.md` and the v129-v136 status table  
**Method:** 7 independent OpenCode models, two evidence rounds, no console tests by any reviewer  
**Models:** `seaglass-alpha-free`, `hy4-flash-free`, `iceman-free`, `flint-40b-free`, `deepseek-v4.1-flash-free`, `nemotron-3.5-super-vl-free`, `mimo-v2.6-flash-free`

## 1. Verdict

There is no single-label consensus. The panel agrees on the facts, not on the label:

| Round | CONFIRM | AMEND | REJECT |
|---|---:|---:|---:|
| Round 1 | 0 | 5 | 2 |
| Round 2 | 0 | 4 | 3 |

Both rounds agree on the central point: **the verification record is pre-v129 and is materially outdated.** The critique is directionally correct. It is not correct that the new path proves frame execution, ENDBR64, or that setcontext address discovery is the only remaining gate.

Truth gate remains:

- Register install: **UNPROVEN**
- Kernel R/W: **NOT PROVEN**
- Sandbox escape: **NOT PROVEN**
- Full jailbreak: **NOT PROVEN**

## 2. What the critique gets right

| Claim | Status | Evidence |
|---|---|---|
| The verification record is pre-v129 | **CONFIRMED** | `DUAL_RDR_OOM_BLOCKER_REVIEW_VERIFICATION.md` stops at v124/v127/v128 and v122/v123; it contains no v129+ fact |
| The live probe is not v121 | **CONFIRMED** | v121 was the reverted baseline; the live probe is now v137/v138 |
| libkernel `.text` is XOM | **CONFIRMED** | v134 `rdr(T389,16)` died; no code bytes returned |
| No 14.10 libkernel image on disk | **CONFIRMED** | only 13.60 dumps and `.lua` probes are present |
| Register install is unproven | **CONFIRMED** | no `T4:ALIVE`, no syscall-return artifact, no accepted-frame execution |

## 3. Claim-by-claim corrections

| User claim | Panel status | Correct reading | Evidence |
|---|---|---|---|
| `"Second rdr is fatal"` is **DISPROVEN** | **AMEND** | Retired for readable **data** addresses. Not disproven for arbitrary targets, nested-timer reads, or XOM pages. | v129 02:40:46 `T389=0x81ac4ac10`; v130 03:03:17 `FW:t=0x828426c10` + `VF`; v131 03:17:06 `FW:d=1` + `VF:rp=T+8`; v132 03:33:55 `PRE:sc=0x812e907b0` + `FW` + `VF:rp=T+0xC`; v133 03:41:09 `T=0x801b16c10,G0=...` + `LK`. v134 03:50:34 `T` -> BOOT 03:50:36; v135 03:53:15 `T` -> BOOT 03:53:17; v136 05:37:49 `T` + `G` -> BOOT 05:37:51, no `UP:`. |
| `+0x08 not settled, ENDBR64 not confirmed` is **RESOLVED** | **REJECT** | ENDBR64 is not confirmed. `+0x08` remains plausible; `+0x0C` is not proven to be the syscall. | v131 readback is `T+0x08`; v132 readback is `T+0x0C`. Both are values written into the frame, not execution artifacts. `.text` is XOM, so no ENDBR64 bytes were read. The corpus still has `+0x05` vs `+0x08` vs `+0x0C` hypotheses. |
| `Live GO method UNVALIDATED, frame work blocked` is **IRRELEVANT** | **AMEND** | Irrelevant only to the new forge path that places `this` at `sa+0x1FC0`. It is not irrelevant to the old Q200N 156c-at-`GO+0x40` plan. | v132 used `PRE:sc=0x812e907b0`, not a live `GO` read. The new path avoids that placement; it does not prove the frame executes. |
| `h0 cannot reach GO` is **IRRELEVANT** | **CONFIRM as geometry; AMEND as relevance** | `h0` is forward-only from `sa`; `GO < sa`, so `h0 -> GO` is a negative index. The new path uses `rdr`/`varr`, not `h0 -> GO`. | `DUAL_RDR_OOM_BLOCKER_REVIEW_VERIFICATION.md`; `walk0.html` `rdr()`/`varr` redirect. This is not a general frame-write proof. |
| `Frame-write path unproven` is **PROVEN** | **AMEND** | Frame **write + readback** is proven. Frame **execution / register install** is not. | v130/v131/v132 `FW` then `VF`; `VF:rp` is a readback field. No `T4:ALIVE`, no syscall return, no controlled crash marker. |
| `T374/dispatch identity unresolved` is **IRRELEVANT** | **REJECT** | T374 is not absent or irrelevant. It is GOT[374], `T389-0x380`, and behaviorally a context-restore function. Exact identity is still open: raw setcontext vs wrapper. | `LOGBOOK.md` Q8F Test B lists `374:0 (setcontext)`; Q8F Test C wrote `T389` to `GO+0xB0`, dispatched T374, got `FIRE`, then crashed at the controlled return; Q8E `GOB0=0` confirms `rdi=GO` and the `mc_rip` read. Q198E/Q202 correctly leave raw-vs-wrapper open. |
| `K1.3 canary preflight required` is **SUPERSEDED** | **AMEND** | The GO-specific canary preflight is not needed for the new `sa+0x1FC0` placement. A frame-write canary preflight is still required for any new placement. | The new path still writes a mcontext-like object through `rdr`/`varr`; no execution proof exists without it. |
| Real remaining blocker is **finding setcontext's runtime address** | **REJECT as stated** | The address of the existing context-restore entry is computable from `T389` (`T374 = T389-0x380`). The real gate is whether T374 is raw setcontext or a wrapper, which frame layout it consumes, and whether the frame is accepted. | Q8F/Q8E behavioral chain; v133 `LK:374:0x-380`; Q198E says the delta does not identify T374, identity is behavioral only; Q202 says identity unresolved. |
| `GOT[0..2]` is a `link_map` pointer | **AMEND** | Three readable qwords were returned. They were not dereferenced; `l_addr/l_name/l_ld/l_next` were never checked. | v136 `G:0x82f534e10,0x82f544710,0x82f52a640`; no pointer chase. GOT[0] is normally `_DYNAMIC`, not a code pointer, so the "Full RELRO/no link_map" conclusion is an inference. |
| ELF-header scan failed | **AMEND** | Only single pages were tested: `pg`, `pg-0x1000`, `pg+0x1000`, and later `pg-0x2000` (`t-0x2C10`). That is not a full scan and does not prove exhaustion. | v134/v135/v136/v138 deaths; no `pg-0x3000+` test. |

## 4. Current probe state (v137/v138)

The live probe changed during the review. It is no longer v136:

- v136 read `GOT[0..2]` and `pg+0x1000`; `G:` returned, `UP:` never did.
- v137 scanned backward and found `.dynamic` near `gBase-0x2300`; beacon `DY:16768256` and `DONE`.
- v138 reads `.dynamic` entries from `vt+0x103000` (12288 bytes) and then reads `t-0x2C10`.

Observed v138 beacons:

- 05:46:27 `DY:16768256` then `DONE`
- 05:51:16 `DB:0x-1,ST:0x816150b4d,SS:0x8161de57b` then `DONE`
- 05:58:17 `DB:0x-1,PG:0x80d20cf26` then BOOT/RESTART in ~2.2 s
- 05:59:11 `DB:0x-1,PG:0x83daecf26` then BOOT/RESTART in ~2.1 s
- 05:59:18 `DB:0x-1,PG:0x83cf68f26` then BOOT/RESTART in ~2.2 s

Interpretation:

- `.dynamic` was located, but `DT_DEBUG` was not found (`DB:0x-1`).
- `DT_SYMTAB`/`DT_STRTAB` were returned once; that is the useful path.
- `DT_PLTGOT` was returned on later boots; then the `t-0x2C10` read killed the process.
- `DT_DEBUG` is normally meaningful in the main executable, not a shared library. A WebKit `.dynamic -> DT_DEBUG -> link_map` plan may be structurally wrong.
- The useful next test is to parse `DT_SYMTAB`/`DT_STRTAB` and scan `.dynstr` for `setcontext`, or to obtain `link_map` from the main executable/`r_debug`, not from WebKit's own `DT_DEBUG`.

## 5. Agent votes

| Reviewer | Model | Round 1 | Round 2 | Reason |
|---|---|---|---|---|
| A1 | `seaglass-alpha-free` | AMEND | AMEND | Data dual-rdr real; no literal "pre-v129" string; arbitrary-target claim overbroad; T374 context-restore in GOT but raw-vs-wrapper open |
| A2 | `hy4-flash-free` | REJECT | REJECT | ENDBR64/`+0xC` unproven; `VF:rp` is readback; v131 `+0x08` contradicts ENDBR64 |
| A3 | `iceman-free` | AMEND | AMEND | `sa+0x1FC0` is `this`/fake object, not an executed frame; GO removed only for this forge path |
| A4 | `flint-40b-free` | REJECT | REJECT | T374 is behaviorally setcontext/wrapper and is GOT[374]; "none is setcontext" and "runtime unknown" are wrong |
| A5 | `deepseek-v4.1-flash-free` | AMEND | REJECT | GOT[0..2] is only three qwords; ELF scan not full; T374 context-restore already known; `.dynamic` search is confirmation, not discovery |
| A6 | `nemotron-3.5-super-vl-free` | AMEND | AMEND | Labels overclaim; NO-GO gates not mostly passed; register install still unproven |
| A7 | `mimo-v2.6-flash-free` | AMEND | AMEND | Record pre-v129 true; v136 path already abandoned for v137/v138; T374 and setcontext claims need scope corrections |

## 6. Next work

1. Do not describe `VF:rp` as execution. Require a categorical artifact: `T4:ALIVE`, a real 17.5 s sleep, a controlled crash at a written address, or a syscall return.
2. Resolve T374: raw setcontext vs wrapper, and which frame layout it consumes. Q8F used `mc_rip` at `GO+0xB0`; Q198E's 156c uses `GO+0xE0` under the 430 installer. They are not the same contract.
3. If raw 422/setcontext is required, do not use `T422 = T389 + (422-6)*0x10`; the stub/GOT delta is not NR-linear.
4. Continue v138 on the `DT_SYMTAB`/`DT_STRTAB` -> `.dynstr` path. Do not repeat the `t-0x2C10` read without a new hypothesis; it has died repeatedly.
5. Keep `GO` live-read for the old 156c plan. Do not apply the `sa+0x1FC0` result to the old frame.
6. No kernel R/W, sandbox escape, or full-jailbreak claim is permitted from these results.

## 7. Truth gate

```text
Frame write/readback:          PARTIAL / PROVEN (v130-v132)
Frame execution:               UNPROVEN
Register install:              UNPROVEN
ENDBR64 / +0x0C syscall:       UNPROVEN
T374 raw setcontext:           UNRESOLVED (context-restore behavior real)
GOT[0..2] link_map:            UNPROVEN (three qwords only)
ELF full scan:                 NOT DONE
Kernel R/W:                    NOT PROVEN
Sandbox escape:                NOT PROVEN
Full JB:                       NOT PROVEN
100% claim:                    REJECTED
```
