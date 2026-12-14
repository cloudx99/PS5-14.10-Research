# Canvas2D same-type alias, channel map, pointer-carry limits, reclaim constraints and GC status

**Date:** 2026-12-13
**Sources:** arw.js V8460-V8472 (current line V8501) on the retail 14.10 unit; the SKYDOY test series on a 14.22 unit; the updated Dossier.
**Status:** the Canvas2D same-type alias is PROVEN as a userland primitive on 14.10. Cross-type reclaim and idle-GC diagnostics on 14.10 are still pending and remain inconclusive.

> **Truth gate:** kernel R/W, sandbox escape and full 14.10 jailbreak are NOT PROVEN anywhere. Every claim below keeps its scope label; a userland canvas alias is not kernel memory access.

## Grades and scope labels

- **PROVEN** - directly observed on the stated firmware with the controls described (bidirectional where the claim is a read/write primitive).
- **PARTIAL** - observed on one firmware or one probe only, or with a known confound, and not yet repeated where it matters.
- **INCONCLUSIVE** - attempted, but the control was invalid; the result neither confirms nor denies the claim.
- **UNPROVEN** - no evidence yet; a probe is built or planned but has not run.
- Scope labels name the firmware (14.10 / 14.22) and the boundary of the claim (userland only, console).

## Summary

| # | Claim | Grade | Scope |
|---|-------|-------|-------|
| 1 | Canvas2D same-type alias, bidirectional | **PROVEN** | 14.10, userland only |
| 1 | 16/16 tested channels carry bidirectionally | **PROVEN** | 14.10, userland only |
| 1 | `setLineDash` does not alias | **PROVEN** | 14.10 and 14.22; content not shared |
| 2 | Numeric channels reject pointer-shaped doubles | **PARTIAL** | 14.22 (SKYDOY V130); no 14.10 result reported |
| 3 | ArrayBuffers never reclaim the canvas chunk | **PROVEN** | 14.22; 14.10 pending |
| 3 | L704 strings are the matching reclaim class | **PARTIAL** | 14.22; reclaim not yet demonstrated |
| 3 | Read while free/unreclaimed crashes; read after reclaim safe | **PROVEN** (observed) | 14.22; 14.10 pending |
| 3 | 14.10 reclaim diagnostics | **UNPROVEN** | V8472 built, not run |
| 4 | Idle GC after ~13-16 s | **PROVEN** | 14.22 (SKYDOY V143/V147) |
| 4 | Idle GC on 14.10 within 60 s | **INCONCLUSIVE** | control invalid; V8472 pending |
| 4 | Allocation-pressure GC reachable | **PROVEN** | console (ZigZagBoi1 p608k) |

## 1. Canvas2D same-type alias on 14.10 - PROVEN, userland only

**Probes:** V8462-V8468
**Scope label:** userland only - heap overlap between two `CanvasRenderingContext2D` wrappers. Kernel R/W NOT PROVEN; no sandbox escape.

**Trigger.** Trigger B is alpha-getter re-entrancy during `getContext('bitmaprenderer')`, followed by a 20-context same-type spray with unique `lineWidth` markers. The stale victim context reads the spray's values.

**Bidirectional verification.** The alias is confirmed in both directions: write through the victim and read through the spray, and the reverse. It is not a one-way read.

**Dynamic index.** The alias index is dynamic - observed 1, 4, 5, 6, 12 and 19 per run - so it must be discovered at runtime; no fixed index can be assumed.

**Channel map (14.10).** 16/16 tested channels carry bidirectionally:

| # | Channel | # | Channel |
|---|---|---|---|
| 1 | lineWidth | 9 | lineCap |
| 2 | globalAlpha | 10 | lineJoin |
| 3 | miterLimit | 11 | globalCompositeOperation |
| 4 | shadowBlur | 12 | font |
| 5 | lineDashOffset | 13 | textAlign |
| 6 | shadowOffsetX | 14 | textBaseline |
| 7 | shadowOffsetY | 15 | direction |
| 8 | fillStyle | 16 | strokeStyle |

**lineDash.** `lineDash` (set via `setLineDash`) does NOT alias. Scope: measured on 14.22 and on 14.10; the content is not shared on either.

**Independence.** The alias does not depend on the FontFace getter chain.

**OOM lesson.** Stop at the first bidirectional proof. Round loops that continue after a success OOM the WebProcess.

## 2. Numeric channels cannot carry pointers - PARTIAL (14.22)

**Probe:** SKYDOY V130
**Scope label:** 14.22 measurement; no 14.10 result is reported.

`lineWidth`, `globalAlpha` and `transform` getters preserve normal doubles but reject subnormal or pointer-shaped doubles - tested values 5e-324, 1e-310 and 0x00000010008d8920. Do not retry pointer reads through numeric canvas channels. String channels (`font`, styles, ...) are the pointer-bearing ones.

## 3. Cross-type reclaim - constraints (14.22; 14.10 pending)

**Probes:** SKYDOY V136-V141; V8472 built for the 14.10 side
**Scope label:** 14.22 measurements. The 14.10 side is not yet measured; kernel R/W NOT PROVEN.

**ArrayBuffers do not take the chunk.** ArrayBuffers never take the freed 768-byte canvas chunk at any size. The reason is that AB backing stores live in the Gigacage, not the object heap (14.22 measurement).

**Strings are the matching class.** String data is plain bmalloc, so L704 strings are the matching reclaim class. Reclaim is not yet demonstrated: 5 strings did not take the chunk, and 300 crashed from pressure.

**Crash semantics.** Reading the victim while its chunk is free and unreclaimed crashes the tab. Reading right after a successful reclaim is safe.

**14.10 diagnostics are pending.** A FinalizationRegistry + WeakRef probe (V8472, `gc-fr`) is built but not yet run on 14.10. A known bug was fixed along the way: a `const` binding kept the WeakRef control object alive, invalidating earlier gc=0 results - those results are INCONCLUSIVE, not evidence of no GC.

## 4. GC status on the 14.10 probe page - PARTIAL

**Probes:** SKYDOY V143/V147 (14.22 idle GC); V8472 (14.10 FR counters); ZigZagBoi1 p608k (allocation pressure)
**Scope label:** idle GC PROVEN on 14.22; idle GC on 14.10 INCONCLUSIVE; allocation-pressure GC PROVEN reachable on the console.

**Idle GC (14.22).** JSC runs a GC after ~13-16 s of idle when there is enough garbage (SKYDOY V143/V147).

**Idle GC (14.10).** It has NOT been observed within 60 s on the 14.10 page, but the control that stayed alive was self-held by a binding bug - so the result is inconclusive until V8472 runs and reports FR counters.

**Allocation-pressure GC.** Proven reachable on the console: the ZigZagBoi1 p608k probe crashed inside a GC during a ~10 MB allocation burst.

## 5. SKYDOY series (14.22) - cross-check

**Scope label:** 14.22 context, not a 14.10 result. Their gate map says kernel R/W NOT PROVEN.

- 192 tests; V192 is the latest cumulative suite.
- 17-channel canvas map (not reconciled here with the 16 tested channels in section 1).
- `tee()` OOB is live but parked.
- XML span bug unreachable so far.
- FontFace reclaim does not reproduce on 14.22; it is 14.10-specific.
- Gate map: the single blocker is an info leak; kernel R/W NOT PROVEN.

## What this document does not establish

- Kernel R/W - NOT PROVEN.
- A sandbox escape or full 14.10 jailbreak - NOT PROVEN.
- A pointer read through a numeric canvas channel - not achieved; the 14.22 getters rejected pointer-shaped values.
- Reclaim of the freed canvas chunk on 14.10 - pending V8472.
- Idle GC on 14.10 - inconclusive; the 60 s observation had an invalid control.

## Open items

1. Run V8472 (`gc-fr`) on 14.10 and read the FR counters.
2. Re-test the numeric-channel pointer limit and the string reclaim class on 14.10.
3. Reconcile the 14.22 17-channel map with the 14.10 16-channel map.
4. Keep round loops short: stop at the first bidirectional proof (WebProcess OOM).
