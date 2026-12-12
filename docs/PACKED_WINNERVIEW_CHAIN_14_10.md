# Packed-Winnerview Exploit Chain (PS5 14.10)

> **Last updated:** 2026-12-12

Second WebKit exploit chain targeting the PS5 14.10 browser (Safari/WebKit 610+,
LLInt only, JIT dead). Operates alongside the walk0.html FontFace UAF chain but
uses a different vulnerability class: **MetadataTable overflow via packed object
corruption** in JSC's bmalloc/MetadataTable infrastructure.

## Architecture

```
DNS hijack (manuals.playstation.net)
  -> HTTPS server serves exploit pages
    -> WebKit MetadataTable overflow
      -> Heap spray (FontFace + string pairs)
        -> Calibrated slot reclaim
          -> Packed object self-read (arb R/W)
            -> Native function dispatch (ROP)
```

### Infrastructure

| Component | Detail |
|-----------|--------|
| DNS hijack | `dns_hijack.py` on UDP 53, redirects `manuals.playstation.net` A record to host IP |
| HTTPS server | `host.py` serves `/document/en/ps5/` with self-signed cert (PS5 accepts after warning) |
| Beacon logging | POST `/beacon/<tag>` from JS, host logs to `D:\ps5-14.10-research\logs\galberik_host_*.log` |
| Firmware detection | `/src/firmware/offsets/14.10.js` + `/src/firmware/calibration/14.10.js` loaded at runtime |

### Exploit Flow

1. **BOOT** -- page loads, reads firmware offsets and calibration
2. **SETUP** -- allocates `STREAM_PAIR_COUNT` independent JSC contexts with getter pairs, pregrown dash arrays, and header structures
3. **TRIGGER** -- arms the MetadataTable overflow via FontFace spray (`FACE_CARRIER_COUNT` faces)
4. **MIX_DONE** -- strings and dash copies placed at known offsets
5. **WINNER** -- scanner finds the corrupted table entry; reports `idx`, `table`, `wrapper`, `tableOff`, `stringIdx`, `dashIdx`
6. **CAL (calibration)** -- baseline scan, drop/add cycle to locate the target page boundary (`page0`, `slot`, `table`)
7. **STRING_SCAN** -- scans for the calibrated string index hit in the reclaimed packed object
8. **SPLIT_TARGET** -- branches to string or dash path based on which scan found a hit; loads `payload.js` for post-exploitation

## Spray Parameters

| Parameter | Current Value | ZigZag Value | Notes |
|-----------|--------------|-------------|-------|
| `STREAM_PAIR_COUNT` | 1700 | 800 | Number of independent JSC contexts |
| `FACE_CARRIER_COUNT` | 1400 | 300 | FontFace spray objects; reduced from 2000 for OOM |
| `STRING_CHAR_COUNT` | 60 | 60 | Characters per spray string |
| `HASH_TABLE_SIZE` | 0x400000 | 0x400000 | 4 MiB hash table |
| `earlyStringIdx` | 1509 | 1523 | Calibration: expected string index |
| `earlyDashIdx` | 1509 | 1527 | Calibration: expected dash index |
| `stageBiasCells` | 11 | 11 | Stage bias for cell alignment |
| `winnerAnchor` | 41 | 41 | Anchor index for winner scan |
| `postChecks` | 72 | -- | Validation checks after split |

The different spray counts (1700/1400 vs 800/300) produce different heap layouts, which
is why the calibration indices differ. Both configurations use the same underlying
offsets -- the MetadataTable structure positions are identical.

## 14.10 Offsets

Verified against dump/14.10 (Neko.1400). libkernel offsets aligned with 14.00
(same build, confirmed by runtime `errno_ptr & 0xfff = 0x890`).

```
wk_client_ap:          0x324db28
wk_function_ap:        0x3145ab0
wk_function_slot2:     0x7e0b60
wk_fake_client_vtable: 0x324d8a0
wk_pivot:              0x2ab821e
wk_capture:            0x2ab81fb
wk_ret:                0x1750
wk_pop_rax_ret:        0x3c71e
wk_pop_rdi_ret:        0x288b2
wk_pop_rsi_ret:        0x1ee7a
wk_pop_rdx_ret:        0x29420c
wk_pop_rcx_ret:        0x80537
wk_pop_r8_ret:         0x8ce1c
wk_pop_r9_ret:         0x80536
wk_store_rax_ret:      0x385af
wk_pop_rsp_ret:        0xa1488
wk_errno_got:          0x3352240
wk_strerror_got:       0x3352260
lk_errno:              0xf890
lk_close:              0x1c500
lk_notify:             0x49a0
```

## Branch Routing

After STRING_SCAN, the exploit branches:

- **String branch**: STRING_SCAN finds a hit at the calibrated index. All pre-checks
  pass (`add=1|reg=1|det=1|car=1|b4=1|b5=1|src=1`). This is the reliable path.
- **Dash branch**: STRING_SCAN finds no hit; falls back to dash array reclaim. Less
  reliable, often produces `EARLY_PLAN_GEOMETRY_DRIFT`.

The ZigZag-style overwrite (`early_string_index = idx`) is applied on every run,
using the actual winner index to recalibrate the geometry for the next attempt.

## Verdict Types

| Verdict | Meaning | Frequency |
|---------|---------|-----------|
| `PACKED_CLEANUP_UNSAFE\|err=WEAKPTR_SHAPE_FIRST\|mk=0` | String branch hit, all pre-checks pass, but packed object at target slot lacks expected WeakPtr shape marker | ~50% of runs |
| `EARLY_PLAN_GEOMETRY_DRIFT\|branch=dash` | Dash branch fallback, geometry mismatch between expected and actual layout | ~33% of runs |
| `PACKED_CLEANUP_UNSAFE\|err=STAGE_ADDRESS_VALIDATION` | String branch hit, pre-checks pass, but stage address doesn't match expected allocation | ~17% of runs |

### mk=0 Blocker (Current)

The primary blocker. On every string branch run:
1. WINNER scan succeeds (finds corrupted table entry)
2. CAL cycle completes (page boundary located)
3. STRING_SCAN finds a hit at the calibrated index
4. All pre-checks pass: `add=1|reg=1|det=1|car=1|b4=1|b5=1|src=1`
5. **mk=0**: the packed object at the pivot address does not have the expected WeakPtr shape marker byte

This means the spray layout is correct and the reclaim is hitting the right region,
but the specific object that lands at the target slot is not a WeakPtr-tagged allocation.
The shape marker is a single byte check that distinguishes WeakPtr objects from other
bmalloc allocations in the same size class.

Possible causes:
- Heap fragmentation placing a non-WeakPtr object in the target slot
- Different object layout in 14.10 vs the version the exploit was calibrated against
- Timing: the WeakPtr object is allocated but then freed before the scan reads it

## OOM Mitigation

The PS5 browser has limited heap (~256 MiB for the WebProcess). The original spray
parameters (STREAM_PAIR_COUNT=1700, FACE_CARRIER_COUNT=2000) caused frequent
out-of-memory crashes during the face spray phase.

Reducing FACE_CARRIER_COUNT to 1400 eliminated most OOM crashes while maintaining
the same calibration geometry. The heap footprint is approximately:

```
Strings: 1700 * 60 chars * ~80 bytes/string = ~8 MiB
Faces:   1400 * ~200 bytes/face             = ~0.3 MiB
Contexts: 1700 * ~4 KB/context              = ~7 MiB
Overhead: hash tables, dash arrays, etc     = ~20 MiB
Total: ~35 MiB (within budget)
```

## Comparison with walk0.html FontFace UAF Chain

| Aspect | walk0 (FontFace UAF) | galberik (Packed Winnerview) |
|--------|---------------------|-----------------------------|
| Vulnerability | CVE-2026-43715 CSSFontFace UAF | MetadataTable overflow via packed object |
| Entry | Same DNS hijack infrastructure | Same DNS hijack infrastructure |
| Arbitrary read | CSS oracle + TypedArray redirect | Packed self-read (not yet achieved) |
| Arbitrary write | OOB via corrupted ArrayBuffer | Packed object overwrite (not yet achieved) |
| KASLR defeat | VT pointer leak from UAF'd object | Via packed self-read (not yet achieved) |
| Native dispatch | JSType morph (confirmed v312) | Via ROP chain (not yet achieved) |
| Current stage | SROP frame construction | SPLIT_TARGET reached, mk=0 blocker |
| Reliability | 90+ boots, every boot | SPLIT_TARGET every boot, mk=0 blocks pivot |

## ZigZag Research Comparison

The ZigZag V14.00-v14.23-Research repo uses the same packed-winnerview approach with
different spray parameters. Key differences:

- **Offsets**: Identical to ours (same WebKit build across 14.00-14.23)
- **Spray**: 800 pairs / 300 faces (much smaller than our 1700/1400)
- **Calibration**: earlyStringIdx=1523, earlyDashIdx=1527 (different due to spray size)
- **Branch routing**: Same ZigZag-style overwrite pattern

The smaller spray may avoid OOM but reduces the probability of a clean reclaim.
Our larger spray consistently reaches SPLIT_TARGET but hasn't resolved mk=0.

## Files

| Path | Purpose |
|------|---------|
| `document/en/ps5/index.html` | Main exploit page (OverDrive UI theme) |
| `document/en/ps5/src/core.js` | Logger, beacon infrastructure |
| `document/en/ps5/src/webkit/arw.js` | Spray, calibration, branch routing, pivot |
| `document/en/ps5/src/firmware/offsets/14.10.js` | 14.10 WebKit/libkernel offsets |
| `document/en/ps5/src/firmware/calibration/14.10.js` | Spray geometry calibration |
| `document/en/ps5/src/firmware/impl.js` | Firmware-specific implementation helpers |
| `document/en/ps5/src/native/boot.js` | Native bootstrap after pivot |
| `document/en/ps5/src/native/rop.js` | ROP chain construction |
| `document/en/ps5/src/native/call.js` | Native function call wrappers |
| `document/en/ps5/src/native/arena.js` | Heap arena management |
| `document/en/ps5/src/userland.js` | Userland primitives (file I/O, syscalls) |
| `document/en/ps5/src/poc/payload.js` | Post-exploitation payload |

## Log Evidence

From `galberik_host_20261212_025122.log` (18 runs):

```
9x PACKED_CLEANUP_UNSAFE|err=WEAKPTR_SHAPE_FIRST|mk=0
6x EARLY_PLAN_GEOMETRY_DRIFT|branch=dash
3x PACKED_CLEANUP_UNSAFE|err=STAGE_ADDRESS_VALIDATION|mk=0
```

All string branch runs pass every pre-check. CalIndex drifts between 1498-1598
across runs, showing heap layout variability. The page boundary (`page0`) is
consistently at `0x1001aXX000` with the target table at `page0 + 0xd0`.
