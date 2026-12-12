# Dossier Update - Fixes and Next Steps (2026-12-11)

Consolidated from the 8-agent panel (seaglass, deepseek, subq, nemotron-vl, hy4, iceman, mimo, big-pickle) that read `D:\ps5-14.10-research\STATUS.md` and the Dossier.

## Truth gate

- Kernel R/W: **NOT PROVEN**
- Sandbox escape: **NOT PROVEN**
- Full 14.10 jailbreak: **NOT PROVEN**
- A kernel information leak (read-only) IS proven on our unit; a leak is not a write primitive.

## Ranked next steps

1. **Verify whether the mmap page is executable** - read the renderer entry protection (547) and run a write-then-execute canary. A returned VA is not X. This decides whether shellcode is possible at all.
2. **Separate pre-SROP OOM from post-FIRE OOM** - pre-GO sentinel + time-of-death; the console dialog alone cannot tell a canary fault from an OOM kill.
3. **Calibration: apply the measured-base gate to the dash branch** - extend `scan_contexts` to return the dash hit offset; one boot decides whether the +1 object is at the expected slot (formula wrong) or is a neighbour (never accept +1).
4. **Offline static review of ZigZag kernel.js / kprobe.js / krecon.js** - unread files are not proof; air-gapped read only, record hashes and provenance.
5. **Reconcile `native_call` post-pivot** - STATUS says broken ([rsp]=0x74) while batched `poc_run` chains return; read boot.js/call.js/rop.js to fix the boundary claim.
6. **SQ40** - after OOM data: test a moderate spray reduction under the tolerance, then Option C stage-buffer reduction.

## Per-agent fixes and next steps

### A_architecture.md

**4) Contradictions / reconciliation**

1. **`native_call` post-pivot BROKEN vs batched `poc_run()` working (PRIMARY).**
   - **Evidence A (broken):** STATUS "Constraints": "native_call post-pivot is BROKEN ([rsp]=0x74)". STATUS "Architecture/File Layout": `native/call.js -- native_call (broken post-pivot, used only for boot)`. Constraint: "All syscalls must go through batched poc_run() chain".
   - **Evidence B (working):** STATUS "What Works": "Batched syscalls in one pivot via `poc_run()` returning call arrays"; "ROP chain via CSS setter trigger, single pivot". Exploit Flow: `boot.js` captures rsp/ret, builds chain via `build_call_sequence()`, `poc_run()` appends syscalls, "Single pivot executes everything", `poc_post()` reads stage buffer. Observed hit returned PID/UID/mmap result (so batched chain produced syscall results).
   - **Reconciliation (evidence-bounded):** these are **not the same mechanism**. The working path is a *single ROP pivot* that runs a prebuilt batched call sequence (poc_run/build_call_sequence) and returns through the chain to `poc_post()`. The broken path is `native_call` *after pivot* (per call.js note) - likely a second/independent native call attempt when stack/state is already corrupted (`[rsp]=0x74` symptom). The STATUS is internally consistent if read as "do not use native_call post-pivot; use batched single-pivot chain". 
   - **Residual ambiguity (flag):** "post-pivot" is ambiguous (after pivot returns? after first pivot? any call outside the batch?). Also `native_call` is "used only for boot" - but boot.js also performs the pivot; the boundary needs code confirmation (`call.js`/`boot.js`/`rop.js` not read in this assignment). **Do not claim post-pivot arbitrary native calls work.**

2. **"mmap RWX confirmed" vs "mmap at fixed address NOT RUN".**
   - Confirmed: anonymous mmap `mmap(0,0x4000,RWX,MAP_ANON)=0x200b48000`.
   - Not run: fixed `0x300000000` MAP_FIXED mmap (slot 3) and SGDT execution (slots 4-5). These are different claims; no contradiction, but easy to conflate.

3. **Off-by-one fix "applied" vs "NOT YET TESTED".**
   - Code fix described (tolerance/rebuild/revert +1) but OOM prevented validating runs; 10-attempt log inconclusive. Treat as **code-changed, runtime-unvalidated**.

**5) Next single best action**

**Run a low-risk OOM reduction + calibration-preserving test (Option C first, then minimal A) to get one clean hit that validates the +-1 drift fix.** Concretely: reduce `stage_buffer` from `0x20000` to `0x8000` (uses <0x1000 per call, 8 slots) with no spray-geometry change, keep manual reload/no auto-reload, and do a small controlled run to confirm winner/stringIdx stay within the existing anchor/tolerance; only if still OOM, step down spray moderately (e.g. faces 1700/pairs 1400, not 1200/1000) and recalibrate `WINNER_ANCHOR`/early indices from observed beacons. **Gate:** do not advance to SGDT/KASLR claims until a hit is reproduced and stage readback shows the expected slot results. (Kernel R/W remains NOT PROVEN.)

### A_oom_logs.md

**Contradictions between STATUS.md and dossier (explicit)**

1. **Root cause vs proof.** STATUS `Blocking Issue: OOM` says `Root cause` = spray sizes too large + DOM/CSS overhead; OOM Mitigation Options treats reducing spray/stage memory as plausible fixes. Dossier `OOM` / `Q17` / `oom-root` say OOM vs canary fault is unresolved, no RIP/backtrace, no frame-consumption claim, and needs crash RIP or OOM-proof oracle. **Contradiction on causal certainty; not a denial that spray could contribute.** Dossier `v324k-P` records GC invariant violation -> OOM, `v143` / `v144` record XOM reads -> OOM, `v322h` records execute-only code reads -> OOM/protection-fault wording, and `v324Y` records OOM plus EPERM/page-fault verdicts. **Those are separate recorded mechanisms, not proof against spray-size contribution, but they contradict any claim that spray size is the proven universal root cause.**

2. **Timing/phase.** STATUS says OOM occurs `before or during` exploit. Dossier says OOM occurs `after FIRE`, `post-SROP`, `post-FIRE restarts`, and `v324Y` OOM `~2.17 s after GO`; `v324k-P` OOMs occur during frame-write attempts. **Not a direct contradiction of `before or during`, but dossier adds post-trigger/post-SROP OOM phases that STATUS does not reconcile; phase attribution cannot be inferred.**

3. **Console error vs cause.** STATUS says OOM; dossier `OOM` says the only console error shown is `Out of Memory`, with no RIP or backtrace. **No contradiction on console wording**; contradiction arises only if console `Out of Memory` is read as proof of spray exhaustion, memory-pressure cause, canary fault, or OOM kill. Dossier says those are not distinguishable from beacons alone.

4. **Mitigation recommendation vs measured state.** STATUS `OOM Mitigation Options` recommends A/C first as lowest-risk and `Next Steps` says fix OOM; Option B says GC may not help; Option D warns spray lifetime. Dossier `oom-root` says no OOM fix proven; `Q17` says `PF=150`, `K=512`, `SZ=192` work reliably but OOM remains; `minimal-morph` `done` only narrowly says it `Eliminates all v324k-P OOMs`, not all OOM; `mprotect-shellcode` / `v324Y` `dead`. **Contradiction only if STATUS's proposals are read as findings; in STATUS they are proposals, but they conflict with dossier's narrower, confounded OOM results.**

5. **Hit rate vs exploit rate.** STATUS `Current State` says WebKit exploit triggers `~5%`; STATUS `Log Analysis` says 5 hits in ~320 attempts `~1.5%`. **Contradiction inside STATUS.md; dossier has no matching rate** to adjudicate. OOM `0%` hit rate in the failed reduction attempt is a separate confounded result, not a measured overall exploit rate.

6. **AF_ROUTE / KASLR status.** STATUS `What Has NOT Run Yet` says AF_ROUTE KASLR leak has not run on this chain and cites community **ZigZag** read-only 14.10 proof, which is third-party unless independently reproduced here. Dossier `RTM-LEAK`, `RTM-LEAK-FULL`, `SLIDE-KASLR`, and `Q5` record reproduced read-only AF_ROUTE `RTM_GET` `RTA_AUTHOR` kernel-pointer leak on this 14.10 unit and KASLR slide measured; `GH-SCAN` separately carries community claims on a second unit (community, not our measurement there). **Conflict:** stale `not run yet` vs recorded run, and/or different AF_ROUTE probe name; not an upgrade. Still no absolute kernel base without 14.10 RVAs; no kernel R/W, sandbox escape, or full JB.

7. **Scope boundary check.** STATUS `Current State` says arbitrary R/W, ROP, batched syscalls, mmap RWX, PID/UID/sandboxed values; `What Has NOT Run Yet` excludes fixed-address mmap, SGDT shellcode, GDT base leak. **No contradiction with truth state**, provided `arbitrary R/W`, `mmap RWX`, historical mmap address, read-only kernel info leaks in dossier (`RTM-LEAK`, `SLIDE-KASLR`, community `kernel-leak`) are not read as kernel R/W, sandbox escape, or full JB. Dossier `v324Y` separately records sandbox `PROT_EXEC` blocked / `mprotect` EPERM; dossier `Q17` does not prove OOM reduction.

### B_mmap_rwx_sgdt.md

**7. Contradictions with the dossier (explicit)**

1. **mprotect EPERM vs mmap RWX.** Dossier `v324Y`: `mprotect(page,0x4000,7)` -> EPERM; `mprotect-rwx` dead; `protection-sweep` bit `0x4` blocked. STATUS.md:10: mmap RWX confirmed. Not the same kernel path: mprotect checks `max_prot` and adds X; mmap creates `max_prot` from the requested prot and can silently drop X. The loader 939e table proves the drop mechanism; renderer X is unproven. The dossier's mprotect conclusion stands; the new mmap claim is return-VA-only. This is a labeling contradiction, not a kernel contradiction.
2. **Old mmap vs fixed mmap.** The confirmed `0x200b48000` is a non-fixed return from the pre-SGDT payload; the current payload uses `MAP_FIXED` at `0x300000000` and has 0 hits. STATUS.md:42 says fixed mmap "NOT RUN", so STATUS.md:10 and :42 are internally inconsistent if read as the same call.
3. **Current slot table vs old log.** STATUS.md's slot table (boot getpid + plan 0..6) matches the current payload, but the old log's values do not: current mmap would be `POC_RES_3`, store `POC_RES_4`, call `POC_RES_5`; the log has `POC_RES_5=0x200b48000` and `POC_RES_2=1` (geteuid-like). The `mmap=0x200b48000` label is inferential and cannot be attached to the current fixed-address call.
4. **No first-argument control vs ROP 6-arg control.** Dossier `R14-RDI` says `m_scope=SA` crashes even for GOT388; no arbitrary first arg in the returning `varr.pi` path. The galberik CSS-setter ROP pivot sets rdi/rsi/rdx/rcx/r8/r9; that is a different path. The dossier's statement is path-specific, not global. The new path's arg4 depends on the static `lk_close+7` claim; no runtime readback (XOM).
5. **Socket MAC-blocked vs sockets after SGDT.** Dossier says socket(97) is MAC-blocked in the renderer. `payload.js` calls socket(AF_ROUTE) and socket(AF_INET) after SGDT. If either kills the process, `poc_post` never runs and the GDT leak is lost. The SGDT test contradicts the dossier's own capability matrix by relying on a known-blocked call for ordering.
6. **mmap loader-proven vs renderer return.** Dossier syscall table: mmap(477) "LOADER-PROVEN; retest in renderer." K2-MATRIX-2 `MMAP0=0x200264000` and the old log `0x200b48000` show renderer mmap reachable; update to "renderer-reachable; X unproven." This is an upgrade for reachability, not for RWX.
7. **GDT base -> KASLR slide vs no RVA.** Dossier `offline-image` says no plaintext 14.10 image; PUP-14.10 is opaque. STATUS.md:44 says "GDT base leak -> KASLR slide." A GDT base is a kernel pointer; a slide needs the link-time GDT RVA. Cross-boot comparison with RTM_GET can confirm a slide witness, but the absolute base remains unknown. This is an overclaim.
8. **UID vs EUID.** STATUS.md:11 says uid=1; K2-MATRIX-1 says `GETUID=-1`, `GETEUID=1`. The value 1 is euid, not uid. Minor, but it reinforces the slot-labeling problem.

### C_drift_constraints.md

**5. Contradictions (explicit, with the document that should change)**

1. **STATUS.md "Blocking Issue: Off-by-one Drift (FIXED)" + "Fix applied" (lines 33-39) vs STATUS.md "After +-1 tolerance fix: NOT YET TESTED" (line 117), dossier CAL-DRIFT (blocked), P0 G12 (OPEN), and the logs (255 +1 boots, 21 geometry drift, 40/40 packed-cleanup failures, 0 successes).** -> **STATUS.md should change**: mark NOT FIXED / re-applied unvalidated and link P0 G12.
2. **STATUS.md "No auto-reload (causes OOM from accumulated cycles) / Manual reload only" (lines 170-171) vs the panel premise that the current probe was changed to auto-reload, and vs automated cycling in both logs.** -> The served tree has no active auto-reload, so either the deployed probe copy or **STATUS.md** is wrong; one of them must be updated to the actual setting. The OOM-causation half of the constraint should also be marked unmeasured (P0 G11 is post-SROP).
3. **STATUS.md OOM root cause = spray sizes "before or during the exploit" (lines 13-28) vs P0 G11 and LOGBOOK 2026-12-10 (m): post-SROP console OOM, OOM kill vs canary fault indistinguishable, no crash RIP.** -> **STATUS.md should change**; spray-size causation is not established.
4. **Dossier CAL-DRIFT / P0 G12 "the +1 object has a different winner/table/wrapper" vs arw.js: the geometry check compares copied metadata and cannot measure that.** -> **Dossier CAL-DRIFT wording (and P0 G12)** should change to: the +1 object is rejected downstream by packed weak-target shape validation; identity difference is inferred, not measured.
5. **Dossier CAL-DRIFT "heap-layout lottery, not an index bug" vs measured systematic +1 at most tableOffs (255 at 0x33a0, 102 at 0x38f0, 71 at 0x33f0, 38 at 0x37b0) and exact-vs-+1 at the same tableOff (0x35d0).** -> **Dossier CAL-DRIFT** should change to "unresolved: tableOff-linked formula residual plus boot variance".
6. **STATUS.md log summaries (12-11 log "602 lines / 10 attempts") vs the actual file (2212 lines / 64 boots).** -> **STATUS.md** should change; the 0-hit conclusion survives, but the counts and the "not yet tested" claim are stale.

No dossier edit was made.

### D_zigzag_techniques.md

**5. Contradictions and overclaims to avoid (explicit)**

1. Do not claim krecon.js proves AF_ROUTE KASLR on 14.10. It is a third-party claim; our own read-only RTM_GET reproduction (P0 E4/D6) is the project proof, and it is read-only, not kernel R/W.
2. Do not cite kernel.js as kernel R/W. Unread; STATUS's "likely kernel R/W" is speculation, not evidence.
3. Do not cite kprobe.js at all. Unread, unknown purpose.
4. Do not equate a KASLR leak with kernel R/W. Leak is not write; absolute kernel base still needs 14.10 RVAs (D6 PARTIAL); two-address targeting/write is not established.
5. Do not say ZigZag techniques are proven on 14.10. payload.js was proven on 14.00 only; krecon/kernel/kprobe claims cover the V14.00-v14.23 research range and are community-sourced.
6. No console tests. krecon/kernel/kprobe code must not be executed on any console.
7. Do not fold community claims into the dossier as project results. Every entry must carry third-party/community labelling; a file existing in another repo is not proof of a working technique.

### N_neural.md

**5. CONTRADICTIONS (explicit)**

1. **STATUS.md:10 "mmap RWX confirmed" vs truth state.** The artifact is a return VA only (`0x200b48000`, STATUS.md:10,122) from the pre-SGDT payload; no prot/flags/execution recorded. X-bit unproven; subagent B independently graded the same claim return-VA-only. `nm-mmapfixed`/`nm-sgdt` are marked `blocked`, not proven. Do not upgrade `krw`/`escape` on this.
2. **STATUS.md:6 "~5% hit rate" vs STATUS.md:120 "~1.5% (5/320)".** Internal contradiction in the same document; the log-derived 1.5% is the evidence-backed figure. `nm-thenable` graded `partial`.
3. **STATUS.md:11 "uid=1" vs dossier K2-MATRIX-1 `GETUID=-1, GETEUID=1`.** Value 1 is euid, not uid (also flagged by subagent B). Minor, but the readback label is wrong.
4. **STATUS.md:45/139 "AF_ROUTE proven on 14.10 (ZigZag)" vs dossier `kleak` "17+ routes dead; no 14.10 image".** Community claim, not our evidence; `nm-afroute` is `lead`-status with explicit COMMUNITY CLAIM label. It does not unblock `kleak`/`krw`.
5. **Dossier `c33` "no return/errno oracle" vs STATUS.md:85-88 `poc_post()` POC_RES readback.** Not a flat contradiction: `c33` is scoped to the SROP/morph path; the galberik ROP path has per-slot return readback (`nm-rop -> oracle`, `enables`). errno still not dereferenced, so `oracle` stays `blocked`.
6. **Dossier `galberik` "14.10/JIT dependency unverified (SQ37)" vs STATUS.md showing the galberik chain running on 14.10 with 5 hits.** Partial upgrade: userland chain demonstrably operates on 14.10 (old payload). JIT dependency itself still unverified; edge `galberik -> nm-thenable` records this without changing the `galberik` node status.
7. **STATUS.md:179 "If GDT base is kernel VA: KASLR is leaked" is an overclaim.** A slide needs the link-time GDT RVA; no plaintext 14.10 image exists (dossier `offline-image`). `nm-sgdt -> kbase` is typed `weak-lead`, not `enables`.
8. **STATUS.md:180-181 "implement kernel R/W via KASLR slide" (next steps) vs truth state.** Aspirational pipeline, zero artifacts: no fixed mmap run, no SGDT run, no leak in-hand, `kernel.js` unread. `krw` remains `blocked`; `nm-zigzag-kernel -> krw` is `weak-lead`.

### O_oom.md

**5. CONTRADICTIONS (explicit)**

C1 — Trigger rate: ~5% (What Works) vs ~1.5% (5/320, 2026-12-10 log).
C2 — Root cause vs results: "spray too large" is claimed as the root cause, yet 5 hits occurred with the large spray (2026-12-10), while 0 hits with the smaller spray came from calibration break (winner 894/901/931, anchor 41 invalid), not proven OOM. OOM presence ≠ OOM causation.
C3 — Remediation loop: Next Steps says fix OOM first (Option A or C), but the +-1 fix is NOT YET TESTED because OOM prevents runs — the proposed fix cannot be validated while the blocker blocks testing.
C4 — Auto-reload: constraint says no auto-reload (accumulated-cycle OOM), yet logs show automatic cycling with no active auto-reload in the served tree; cycles cannot be attributed to reload vs crash-restart.
C5 — Pre-SROP vs post-FIRE: STATUS.md's OOM root cause is pre-SROP spray size; dossier v324Y OOM is post-FIRE (2.17s after GO). They are different claims — STATUS.md spray lines support neither post-FIRE OOM nor canary-vs-OOM resolution.

**6. NEXT — single best experiment**

Experiment OOM-NEXT-1: pre-GO sentinel + time-of-death capture (separates pre-SROP OOM from post-FIRE OOM).
- Method: Keep spray at 2000/1700. Emit beacon B0 at script start (pre-spray), write a sentinel pattern to a pre-spray ArrayBuffer, emit B1 immediately before the ROP pivot/GO (pre-FIRE), emit B2 after the chain returns (post-FIRE). Record console dialog text, time-of-death, and sentinel integrity on reload. Run one session at full spray, then one at Option A (faces=1500/pairs=1200 with recalibrated WINNER_ANCHOR kept within +-1).
- Pass pre-SROP OOM: death before B1 on most boots; sentinel lost (process killed mid-spray); Option A restores B1 and hits → spray reduction is the fix (validates Option A/C).
- Pass post-FIRE OOM: B1 fires (GO reached), B2 never fires, death ~2s after GO matching v324Y's 2.17s, unchanged by Option A → OOM is post-FIRE; Option A/C will not fix it; proceed to crash-RIP capture to separate OOM kill from canary fault.
- Fail: no death with all beacons firing → OOM intermittent; death with no beacons and no crash RIP → still confounded, requires a crash-RIP/OOM-proof oracle before any reduction claim.

### Q_drift.md

**5. CONTRADICTIONS**

1. **STATUS.md lines 33-39 "Blocking Issue: Off-by-one Drift (FIXED)" and the "Fix applied" list vs the logs and STATUS.md line 117 ("After +-1 tolerance fix: NOT YET TESTED").** The code changes exist (`arw.js` 1058/1070 tolerance, 1089-1098 rebuild, 682 reverted formula), but the outcome is not fixed: 0 successes in every +1 boot, 40/40 packed failures, 22 geometry drifts. -> **STATUS.md should change** to "NOT FIXED / applied but unvalidated" and link P0 G12.
2. **STATUS.md Log Analysis: 12-11 log "602 lines, 10 attempts" vs the actual file (2212 lines, 71 boots, 71 WINNER lines).** The 0-hit conclusion survives; the counts do not. -> **STATUS.md should change.**
3. **STATUS.md Constraints "No auto-reload (causes OOM from accumulated cycles) / Manual reload only" vs the walk0 probe auto-reload (webroot walk0.html:417) and ~2.2 s cycling in the logs; the galberik tree itself has reload disabled.** -> **STATUS.md should scope the constraint** (galberik page OFF; walk0 probe ON; deployed copy unresolved) and mark the OOM causation unmeasured (P0 G11 is post-SROP).
4. **STATUS.md OOM root cause = spray sizes "before or during the exploit" vs LOGBOOK 2026-12-10 (m) and P0 G11 (post-SROP console OOM, indistinguishable from canary fault) and 0 OOM lines in the host logs.** -> **STATUS.md should change**; spray-size causation is not established.
5. **Dossier CAL-DRIFT and P0 G12 "the +1 object fails EARLY_PLAN_GEOMETRY_DRIFT (different winner/table/wrapper)" vs `arw.js` 1089-1107 (the check compares copied metadata).** -> **Dossier CAL-DRIFT wording and P0 G12 should change** to "rejected downstream at packed weak-target shape validation; identity difference not measured."
6. **Dossier CAL-DRIFT "This is a heap-layout lottery, not an index bug" vs the measured systematic +1 per tableOff (348 boots at 0x33a0 across the two 12-10 logs, all +1, 0 successes; 0x38f0 106 boots, dominantly +1, 0 successes) and exact tableOffs carrying all 76 successes.** -> **Dossier CAL-DRIFT should change** to "tableOff-linked prediction residual plus payload/boot variance."
7. **Dossier DRIFT-RECONCILE "13 same-tableOff exceptions at 0x35d0" vs the count: all 122 classified 0x35d0 boots are exact; no +1 exists at 0x35d0.** What varies at the same tableOff is success vs crash (47/48 vs 5/75), not drift. -> **Dossier DRIFT-RECONCILE should change.**
8. **STATUS.md Constraints "No nanosleep (syscall 240 disabled)" vs LOGBOOK 2026-12-10 (ab) `nanosleep -> 0` on this unit.** -> **STATUS.md should change** or scope to the old SROP path.
9. **STATUS.md Constraints "No BigInt (hangs PS5 browser)" vs the served source using BigInt in `arw.js`, `core.js`, `arena.js`, `boot.js`, `call.js`, `rop.js`.** -> **STATUS.md should scope** the constraint to what was measured.

**6. NEXT**

**Single best probe:** extend `scan_contexts` to return the dash hit offset and apply the string branch's measured-base gate to dash (`arw.js` 1062-1066 -> 1067-1073), beaconing `measured` vs `slot0` on one boot at tableOff 0x33a0 (+1). If `measured === slot0` on the +1 hit, the object is at the expected slot and the index prediction/formula is wrong (fix the shift); if `measured !== slot0`, the +1 object is a neighbor and must never be accepted. Offline first: fit `f = (0x3850 - tableOff) mod 0x140` against the exact/+1 corpus and test an odd/rounded shift (the current `*2` step is even-only). No kernel claim; no console test run by the agent.

### T1_what_works.md

**CONTRADICTIONS**

1. **Trigger-rate conflict:** `STATUS.md:6` says WebKit triggering is ~5%; `STATUS.md:119-123` records ~1.5% on ~320 old-payload attempts vs ~5% currently; dossier `PS5_14_10_COMPLETE_DOSSIER.html:730,746` says ~41% per boot; dossier `:689` records this conflict. Current artifacts do not reconcile the rates; OOM and payload differences remain confounds.
2. **Arbitrary R/W scope conflict:** `STATUS.md:7` says arbitrary R/W; dossier `PS5_14_10_COMPLETE_DOSSIER.html:724,400` says renderer arbitrary userland read/write, not kernel access/sandbox escape/full chain. Dossier `:415-417,742-744` records narrower readQ/w6 details: readQ combines low 6 bytes, w6 writes 6 bytes plus 2 zeros; it does not contradict proven renderer R/W once scope is read correctly.
3. **R/W and dispatch overclaim risk:** `STATUS.md:8-9` lists ROP + batched syscalls under What Works; dossier `PS5_14_10_COMPLETE_DOSSIER.html:911,945-946` says chain reaches a one-shot syscall emitter and register install/categorical artifacts remain unproven, while later K2 cells `:682-684` report individual syscall returns; C32/C33 constraints remain on the morph path. STATUS mechanism does not equal per-syscall kernel effects.
4. **mmap RWX conflict:** `STATUS.md:10` calls mmap RWX confirmed; dossier `PS5_14_10_COMPLETE_DOSSIER.html:691` says mapping reachable PARTIAL, RWX UNPROVEN, no errno/prot/execution; dossier `:778` says W^X enforced; `:964` says PROT_EXEC stripped; `:645,1155,2057` record PROT_EXEC EPERM in tested renderer routes.
5. **MAP_FIXED synchronization conflict:** `STATUS.md:42` says fixed `mmap` at `0x300000000` has NOT run; dossier `PS5_14_10_COMPLETE_DOSSIER.html:694` says current payload schedules `MAP_FIXED`, prot 7, store, and call at `0x300000000`, but no result is recorded. Both agree no success is proven; only the payload status differs.
6. **SGDT execution conflict:** `STATUS.md:43` says SGDT shellcode execution not run but requires a RWX page; dossier `PS5_14_10_COMPLETE_DOSSIER.html:692,695` says run canary + SGDT after X proof and UMIP checks; `:778` says shellcode on writable page is dead; `:964` says PROT_EXEC stripped; `:645,2057` record PROT_EXEC denial. No SGDT GDT output is proven.
7. **GDT KASLR conflict:** `STATUS.md:44` says SGDT GDT base leak leads to KASLR slide; dossier `PS5_14_10_COMPLETE_DOSSIER.html:692,1533` says canonical high-half base is only a kernel pointer and slide needs matching 14.10 GDT RVA, unavailable. Separate dossier AF_ROUTE KASLR slide `:680,2051` is a different route and still requires 14.10 kernel RVA; no contradiction with kernel R/W because neither proves it.
8. **AF_ROUTE status/provenance conflict:** `STATUS.md:45` lists AF_ROUTE KASLR as not run and says ZigZag proved read-only 14.10; dossier `PS5_14_10_COMPLETE_DOSSIER.html:698` labels ZigZag krecon community/third-party, unread/not executed locally; dossier `:678,680,2051` records own-unit read-only AF_ROUTE RTM_GET leak + KASLR slide measured. Status differs; scope remains read-only leak, not kernel R/W.
9. **UID conflict:** `STATUS.md:11` says `uid=1`; dossier `PS5_14_10_COMPLETE_DOSSIER.html:682` says `GETUID=-1` anomaly while `GETEUID=1`; dossier `:693` says K2-MATRIX-1 records `getuid=-1` and `geteuid=1`. `pid=1341` renderer identity does not itself resolve which syscall numbering/wrapper produced UID output.
10. **Sandboxed vs sandbox escape conflict:** `STATUS.md:11` records `sandboxed=1`; user truth state says sandbox escape NOT PROVEN; dossier `PS5_14_10_COMPLETE_DOSSIER.html:901,996,1183,1641` says no sandbox escape / no cross-process capability change. STATUS records renderer sandbox state; no escape is proven.
11. **ZigZag firmware-scope conflict:** `STATUS.md:138` says ZigZag mmap RWX + SGDT PROVEN on 14.00; current 14.10 mmap RWX/SGDT items remain UNPROVEN. Community/third-party claims are labelled; proof on 14.00 is not proof on 14.10.
12. **ZigZag kernel R/W conflict:** `STATUS.md:140,180-181` says ZigZag kernel.js likely kernel R/W / next step to implement kernel R/W; dossier `PS5_14_10_COMPLETE_DOSSIER.html:699,919` says kernel.js is unread, speculation only, and K4 read/write + independent validation + restore are not started/proven. No kernel R/W is claimed.
13. **OFF-BY-ONE FIXED contradiction:** `STATUS.md:33-39` says off-by-one drift FIXED with tolerance + plan rebuild; dossier `PS5_14_10_COMPLETE_DOSSIER.html:696` says STATUS FIXED is unsupported, accepting +1 failed, hits require calibration, and remaining drift is tableOff-linked plus boot variance. This is outside the two STATUS subsections but is an explicit current-dossier contradiction.

**NEXT**

Run one OOM-free, single-trigger `mmap` execution-canary probe on a returned RWX page: record errno + returned VA; query page protection; prefill `0xAA`; write `B8 78 56 34 12 C3` (`mov eax,0x12345678; ret`); read back bytes; call the page; require `EAX=0x12345678`; no SGDT/sockets. Pass proves writable + executable userland scratch memory for the tested path only; failure must be classified as OOM vs NX/W^X vs bad VA, not silently read as SGDT or kernel progress.

### T2_mmap_sgdt.md

**5. CONTRADICTIONS (explicit)**

1. **"mmap RWX confirmed" vs the measured wall.** `STATUS.md:10` says confirmed; `STATUS.md:42` says the fixed
   mmap has NOT run; `README.md:183/573` says mmap(RWX) gives RW only; 939e/952a/953a measure the X strip and
   a MAP_FIXED page that is writable but not executable. Loader vs renderer is a real context gap, so this is not
   a logical impossibility, but "confirmed" is unsupported and the prior evidence points the other way.

2. **Three different mmap calls conflated.** `STATUS.md:10` describes `mmap(0,0x4000,RWX,MAP_ANON)`;
   `payload.js:33` uses `mmap(0x300000000,0x4000,7,0x1012,-1,0)` with MAP_FIXED; the log value 0x200b48000 is a
   kernel-chosen address from an older payload. None of them is the same call.

3. **Slot 5 identity.** In the current plan, slot 5 is `call CODE`; in the log, `POC_RES_5=0x200b48000`. Same
   label, different meaning, because the payload was served 100 times across generations with no POC_PLAN beacon.

4. **2026-12-11 log size.** `STATUS.md` says 602 lines and 10 attempts; the file now has 2212 lines and 50
   VERDICT beacons (40 packed, 10 drift; 0 pivots). STATUS is a stale snapshot of a session that continued.

5. **uid vs euid.** `STATUS.md:11` says uid=1; K2-MATRIX-1 records GETUID=-1 and GETEUID=1. The value 1 is euid.

6. **ret-rop dead vs 56 working ret chains.** The dossier `ret-rop` desc says "Shadow stack"; the galberik chain
   is pure ret-ROP and returned to JS 56 times. The dead label and its stated reason cannot both stand; the entry
   must be re-scoped to the old XOM/exec-target path.

7. **kernel-leak task vs timeline.** Task `kernel-leak` says "No proven route on our unit"; timeline RTM-LEAK says
   "First kernel read leak on our 14.10 unit" with values and a 2/2 repeat. The task is stale.

8. **"GDT base leak -> KASLR slide."** `STATUS.md:44` treats a base as a slide. A base is one kernel VA; a slide
   needs a GDT RVA (absent) or a cross-boot delta match, and a fixed pcpu base would produce no slide at all.

9. **SGDT byte count comment.** `payload.js:69` says 6 bytes (2-byte limit + 4-byte base); SGDT in 64-bit mode
   writes 10 bytes (2 + 8). The code reads the 8-byte base correctly at +2/+6, so this is a comment defect, not a
   logic bug.

**6. NEXT single best probe**

**Measure the renderer's mmap entry protection with syscall 547 before executing anything.**

Payload plan (three calls only): `getpid`, `mmap(0x300000000,0x4000,7,0x1012,-1,0)`, `547(0x300000000, stg+0xE000)`.
Drop the store, the call, and both sockets. In `poc_post`, read the 24-byte 547 record at stage offset 0xE000:
start +0x00, end +0x08, prot +0x10, flag +0x14, and beacon `PROTO start=...|end=...|prot=...|flag=...`.
547 is loader-proven on 14.10 (939e, pid 141) with the same `(address, out)` shape and `+0x10` prot field.

Why this one: it is non-destructive, it needs no execution and no UMIP interpretation, and it measures the entry
the kernel builds for `mmap` (not an `mprotect` re-grant), which is exactly the disputed property.

Expected artifacts:

- **X stripped (likely, matches 939e):** `PIVOT_POST` present, `POC_RES_2 0000000300000000`,
  `POC_RES_3 0000000000000000`, `PROTO ... prot=0x3 ...`. Then mmap RWX is dead in the renderer too; do not ret
  into CODE and do not run SGDT there. Move to jitshm or a kernel primitive.
- **X granted (renderer exemption):** `PROTO ... prot=0x5 ...` or `0x7`. Then run the mov-eax canary on the next
  boot and only after that run SGDT.
- **547 denied in renderer:** `POC_RES_3 ffffffffffffffff` with `PIVOT_POST` present. Then use the execution
  canary as the decider: store `B8 78 56 34 12 C3` (8-byte value `0x0000C312345678B8`), call CODE; pass is
  `POC_RES_4 0000000012345678` with `PIVOT_POST`; fail is no `PIVOT_POST` after that run's `PC_PRE pass=2`.
- **No `PIVOT_POST` at all:** the mmap or the 547 call faulted. Run the two-call mmap-only variant to localize;
  `POC_RES_2=0x300000000` alone proves the MAP_FIXED mapping, and `0xffffffffffffffff` means MAP_FIXED failed.

Fallback branches, in order: (1) mov-eax canary if 547 is denied; (2) SGDT only after X is proven, with a 0xAA
sentinel and no sockets; (3) jitshm_create/alias if mmap X is stripped, accepting the fd-chaining problem.

No console test was run for this review. Every recommendation is paper/analysis.

### U_latest_card.md

**6. CONTRADICTIONS (explicit)**

- [CONTRADICTION / HIGH] Dossier "LATEST / 2026-12-10" card claims "First kernel read leak on our 14.10 unit; KASLR slide measured" via AF_ROUTE RTM_GET RTA_AUTHOR with kernel pointers/canary/slide. STATUS.md says AF_ROUTE socket for KASLR leak is "proven on 14.10 read-only by ZigZag" but listed under "What Has NOT Run Yet" for this setup and "0 successful hits" after drift fix; no on-unit artifact is cited. Treat as UNPROVEN on this unit until a console/log artifact exists.
- [CONTRADICTION / MEDIUM] Dossier hero/overview presents FontFace UAF/GOT388/SROP as "current snapshot/latest state" (2026-12-09), while STATUS.md (2026-12-11) describes a different active chain (galberik-userland thenable/getter confusion -> ARW -> ROP -> mmap RWX) with OOM/drift as blockers. These are different exploit lines; UI must label lineage to avoid mixing evidence.
- [CONTRADICTION / LOW] Rail foot "Compiled 2026-12-09" / hero kicker date stale vs STATUS.md 2026-12-11.
- [TRUTH GATE] Kernel R/W NOT PROVEN. Sandbox escape NOT PROVEN. Full JB NOT PROVEN. No console tests.

### Z_zigzag.md

**2. DEAD ENDS (new rows; format ["name","STATUS","evidence","next"])**

```js
["ZigZag kernel.js 'likely kernel R/W' as proof","NOT PROVEN","142.7K file unread/not in local tree; STATUS speculation, not an artifact; D5/D6/D7 gates unmet.","Offline static read + hash/provenance; no citation until reviewed; still gated on plaintext image, RVAs, K4 validator."],
["ZigZag kprobe.js as kernel primitive","UNPROVEN","5.6K file unread/not local; purpose unknown.","Acquire offline, static read only; label community-sourced."],
["ZigZag payload.js PROVEN on 14.10","WRONG","STATUS 'PROVEN on 14.00' is cross-build; our 14.10 unit: mmap reachable PARTIAL, X UNPROVEN, SGDT 0 hits.","Treat as community/14.00 claim; prove mmap X + SGDT on our unit first."],
["Next Steps 6: kernel R/W via KASLR slide","WRONG","A slide/base is an address, not a write primitive; D1 NOT PROVEN, P4 requires two-address write+restore+controls, 0 artifacts.","Needs a validated kernel write primitive and K4; do not infer write from a leak."],
["GDT base kernel VA = KASLR leaked","UNPROVEN","A high-half descriptor value is not a base/slide; absolute base needs 14.10 GDT RVA (D6 PARTIAL) and plaintext image (D5 BLOCKED).","Derive 14.10 GDT RVA offline before calling any VA a slide."],
["krecon.js AF_ROUTE as our proof","WITHDRAWN","Third-party claim, unread; our unit already reproduced read-only RTM_GET leak (P0 E4/D6, 0x1c8 B, 2/2 runs).","Cite the project artifact; diff krecon offline only if parity matters."],
["Next Steps 2 '+-1 drift FIXED'","CONTESTED","2026-12-11: 40/40 +1 boots ended PACKED_CLEANUP_UNSAFE|WEAKPTR_SHAPE_FIRST, 0 hits; geometry check compares copied metadata.","Do not assume fix holds; re-derive winner/table/early indices at reduced spray."],
```

**5. CONTRADICTIONS (explicit)**

1. **STATUS L138 "mmap RWX + SGDT PROVEN on 14.00" vs truth state / P0 C4/C6 / dossier MMAP-RWX** — cross-build claim; our 14.10 unit has mapping PARTIAL, X UNPROVEN, SGDT 0 hits. "RWX proven" is a flag-level claim without an execution artifact. Disposition: grade COMMUNITY-CLAIM; do not transfer PROVEN.
2. **STATUS L140 "likely kernel R/W" (kernel.js) vs UNREAD** — speculation on an unread file. Disposition: NOT PROVEN; no citation; gated on D5/D6/D7.
3. **Next Steps 4 "GDT base kernel VA -> KASLR leaked" vs D6/D5** — a high-half VA is a descriptor value, not a base/slide; absolute base needs 14.10 GDT RVA + plaintext image. Disposition: UNPROVEN; unresolved until offline RVA derivation.
4. **Next Steps 6 "kernel R/W via KASLR slide" vs D1 / P4 (0 artifacts)** — conflates an address leak with a write primitive. Disposition: WRONG as stated; needs a validated kernel write + two-address proof.
5. **STATUS L33-39 "drift FIXED" vs dossier DRIFT-RECONCILE** — 40/40 `+1` boots failed on 2026-12-11; the plan-rebuild geometry check is not independent. Disposition: CONTESTED; Step 2 gated on an unverified fix.
6. **STATUS L45 "AF_ROUTE leak proven by ZigZag" vs P0 E4/D6** — the project reproduction is ours (2026-12-10, 2/2 runs); krecon is an unread third-party claim. Disposition: credit corrected to project-reproduced (read-only).
7. **"Existing file = working technique" trap (all four ZigZag files)** — presence in another repo is not proof; community-labelled and offline-reviewed only. No console execution.

**6. NEXT (single best offline action)**

**Statically review the unread ZigZag files offline — no execution.** Acquire `kernel.js` (142.7K), `kprobe.js` (5.6K) and `krecon.js` from the ZigZag repo onto an air-gapped machine; static read only (no Node/browser, no require/import/eval, no console tests); record provenance/size/hash; produce a technique/offset inventory labelled community-sourced and diff krecon's AF_ROUTE handling against our read-only RTM_GET reproduction. This is the only step that can turn Z3/Z4 from UNREAD into a graded inventory, and it does not touch the truth gate: kernel R/W, sandbox escape and full JB stay NOT PROVEN.
