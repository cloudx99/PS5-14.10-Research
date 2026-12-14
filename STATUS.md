# Status — PS5 14.10 Research

**Last updated:** 2026-12-13

## Truth gate

**Kernel R/W, sandbox escape and full 14.10 jailbreak are NOT PROVEN anywhere.**

This file is the latest-findings snapshot. The kernel-access gates live in
[docs/EXPLOITATION_STATUS.md](docs/EXPLOITATION_STATUS.md); the scored rubric is in
[docs/PROGRESS_AUDIT.md](docs/PROGRESS_AUDIT.md) and is rendered into `README.md` by
`tools/render_progress.py`.

## One-line summary

Canvas2D same-type alias is proven on 14.10 as a userland heap-overlap primitive;
cross-type reclaim and idle-GC diagnostics remain pending (V8472 built, not run).

## What is proven

| Line | Result | Evidence |
|---|---|---|
| Canvas2D same-type alias (14.10) | A stale victim context reads the spray's values after alpha-getter re-entrancy during `getContext('bitmaprenderer')` and a 20-context same-type spray with unique lineWidth markers. Verified in both directions (victim → spray, spray → victim). | probes V8462-V8468 (current line V8501) |
| Channel map (14.10) | 16/16 tested channels carry bidirectionally: lineWidth, globalAlpha, miterLimit, shadowBlur, lineDashOffset, shadowOffsetX, shadowOffsetY, fillStyle, strokeStyle, lineCap, lineJoin, globalCompositeOperation, font, textAlign, textBaseline, direction. | probes V8462-V8468 (current line V8501) |
| Alias index is dynamic | Observed 1, 4, 5, 6, 12 and 19 per run; it must be discovered at runtime. | probes V8462-V8468 (current line V8501) |
| Idle GC (14.22) | JSC runs a GC after ~13-16 s of idle with enough garbage. | SKYDOY V143/V147 |
| Allocation-pressure GC (14.10 console) | Reachable: the ZigZagBoi1 p608k probe crashed inside a GC during a ~10 MB allocation burst. | ZigZagBoi1 p608k |

## What is unproven

| Claim | State |
|---|---|
| Kernel R/W on 14.10 | NOT PROVEN |
| Sandbox escape | NOT PROVEN |
| Full 14.10 jailbreak | NOT PROVEN |
| Idle GC on the 14.10 page within 60 s | Inconclusive - not observed, but the control was self-held by a binding bug; V8472 FR counters decide. |
| Reclaim of the freed 768-byte canvas chunk on 14.10 | Pending - V8472 not run yet. |
| Pointer reads through numeric canvas channels | Ruled out on 14.22 (SKYDOY V130); do not retry. |

## Active lines

1. **Canvas2D same-type alias on 14.10** - a userland heap overlap between two
   CanvasRenderingContext2D wrappers. It does not depend on the FontFace getter
   chain, and it is not kernel R/W or a sandbox escape.
2. **Cross-type reclaim on 14.10** - V8472 (`gc-fr`, FinalizationRegistry +
   WeakRef) is built but not yet run. The 14.22 constraints so far: ArrayBuffers
   never take the freed 768-byte canvas chunk at any size (backing stores live
   in the Gigacage, not the object heap); string data is plain bmalloc and L704
   strings are the matching reclaim class (5 strings did not take it, 300
   crashed from pressure); reading the victim while its chunk is free and
   unreclaimed crashes the tab, while reading right after a successful reclaim
   is safe.
3. **GC behavior on 14.10** - idle GC is inconclusive until V8472; the
   allocation-pressure path is already proven reachable on the console.
4. **SKYDOY 14.22 cross-check** - 192 tests (V192 = latest cumulative suite),
   17-channel canvas map, `tee()` OOB live but parked, XML span bug unreachable
   so far, FontFace reclaim does not reproduce on 14.22 (it is 14.10-specific).
   Their gate map: the single blocker is an info leak; kernel R/W NOT PROVEN.

## Operating constraints

- Stop at the first bidirectional proof - round loops after success OOM the WebProcess.
- Never read the victim while its chunk is free and unreclaimed - it crashes the tab.
  Read only right after a successful reclaim.
- Do not retry pointer reads through numeric canvas channels (`lineWidth`,
  `globalAlpha`, `transform`): normal doubles pass, but subnormal or
  pointer-shaped doubles (5e-324, 1e-310, 0x00000010008d8920) are rejected.
  String channels (`font`, styles, ...) are the pointer-bearing ones.
- `lineDash` (`setLineDash`) does not alias (14.10 and 14.22 measurements - content not shared).
- A `const` binding kept the WeakRef control object alive and invalidated earlier
  gc=0 results; that bug is fixed.

## Next actions

1. Run V8472 `gc-fr` on the 14.10 page and record the FR counters.
2. Decide idle GC on 14.10 from those counters - the 60 s control result alone
   cannot decide it.
3. Re-test cross-type reclaim on 14.10 using the 14.22 constraints as priors.
4. Keep the alias index runtime-discovered; never hardcode a previously observed index.

## Related status documents

- [README.md](README.md) - research progress block, generated from `docs/progress.json`
- [docs/EXPLOITATION_STATUS.md](docs/EXPLOITATION_STATUS.md) - kernel/AIO line
- [docs/PROGRESS_AUDIT.md](docs/PROGRESS_AUDIT.md) - rubric and counting rules
