# DUAL-RDR OOM BLOCKER — PS5 14.10 Probe

**Date:** 2026-12-05
**Probe:** `D:\ps5-14.10-research\probes\phase13_webkit\walk0.html`
**Current state:** Reverted to v121 (working single-read baseline)

## The problem

We need **two rdr reads in a single boot** for K1.4 (register-install oracle / 156c frame fire). ASLR randomises T389 each boot, so both reads must happen in one callback. Every attempt to add a second read to the proven single-read callback has failed — the page OOMs before the callback fires.

### What K1.4 needs (all in one boot)

1. **Read T389** — `rdr(gBase+0xC28, 8)` → `rdV(0)` → get `close()` function pointer
2. **Read T389's prologue** — `rdr(t, 12)` → `rdV(0), rdV(6)` → confirm ENDBR64 + find syscall entry
3. **Write 156c frame** at GO+0x40 — ~15 field writes via varr
4. **Fire NE dispatch** — overwrite ne+0x28, call za2.push(1)

Steps 1–2 alone require two rdr cycles. Steps 3–4 need even more code. All must run inside a single setTimeout callback because the OOB primitive is lost on page death.

## The constraint: ~230 chars of callback bytecode

| Probe | Callback chars | Inline RX? | Result | Boots |
|-------|---------------|------------|--------|-------|
| **v121** | **~230** | **Yes** | **T389=0x82ef1ec10 ✅** | **1/1** |
| v122 | ~450 (nested setTimeout) | Yes (outer) | T= arrived, inner OOM | 1/1 |
| v123 | ~300 (nested setTimeout) | Yes (outer) | T= arrived, inner OOM | 1/1 |
| v124 | ~120 (no RX, chained rdr) | **No** | **E4→OOM, 0/12** | 0/12 |
| v125 | ~310 + diagnostic beacon | Yes | E4+V125→OOM | 0/1 |
| **v126** | **~230 (exact v121 revert)** | **Yes** | **T389=0x83b07ac10 ✅** | **1/1** |
| v127 | ~310 (RX + second rdr) | Yes | E4→OOM | 0/1 |
| v128 | ~202 (compact RX + second rdr) | Yes (compact) | E4→OOM | 0/4 |

### Key observations

1. **v121/v126 work reliably** (~36% per boot, ~230 chars, single rdr + inline RX + beacon)
2. **v124 is 0/12 despite being the SHORTEST** (120 chars, no inline RX) — the inline RX is somehow load-bearing
3. **v128 at ~202 chars (UNDER v121's 230) still fails 0/4** — the second rdr call itself is the problem, not the callback size
4. **Nested setTimeout kills the page** (v122, v123) — scope pinning holds gotViaOOB's scope chain alive during the inner timer wait; the memory watchdog fires
5. **Extra beacons in gotViaOOB kill the page** (v125) — `bs('V125')` before setTimeout was one allocation too many

### Why inline RX is load-bearing (hypothesis)

The inline RX restores varr's ArrayBuffer metadata (backing store pointer + length) to the original heap address. Without RX, varr's metadata points into the GOT (a non-heap address). JSC's lazy compilation threshold (~100-150 chars) may eagerly compile callbacks under that size, and v124's 120-char callback triggers eager compilation — adding its bytecode to gotViaOOB's parse-time memory footprint. v121's 230-char callback is above the threshold → lazy compilation → deferred bytecode → page survives. **However**, v128 at 202 chars (above the threshold) also failed, so this hypothesis alone doesn't explain everything.

### Why the second rdr might be inherently fatal

Even at ~202 chars (v128, under v121's proven 230), adding a second rdr fails. The second rdr writes to h0 at d2+0x10..0x1B (redirecting varr AGAIN after RX restored it). The wr6 call inside rdr allocates stack frames and loop variables. At +10ms callback execution time, the heap may have exactly enough room for ONE rdr+rdV+RX cycle but not two.

## The working callback (v121/v126, ~230 chars)

```javascript
setTimeout(function(){
  rdr(vt+0x106000+0xC28,8);     // redirect varr → GOT[389]
  var t=rdV(0);                  // read T389
  // inline RX: restore varr
  for(var i=0;i<6;i++)h0[d2+0x10+i]=omv[i];
  h0[d2+0x18]=oml&0xFF;h0[d2+0x19]=(oml>>8)&0xFF;
  h0[d2+0x1A]=(oml>>16)&0xFF;h0[d2+0x1B]=(oml>>24)&0xFF;
  bs('T389='+hex(t));
},10);
```

## The gotViaOOB scope (lines 300-324)

```javascript
function gotViaOOB(dist){bs('E4');
  // ... try-loop finds d2 (adjuster scan)
  // ... marker search finds varr (PF or SP match)
  var omv=[];for(var i=0;i<6;i++)omv.push(h0[d2+0x10+i]);var oml=rd4u(d2+0x18);
  window.__pf=null;window.__sp=null;
  // null 14 dead objects
  function rdr(a,l){wr6(d2+0x10,a);h0[d2+0x18]=l&0xFF;h0[d2+0x19]=(l>>8)&0xFF;h0[d2+0x1A]=0;h0[d2+0x1B]=0;}
  function rdV(o){var v=0;for(var i=0;i<6;i++)v+=varr[o+i]*Math.pow(256,i);return v;}
  setTimeout(function(){ /* THE CALLBACK */ },10);
}
```

Captured scope variables: d2, h0, varr, omv, oml, rdr, rdV, wr6, rd6, vt, sa, bs, hex.

## What has NOT been tried

### A. Global function for stage 2 (break scope pinning)

Define a global `stage2` function OUTSIDE gotViaOOB. The callback stores T389 to a global (`window._t=t`), exports rdr/rdV to globals (`window._R=rdr;window._V=rdV`), then calls `setTimeout(stage2,10)`. Since stage2 is global, its closure doesn't pin gotViaOOB's scope → GC can run during the wait.

**Problem:** rdr/rdV themselves close over gotViaOOB's scope (d2, h0, varr, wr6). Exporting them to window means the global reference holds gotViaOOB's scope alive anyway. BUT — the gotViaOOB scope is NEEDED (d2, h0, varr are live). The issue in v122/v123 was that ALL the nulled dead objects' scope slots were pinned. If stage2 itself has no closure into gotViaOOB, the pending timer only holds stage2 (small global closure) + the exported function refs (which DO hold the scope). Net memory should be similar to v122/v123.

**Untested variation:** export ONLY the primitives as globals (d2, h0, varr as Numbers/refs, not the closures), and have stage2 call wr6/rd6 directly (they're already global). Then rdr/rdV inside the callback are defined inline (no captured scope). This might let the gotViaOOB scope die.

### B. eval() deferred compilation

Store the second-read code as a string literal in the callback. After the first read + RX, `eval(code)`. The eval compiles at call time, so it doesn't inflate the callback's parse-time bytecode. The callback's OWN bytecode stays at ~230 chars (the first read + RX + eval call), and the eval payload compiles separately.

```javascript
var S='rdr(t,12);var p0=rdV(0),p6=rdV(6);bs("P:"+hex(p0)+","+hex(p6))';
// In callback after RX:
eval(S);
```

**Risk:** eval() might not see rdr/rdV (they're gotViaOOB-scoped function declarations, not globals). Direct eval in non-strict mode should see the enclosing scope. Needs testing.

### C. Encode T389's low bits in a cross-boot oracle

T389's low 12 bits are ALWAYS 0xC10 (confirmed: 4 boots). The upper bits change with ASLR. If we can read T389's upper bits from another source that doesn't require a rdr cycle, we could COMPUTE T389 without reading GOT[389].

T389 is `close()` from libkernel. libkernel's base = T389 - offset_of_close_in_libkernel. The offset within libkernel is fixed. If we can find ANY other libkernel function pointer in the GOT, we can compute T389 from it: `T389 = other_libkernel_ptr + (close_offset - other_offset)`.

If another libkernel pointer is already known at a FIXED offset from gBase (and we just need to read one GOT entry for THAT), we're back to one rdr. But this just replaces one GOT read with another — same constraint.

**Better:** if the VT address leaks libkernel's ASLR slide somehow. VT is WebKit's vtable (different library). No known correlation.

### D. Skip the prologue read entirely

The 156c frame needs RIP = T389 + 0x08. This assumes `close()` starts with ENDBR64 (4 bytes) then has the syscall entry at +0x08. If this is ALWAYS true for FreeBSD libkernel's `close()`, we can skip reading the prologue and hardcode +0x08.

**Evidence:** T389's low 12 bits (0xC10) are stable across boots. The function's internal layout is fixed (same binary). The +0x08 offset was derived from the MASTER plan, not from a probe reading. If the plan is correct, we never need the second read at all.

**Risk:** If the plan's +0x08 is wrong, we crash the console (safe — just reboots — but wastes boots).

### E. NE dispatch from WITHIN the single-read callback

The current gotViaOOB code has no NE dispatch variables (ne, za2). These were in pre-v91 probes. If we bring NE dispatch BACK into the gotViaOOB scope, the callback could: read T389 → RX → write frame fields to h0 (which overlaps the frame area at GO+0x40 via known offsets) → fire dispatch. All in ~230 chars.

**Problem:** Writing the 156c frame needs ~15 field writes. Even with compact writes, that's 200+ chars. Plus the rdr+rdV+RX (~100 chars) + dispatch fire (~30 chars). Total ~330+ chars. Too much.

### F. Pre-compute frame fields, hardcode in the callback

Most 156c frame fields are CONSTANTS (rax=6, rdi=999, magic=0x480, type=0x10000, etc.). The only VARIABLE field is RIP = T389 + 0x08. If we write all constant fields BEFORE the callback (during gotViaOOB's synchronous execution, using rdr to point varr at GO+0x40), then the callback only needs to: read T389, compute RIP, write ONE field (RIP at frame offset 0xE0-0x40=0xA0), fire dispatch. That might fit in ~230 chars.

**Requires:** rdr in gotViaOOB's body (before setTimeout) to write constants, then inline RX, then setTimeout callback for the variable field + dispatch.

## Cross-boot T389 values (all low 12 = 0xC10)

| Boot | VT | T389 |
|------|-----|------|
| v121 | 0x804aadb28 | 0x82ef1ec10 |
| v122 | 0x834f1db28 | 0x83e9cac10 |
| v123 | 0x828e29b28 | 0x830966c10 |
| v126 | 0x822479b28 | 0x83b07ac10 |

## Fixed addresses (cross-boot stable)

```
es:     0x10003069F0
jR:     0x10001c8230
RFSP:   0x1000306ad8
R40:    0x1000306a40
GO:     0x10004f8d68   (but v15 showed 0x10004fe868 — may differ)
RegFile: 0x1000300000  (UNTOUCHABLE)
gBase:  VT + 0x106000
```

## Recommended next step

**Option D (skip prologue read) is the fastest path.** If T389+0x08 is the correct syscall entry for `close()`, we don't need a second rdr at all. The single-read callback (v121 pattern) reads T389, then writes the frame and fires dispatch — all using T389 as a known value.

The callback would need: rdr(T389) + rdV + RX + frame writes + dispatch fire. That's still too many chars for one callback. So combine with **Option F**: write constant frame fields in gotViaOOB's body (synchronously, before setTimeout), leave only the RIP field + dispatch for the callback.

**Test plan:**
1. Verify T389+0x08 is correct by reading the prologue in a separate diagnostic probe (just beacon T389's first 16 bytes — this is what v121-v128 were trying to do)
2. OR trust the MASTER plan's +0x08 and attempt the frame fire directly (saves boots but risks a crash if wrong)
