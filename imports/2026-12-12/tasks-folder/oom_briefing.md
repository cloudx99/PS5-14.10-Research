# PS5 14.10 Probe OOM Crisis — Agent Briefing

## The problem

A single-page JavaScript probe (`walk0.html`, ~400 lines) runs in the PS5 browser (~2 MB JS heap). It triggers a FontFace UAF to get arbitrary read/write, then needs to parse an ELF `.dynamic` section to resolve symbol names. **Every version since v59 (10 versions) OOMs before the ELF parsing code executes.** The ELF code itself is ~25 lines of synchronous rdr/rdV/RX calls with zero allocation — the problem is the infrastructure that runs before it.

## Constraints

- **No BigInt** — hangs the PS5 browser. All arithmetic is Number-only (48-bit).
- **No Workers, no WASM** — unavailable on PS5 14.10 browser.
- **No JIT** — JIT compiler confirmed dead. LLInt only.
- **~2 MB heap** — the PS5 browser's JS heap is extremely small.
- **No page reload trick** — the UAF primitive is lost on reload.
- **No localStorage persistence of primitives** — only simple key/value strings survive.
- **GC needs cooperative scheduling** — without setTimeout breaks, GC never collects.
- **Synchronous XHR for beacons** — `bs()` creates XMLHttpRequest objects.

## Probe architecture (what consumes memory)

The probe runs in phases, each in a setTimeout chain:

### Phase 1: UAF trigger + spray (~250 KB)
```
window.__pf = 300 × Uint8Array(192)   = ~57 KB   (pre-fill spray)
window.__sp = 1024 × Uint8Array(192)  = ~192 KB   (main spray)
FontFace objects, style element, prototype manipulation
```

### Phase 2: CSS oracle + self-scan (~30 KB)
```
bufs[]        — leaked buffer references (N × [Uint8Array, number, number])
faces[]       — FontFace objects (heavy WebKit internals, maybe 20-50 KB)
preEngine[]   — 192-number snapshot of h0
readBytes/readQ/read32/setR/chk — 5 function objects (~5 KB bytecode)
String allocations from CSS parsing (parseCSS)
```

### Phase 3: Cell scan + expand + OOB (~10 KB)
```
BQ[]          — 201 search addresses
initScan/next/scanB/expand/testOOB — 5 function objects (~5 KB bytecode)
forged[]      — 192-element snapshot (local to expand, GC-able after)
```

### Phase 4: gotViaOOB — establish rdr/rdV/RX primitives
```
varr          — one Uint8Array(192) kept from __pf or __sp
h0            — the OOB buffer (192 bytes, shared with bufs[0][0])
rdr/rdV/RX    — 3 small functions
omv/oml       — saved original values (7 numbers)
```

**After Phase 4, only h0, varr, rdr, rdV, RX, and a few scalars are needed.** Everything else is dead weight.

### Phase 5: setTimeout(150ms) — NE/JF/GO scan + DYN payload
```
NE scan:  7 rdr/rdV/RX cycles (zero allocation)
JF scan:  h0 marker search + fallback rdr with 64KB reads (zero allocation)
GO read:  1 rdr/rdV/RX cycle
DYN code: ~15 rdr/rdV/RX cycles + 1 beacon
```

## What we've tried (v59–v68, ALL OOM)

| Version | Strategy | Result |
|---------|----------|--------|
| v59 | 8 entries/boot | 4/6 OOM (33% success) |
| v60 | 5 entries/boot | ALL OOM |
| v61 | GC cleanup + setTimeout(50ms) | 4/11 clean (36% — BEST) |
| v62 | Counter-after-beacon | ALL OOM |
| v63 | JPSCAN to outer, 1/boot | ALL OOM |
| v64 | setTimeout 300ms, more nulling, IIFE | ALL OOM |
| v65 | Dynamic resolution, no GO copy/gc/dispatch | OOM after 8 beacons |
| v66 | Drop pre-gBase + setTimeout(100ms) + ELF | ALL OOM (zero DYN beacons) |
| v67 | Strip 4 infra beacons + synchronous DYN | ALL OOM (dies after PL) |
| v68 | Null 14 objects before 150ms GC window | Still OOM |

**v61's 36% success rate** is the best we've achieved. It had GC cleanup + a setTimeout break. But even that is unreliable.

**v68** nulled `preEngine, BQ, bufs, faces` + 10 dead function objects BEFORE the 150ms setTimeout. Still OOMs. This means either:
1. The GC isn't collecting during the 150ms window, OR
2. The nulled objects + 150ms aren't enough — the REMAINING live objects + code bytecode still exceed the heap limit

## What's still alive after v68's cleanup (at setTimeout callback start)

**Cannot be freed (needed by payload):**
- `h0` — 192-byte OOB buffer (Uint8Array + ArrayBuffer)
- `varr` — 192-byte read buffer (Uint8Array + ArrayBuffer)  
- `rdr`, `rdV` functions (defined in gotViaOOB scope)
- `omv` (6-number array), `oml` (integer)
- `d2` (integer offset), `vt`, `sa`, `dist` (integers)
- `rd6`, `wr6` (functions, used by rdr and JF scan)

**Cannot be freed (scope chain overhead):**
- The closure scope chain from phase → setTimeout → setTimeout → setTimeout. Even though the variables in these scopes are nulled, the SCOPE OBJECTS themselves persist because the line-318 closure captures them. JSC scope objects have fixed overhead per scope level.
- Global function objects: `bs`, `bh`, `hex`, `hx`, `le48`, `wr48`, `put32`, `align256`, `parseCSS`, `start`, `phase` — these are small but their bytecode lives in the heap.

**Unknown:**
- JSC internal structures: source strings, bytecode for all 400 lines (even dead code), compiled regexp state, scope chain metadata.
- WebKit DOM overhead: the `<pre id="O">` element, the document, stylesheets.
- The FontFace prototype modification (Object.defineProperty at line 30) — does it keep the getter function alive?

## The fundamental tension

The UAF + spray needs ~250 KB of arrays to work reliably. The CSS oracle + cell scan needs ~40 KB of objects + functions. These phases complete, leaving the primitives, but their BYTECODE and SCOPE CHAIN overhead persists even after nulling all variables. On a 2 MB heap, we're trying to run a 400-line program where only ~25 lines of payload matter.

## Questions for the agents

1. **Can we split the probe into two loads?** Phase 1-4 establishes the primitives. The key outputs are: `d2` (integer), `vt` (integer), `sa` (integer), `dist` (integer), `omv` (6 bytes), `oml` (integer), and the IDENTITY of `varr` (which PF/SP index it is) and the OOB offset relationship. Could we store these in localStorage, reload the page (a MUCH smaller page with only the DYN code), and reconstruct h0/varr from the spray? The problem: a reload destroys all JS objects including the TypedArrays. The UAF-corrupted heap state is gone.

2. **Can we reduce the spray?** K=1024 → 512 or 256? PF=300 → 100? This risks lowering the UAF success rate but frees 50-150 KB.

3. **Can we eliminate the CSS oracle entirely?** After the OOB primitive is established (Phase 3-4), the CSS oracle functions (readBytes/readQ/read32/setR/chk/parseCSS) are dead code. But their bytecode is already compiled. Could we avoid defining them at all — use a completely different oracle for Phase 2? The CSS oracle is used for: (a) self-scan to find h0's address, (b) chain walk to find vt, (c) cell scan. Could any of these be done with a lighter technique?

4. **Can we use `eval()` or `new Function()` to defer compilation?** Instead of having 400 lines all parsed at load time, store the DYN payload as a string and eval() it only after cleanup. This way JSC doesn't compile the DYN bytecode until it's needed, potentially freeing the parse trees of the earlier code.

5. **Can we use iframe isolation?** Create an iframe, run the UAF/spray/scan in it, extract the primitives (d2, vt, sa, varr identity), destroy the iframe (freeing its heap), then reconstruct the primitives in the parent page? Problem: the OOB-corrupted TypedArrays live in the iframe's heap and would be destroyed.

6. **Can the DYN payload piggyback on an already-proven lighter probe?** v42 (the FILE oracle probe) worked at 41% with scope redirect + dispatch (much heavier than DYN reads). What was different about v42's memory footprint? v42 was ~300 lines vs current ~400 lines.

7. **Is there a way to resolve the symbol WITHOUT parsing .dynamic?** We know T389 = close (GOT index 389). We need fflush's GOT index. Alternative: blind-scan the SceLibc GOT group (entries in the 0x82xxx page range) for a function that behaves like fflush when called with a fake FILE struct. This was the v42 approach. Can we complete that approach instead of the ELF parsing approach?

8. **Can we shrink the probe's source code?** Minification reduces source string size in memory. JSC stores source strings for error reporting. 400 lines of readable code → maybe 100 lines of minified code. Variable names like `preEngine` → `pE`. Function names → single letters. Remove all comments. This saves source string memory but not bytecode.

## File location

The probe is at: `D:\ps5-14.10-research\probes\phase13_webkit\walk0.html`

## Key primitives (for understanding the code)

```javascript
// rdr(addr, len) — redirect varr's backing store to read `len` bytes at `addr`
function rdr(a,l){wr6(d2+0x10,a);h0[d2+0x18]=l&0xFF;h0[d2+0x19]=(l>>8)&0xFF;h0[d2+0x1A]=0;h0[d2+0x1B]=0;}

// rdV(offset) — read 6 bytes from varr at offset, return as Number
function rdV(o){var v=0;for(var i=0;i<6;i++)v+=varr[o+i]*Math.pow(256,i);return v;}

// RX() — restore varr's original backing store (undo rdr)
var RX=function(){for(var i=0;i<6;i++)h0[d2+0x10+i]=omv[i];h0[d2+0x18]=oml&0xFF;...};

// h0 — OOB Uint8Array that can read/write beyond its declared 192-byte size
// varr — normal Uint8Array whose backing store pointer we redirect via h0
// d2 — offset within h0 that points to varr's metadata (backing store ptr + length)
```

## The DYN payload (what needs to run, ~25 lines)

```javascript
var wkB = Math.floor((gBase - 0x3353B28) / 0x1000) * 0x1000;  // WebKit base
rdr(wkB, 64);  // read ELF header
// verify ELF magic: 0x7F 'E' 'L' 'F'
// read e_phoff, e_phentsize, e_phnum from header
// scan program headers for PT_DYNAMIC (type=2)
// scan .dynamic entries for DT_STRTAB(5), DT_SYMTAB(6), DT_JMPREL(23)
// read .rela.plt entry for GOT slot 389
// extract symbol index from r_info >> 32
// read .dynsym entry for that symbol
// read symbol name from .dynstr
// beacon the result
```

This is ~15 rdr/rdV/RX cycles. Each cycle writes 10 bytes to h0, reads 6 bytes from varr, writes 10 bytes back. Zero heap allocation.
