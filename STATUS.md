# Status — PS5 14.10 Research

**Last updated:** 2026-12-20

## Truth gate

**Kernel R/W, sandbox escape and full 14.10 jailbreak are NOT PROVEN anywhere.**

This file is the latest-findings snapshot. The kernel-access gates live in
[docs/EXPLOITATION_STATUS.md](docs/EXPLOITATION_STATUS.md); the scored rubric is in
[docs/PROGRESS_AUDIT.md](docs/PROGRESS_AUDIT.md) and is rendered into `README.md` by
`tools/render_progress.py`.

## One-line summary

The 14.10 chain does not pass yet. No independent 14.10 kernel RVA is proven, and
every pointer leaked so far through the WebKit carrier is heap-only. The Canvas2D
same-type alias remains the readable heap primitive; the bug-scan campaign is green.

## What is proven

| Line | Result | Evidence |
|---|---|---|
| Canvas2D same-type alias (14.10) | A stale victim context reads the spray's values after alpha-getter re-entrancy during `getContext('bitmaprenderer')` and a 20-context same-type spray with unique lineWidth markers. Verified in both directions (victim → spray, spray → victim). | probes V8462-V8468 (current line V8501) |
| Channel map (14.10) | 16/16 tested channels carry bidirectionally: lineWidth, globalAlpha, miterLimit, shadowBlur, lineDashOffset, shadowOffsetX, shadowOffsetY, fillStyle, strokeStyle, lineCap, lineJoin, globalCompositeOperation, font, textAlign, textBaseline, direction. | probes V8462-V8468 (current line V8501) |
| Alias index is dynamic | Observed 1, 4, 5, 6, 12 and 19 per run; it must be discovered at runtime. | probes V8462-V8468 (current line V8501) |
| Idle GC (14.22) | JSC runs a GC after ~13-16 s of idle with enough garbage. | SKYDOY V143/V147 |
| Allocation-pressure GC (14.10 console) | Reachable: the ZigZagBoi1 p608k probe crashed inside a GC during a ~10 MB allocation burst. | ZigZagBoi1 p608k |
| Bug-scan campaign (14.10) | Default-on, bounded seeded mutation scan over 8 WebContent specs: 9 consecutive fully clean 40-iteration blocks (k=560-920), no engine anomaly surviving triage. | V8605 |

## What is unproven

| Claim | State |
|---|---|
| Kernel R/W on 14.10 | NOT PROVEN |
| Independent 14.10 kernel RVA | NOT PROVEN - AF_ROUTE RTM_GET records kernel-band pointers, but no second independent 14.10 anchor certifies the base candidate. |
| Sandbox escape | NOT PROVEN |
| Full 14.10 jailbreak | NOT PROVEN |
| Idle GC on the 14.10 page within 60 s | Inconclusive - not observed, but the control was self-held by a binding bug; V8472 FR counters decide. |
| Reclaim of the freed 768-byte canvas chunk on 14.10 | Pending - V8472 not run yet. |
| Pointer reads through numeric canvas channels | Ruled out on 14.22 (SKYDOY V130); do not retry. |

### Retired lines (2026-12-18)

These were closed on repeated in-probe evidence; do not re-walk them:

- **Forged-carrier read routes** - the family `+8` route (vector and packed-graph models), the display property map `+8` and the `+0x40` enum as its source, and the range vector at `+120`: the engine never consumes a forged carrier's ranges; only real faces answer the range oracle.
- **Gap #14 (packed-path address validation)** - `STAGE_VALIDATE` is unreachable while the forged carrier's ranges are never read.
- **sysent identity from the 14.22 ELF** - offline validation found neither `0xffffffff81093780` nor `0xffffffff810aa950` is a sysent table; no plaintext sysent array exists in the ELF (~0.9 confidence).
- **AB-768 reclaim spray** - V8577/V8578 x11 boots: the pre-fill tag scan reads zeroed AB memory (structurally blind) and the stale wrapper's `save()` dies before any HIT/MISS read. Recorded answer: no AB reclaims the 768 slot, not proven; a different victim/allocator pairing would be a new probe.

### Retired lines (2026-12-19 to 2026-12-20)

- **K46 carrier line** - the landing shape is type-locked to Canvas2D and no readable carrier ever landed in the freed slot (34 string runs, 0 survivors); the counter oracle and the Vector-header read never emitted. Reopen only with a new victim class or a readable object proven to share Canvas2D's allocation path.
- **FPROXY then-reentry** - the JS-visible `then` getter is read when the loaded promise resolves, but never inside `measureText` (7/7 runs); the reentry window does not exist through this route.
- **Atom-key line** - the forged bucket key is never consumed; the family getter answers from a validated or cached atom, and no boot of this design can separate the two.
- **Storage-enumeration hash oracle** - localStorage enumeration is hash-ordered, not insertion-ordered, and an offline fit against the real WebKit sources cannot recover the map key. Retired as a route.
- **APNG overread line** - an overread exists but only reads the probe's own fill; no heap pointer survives (7/7 variants).
- **XML span line** - the observed death is document resume after detach, not the attribute span read; reclaim tuning on the input buffer is not a leak channel.
- **Cross-type reclaim for the Canvas2D victim** - every foreign-type reclaim makes the alias unusable at the first State read (it is the context object, not a volume OOM); same-type reclaim remains the only readable sharing.
- **NodeList method series** - three of six stages are confirmed killers; the line is dead in the independent 14.22 report as well.

## Active lines

1. **Canvas2D same-type alias on 14.10** - a userland heap overlap between two
   CanvasRenderingContext2D wrappers, and the only readable shared-State
   primitive so far. It does not depend on the FontFace getter chain, and it is
   not kernel R/W or a sandbox escape.
2. **Bug-scan campaign** - V8605 is default-on, bounded (40 iterations per boot)
   and resumes by itself, so coverage accumulates across ordinary boots. No
   engine anomaly has survived triage; an amber anomaly is a candidate until it
   is reproduced by seed.
3. **Kernel line** - no independent 14.10 kernel RVA is proven. The AF_ROUTE
   RTM_GET record delivers kernel-band pointers on the test unit, but an
   absolute base still needs 14.10 RVAs; the base candidate stays a candidate,
   not a base.
4. **Cross-FW phase** - findings are kept per firmware (14.10, 14.22, 14.23) and
   only move between them when independently corroborated. Community 14.20+
   material is reference, not proof for 14.10.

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
- Read the victim only after a same-type reclaim. A foreign-type object in the
  slot kills the page at the first State read, even with a single sprayed object.

## Next actions

1. Cross-FW phase: keep one note per firmware and tag every finding with its
   firmware; promote a finding to another firmware only with independent
   corroboration there.
2. Kernel line: the next decisive step is a same-boot cross-check of the
   AF_ROUTE RTM_GET leak against a second independent kernel measurement. It
   needs a boot where the chain passes; it would certify or retire the base
   candidate - not prove kernel R/W.
3. Bug-scan: let the campaign run, reproduce any amber anomaly by seed before
   triaging it, and widen the spec surface only if the owner wants more than
   edge-case regressions.
4. V8472 `gc-fr` stays the only pending reclaim/idle-GC measurement; run it if
   the reclaim question is reopened.
5. Keep the alias index runtime-discovered; never hardcode a previously observed index.

## Related status documents

- [README.md](README.md) - research progress block, generated from `docs/progress.json`
- [docs/EXPLOITATION_STATUS.md](docs/EXPLOITATION_STATUS.md) - kernel/AIO line
- [docs/PROGRESS_AUDIT.md](docs/PROGRESS_AUDIT.md) - rubric and counting rules
