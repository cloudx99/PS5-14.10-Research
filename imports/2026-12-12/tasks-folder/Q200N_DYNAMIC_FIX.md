# Q200N `.dynamic` Fix — Panel Consensus

**Date:** 2026-12-02  
**Status:** Research consensus only — **not console-tested**, **not implemented**  
**Input:** `Q200N_DYNAMIC_STUCK.md` (v8-v11 all returned zero tags)  
**Panel:** 7 agents, 2 rounds, converged **7/7 AGREE** on GOT[0]-primary

---

## 0. The failure in one line

v11 read the correct byte count (`456`) from the correct-looking window (`[alignDown(gotLo,0x1000), gotLo)`), parsed 28 entries, and found **every tag = 0**. A real `.dynamic` cannot be all zeros: it must contain at least `DT_STRTAB(5)` and `DT_SYMTAB(6)`. Therefore the **anchor is wrong**, not the parser phase.

```
nc=28, dL=456
3=0x0, 5=0x0, 6=0x0, A=0, B=0
sS=0x0, sSz=0, sT=0x0, sTz=0
```

An all-zero window also **rules out the pure 8-byte alignment-shift hypothesis**: shifting an all-zero array still yields all zeros. Alignment is a secondary check, not the fix.

---

## 1. Round 1 → Round 2 convergence

| Agent | Round 1 diagnosis | Round 2 vote |
|---|---|---|
| A1 | alignment shift / wrong region | **AGREE** — GOT[0]-primary |
| A2 | genuinely zero-filled; real `.dynamic` one page lower | **AGREE** — GOT[0]-primary, with readable-floor guard |
| A3 | zero-filled; **GOT[0] = `&_DYNAMIC`** | **AGREE** — GOT[0]-primary |
| A4 | wrong 16-byte grid (`gotLo & 0xF == 8`) | **AGREE** — GOT[0]-primary |
| A5 | zero-filled gap/padding | **AGREE** — GOT[0]-primary |
| A6 | wrong anchor; `.dynamic` abuts `.got` at `gBase` | **AGREE** — GOT[0]-primary |
| A7 | zero-filled; wide window + phase scan | **AGREE** — GOT[0]-primary |

**Final tally: 7 / 7 AGREE.** Phase-shift-only plans were demoted because the observed data is zero, not shifted-nonzero.

---

## 2. The fix: ranked plan

### Step 0 — readable-floor guard (all paths)

Compute a safe lower bound `L` for reads. Evidence: T1 at `gBase - 0x3D6FDB` (~20 MB below) succeeded 3/3; the 24 MB crash is the XOM `.text` protection fault.  
**Rule:** every read must satisfy `a >= L`; ban unbounded backward walks. Do not blindly walk toward the ELF header — the ELF base sits below `.text`, and crossing `.text` faults.

---

### Primary — GOT[0] `&_DYNAMIC` pointer (O(1), no backward scan)

On x86-64 ELF, the first GOT slot holds the address of `_DYNAMIC`. `gBase` is the `.got`/`.got.plt` seam, so the `.got.plt` GOT[0] should be at or very near `gBase`.

**Probe:**
1. Read `u64` candidates:
   - `C0 = *(u64*)gBase` (expected `&_DYNAMIC`)
   - `C1 = *(u64*)(gBase - 8)` (tiebreak)
   - optional `C2 = *(u64*)(gBase + 8)` (if seam is shifted)
2. For each non-zero candidate `P`:
   - require 8-byte aligned, canonical user pointer, and `gBase - 0x20000 <= P <= gBase + 0x20000` (a `.dynamic` pointer should be near the GOT).
   - read `[P, P + 0x400)` and parse 16-byte `Elf64_Dyn` pairs.
3. **Validate before accepting:**
   - first `d_tag` in legal range (known `DT_*` / `0x6xxxxxxx` / `0x7xxxxxxx`);
   - `DT_NULL` terminator present within the window;
   - `DT_STRTAB(5)` and `DT_SYMTAB(6)` both present, non-zero;
   - `DT_STRSZ(10)` present and `0 < it < 0x10000` (or `< 0x40000`);
   - `DT_SYMENT(11) == 24` if present;
   - optional strong check: read 16 bytes at `DT_STRTAB` and require printable ASCII (soname / string table head).
4. On success: `dynStart = P`, `dynEnd = P + 16*(nullIdx+1)`, record `DT_STRTAB`, `DT_SYMTAB`, `DT_STRSZ`, `DT_SYMENT`, `DT_HASH`/`DT_GNU_HASH`, `DT_PLTGOT`. Proceed with symbol resolution.

**Why this is primary:** it is the only probe whose first read lands in an already-readable page and whose validation runs *upward* into readable memory. It never crosses `.rodata`/`.text`.

---

### Secondary — bounded backward probe at `gBase`

If GOT[0] is zero or fails validation:

1. Read `[gBase - 0x1000, gBase)` (one page). This is `.dynamic` / `.data.rel.ro` / tail of `.rodata` — all readable; only `.text` below is XOM.
2. Walk backward from `gBase` for a `(0,0)` pair (DT_NULL), then walk 16-byte entries backward/forward around it and validate with the same matcher.
3. Try both address anchorings (`gBase`, `gBase-8`) and both 8-byte parses of the window.
4. Expand cautiously to `[gBase - 0x2000, gBase - 0x1000)`, `[gBase - 0x4000, ...)`, up to a hard cap of **0x10000 (64 KB)**. This stays in the RW segment / readable `.rodata`, far above the ~20 MB XOM boundary.
5. **Never continue toward the ELF header.** If no valid chain is found, stop.

**Note:** `.dynamic` abuts `.got`, so the terminator is expected at the high end (`[gBase-16, gBase)`). A backward walk from `gBase` reconstructs the tag stream correctly even if the array start is not 16-byte aligned to the page.

---

### Tertiary — diagnostics + safe metadata fallback

1. Hex-dump bounded, known-mapped regions:
   - `[gBase - 0x20, gBase + 0x20]`
   - `[gotLo, gotLo + 0x100]`
   - the failed `[dynBase, gotLo)` window
   - `[gBase - 0x1000, gBase)`
2. Log GOT[0]/GOT[1]/GOT[2] candidate values.
3. If available, use the loader's own record: `GOT[1]` → `link_map` → `l_ld` (a `.dynamic` pointer). This avoids layout guessing.
4. Only if a safe readability guard proves the ELF header/PHDR region is reachable, attempt `PT_DYNAMIC` from `base + e_phoff`. **Do not** derive the ELF base by blind backward scanning across `.rodata`/XOM `.text`.
5. If everything fails: emit `T2:MISS` with raw dumps, continue to T3/T4/T5 unchanged. **T2 never gates the fire.**

---

## 3. Safety constraints

- **No unbounded backward scan** from `gBase` toward the ELF header; the XOM `.text` boundary is the 24 MB fault.
- **No wide read across `.text`**. `.rodata` is readable; `.text` is execute-only.
- **No allocations after frame write**; preallocate all buffers and hold refs before any read.
- **T2 is a bonus, not a gate.** A miss must never block the 156c frame fire.
- **Do not claim console evidence** from this document; it is a plan.
- Keep `gotLo = gBase - 0x1960` as a *hypothesis*, not an invariant. The zero window falsifies it as an anchor.

---

## 4. Implementation checklist (`walk0.html`)

- [ ] Preallocate: candidate buffer `0x400`, page buffer `0x1000` (or `0x10000` if doing the capped scan), hex/beacon strings, refs.
- [ ] Compute `gBase`, `gotLo = gBase - 0x1960`, `dynBase = alignDown(gotLo,0x1000)` in-boot; log all as hi:lo.
- [ ] **Primary probe:** read `u64` at `gBase`, `gBase-8`, `gBase+8`; log raw values.
- [ ] For each candidate: bound-check, read `[P, P+0x400)`, parse/validate, log `T2:PRIMARY p=... n=... tags=...`.
- [ ] **Secondary probe:** if primary fails, read `[gBase-0x1000, gBase)`, backward-walk for DT_NULL, parse/validate, log `T2:BACK n=...`.
- [ ] **Tertiary:** bounded hex dumps; log `GOT[0..2]`, failed window; optional `link_map->l_ld`.
- [ ] Preserve existing T1 sentinel abort, T3 canary, T4 frame write, T5 fire, T6 conditional.
- [ ] `T2:MISS` must fall through to T3/T4/T5; never abort the boot on a T2 miss.
- [ ] Add `fsync` after T2 diagnostics before T4.

---

## 5. What each outcome tells us

| Outcome | Meaning | Next |
|---|---|---|
| GOT[0] valid + `.dynamic` parsed | The seam pointer is `&_DYNAMIC`; symbols are now recoverable | Resolve `DT_STRTAB`/`DT_SYMTAB`; proceed to frame fire with symbols |
| GOT[0] zero, secondary finds `.dynamic` at `gBase-16k` | Anchor was wrong, not the parser | Recompute `gotLo` from the found terminator; update the spec |
| GOT[0] zero, secondary misses | Read primitive may be zero-filling, or `gBase` is not the seam | Hex dump first; verify a known-nonzero GOT slot; then decide |
| All probes miss | `.dynamic` is not near `gBase` in this layout | Defer symbols; test register control with the 156c frame (T3-T5) |

**Do not conflate "T2 miss" with "frame failure."** The frame fire is independent.

---

## 6. Progress block

```
┌─ Q200N .DYNAMIC FIX ──────────────────────────────────────────────────┐
│ Problem              all-zero .dynamic window (v11)       [OPEN]     │
│ Root cause           wrong anchor, not phase shift        [7/7]      │
│ Primary fix          GOT[0] -> &_DYNAMIC                  [AGREED]   │
│ Secondary            bounded backward walk at gBase       [AGREED]   │
│ Tertiary             diagnostics / link_map->l_ld         [AGREED]   │
│ XOM constraint       no backward scan across .text        [LOCKED]   │
│ T2 gate status       bonus only; never blocks fire        [LOCKED]   │
│ Implementation       walk0.html                            [PENDING]  │
│ Console test         awaiting user go-ahead                [BLOCKED]  │
│ Kernel R/W           no proven primitive                   [0%]       │
│ Full jailbreak       no proven chain                       [0%]       │
└───────────────────────────────────────────────────────────────────────┘
```