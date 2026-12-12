# XOM Blocker — Finding setcontext on PS5 14.10

**Date:** 2026-12-05
**Probe:** `D:\ps5-14.10-research\probes\phase13_webkit\walk0.html`
**Status:** v153 LIVE — .dynamic search DEAD after 16 boots (v137–v152); pivoted to .dynstr string search for "sigret"

> **Review correction (2026-12-05):** this document is not ratified as written. The 7-agent check in `V129_V136_CRITIQUE_REVIEW.md` found: `GOT[0..2]` was read but never dereferenced, so "Full RELRO / no link_map" is an inference, not a measurement; T374 is GOT[374], `T389-0x380`, and behaviorally a context-restore function, so "setcontext is NOT in WebKit's GOT" is unsupported as written; v138 `DT_DEBUG` returned `0x-1` on three boots, and `DT_DEBUG` is normally a main-executable field. Treat `.dynamic` as found, but the `link_map` route as unvalidated; the useful path is `DT_SYMTAB`/`DT_STRTAB` -> `.dynstr`, or a `link_map` obtained from the main executable.

## The problem

We need **setcontext's address** to fire the register-install frame. setcontext is in **libkernel**, but:

1. **setcontext is NOT in WebKit's GOT** (v133: only 5 libkernel entries — GOT[374,386,387,388,389])
2. **libkernel .text is Execute-Only** (v134: `rdr(T389, 16)` → SEGV, page killed)
3. **Pages around .text are all unreadable** (v135: pg-0x1000 SEGV; v136: pg+0x1000 SEGV)
4. **Full RELRO — no reserved GOT entries** (v136: GOT[0,1,2] all resolved function pointers)

## .dynamic search (v137-v142): FALSE POSITIVES → corrected offsets

v137's 16 MB backward scan found two groups of entries matching DT_* tag patterns at VT+0x103800..VT+0x104800. v141 diagnostic dump revealed Group 2 (tags 1-12 in perfect sequential order) is .data.rel.ro content, not real .dynamic. v142 confirmed Group 1 (7 standard tags at VT+0x1039B0) has d_vals pointing only ~200 KB from VT (.rodata pointers), and found ZERO SCE tags (byte[3]=0x61) in the entire 4096-byte range.

**However**, Group 1's d_val offsets from WebKit_base ARE plausible (~49 MB into the binary, all within 300 KB of each other): .dynstr → .rela → .dynsym. v143 tests whether these are the REAL .dynsym/.dynstr/.rela by walking the full relocation chain to resolve GOT[374]'s symbol name.

**Fixed offsets (from v142, Group 1 d_vals):**
- SY (.dynsym) = VT - 0x3004DE
- ST (.dynstr) = VT - 0x343511
- RA (.rela) = VT - 0x32A93D
- No DT_JMPREL — PLT relocations merged into DT_RELA
- No SCE tags — PS5 WebKit uses standard ELF tags only

## What IS proven

| Fact | Evidence |
|------|----------|
| T389 = close (syscall 6), low12 = 0xC10 | 16/16 boots |
| Forge chain works (this=sa+0x1FC0) | v132: d=1, VF:rp confirmed |
| CSS dispatch fires any ENDBR64 target | v131/v132 |
| gBase = VT + 0x106000 (readable) | All versions since v121 |
| GOT[0..499] scanned, 5 libkernel hits | v133 |
| rdr to .text → SEGV (XOM) | v134: T beacon then death |
| rdr to pg-0x1000 → SEGV | v135: T beacon then death |
| GOT[0,1,2] = resolved functions (no link_map) | v136: G0=0x82f534e10, G1=0x82f544710, G2=0x82f52a640 |
| pg+0x1000 unreadable | v136: callback SEGV/OOM, no UP beacon |
| Full RELRO confirmed (no reserved GOT entries) | v136: all 3 are code addresses |
| .dynamic at gBase - 0x2300: FALSE POSITIVE | v137 hit .data.rel.ro; v141/v142 invalidated both groups |
| Group 1 d_vals → plausible .dynsym/.dynstr/.rela | v142: ~49 MB into WebKit, 300 KB apart. v143 tests them |
| Arbitrary R/W of DATA memory works | v129+: synchronous dual-rdr proven |

## libkernel memory layout (what we know)

```
T389 = close(), page offset 0xC10
pg = T389 - 0xC10 (page containing close)

Known .text addresses (all on page pg):
  T389 - 0x380  (GOT[374], page offset 0x890)
  T389 - 0x190  (GOT[388], page offset 0xA80)
  T389 - 0xE0   (GOT[386], page offset 0xB30)
  T389 - 0x90   (GOT[387], page offset 0xB80)
  T389           (GOT[389]=close, page offset 0xC10)

XOM/unreadable pages confirmed:
  pg-0x1000 — SEGV (v135)
  pg        — .text XOM (v134 SEGV)
  pg+0x1000 — SEGV (v136 callback death)

All 3 pages around .text are unreadable. libkernel's ELF header
unreachable by naive scan. Must use link_map chain instead.
```

## WebKit data segment layout (measured)

```
VT - 0x343511  — .dynstr (Group 1 d_val, ~49.0 MB into WebKit)
VT - 0x32A93D  — .rela   (Group 1 d_val, ~49.2 MB into WebKit)
VT - 0x3004DE  — .dynsym (Group 1 d_val, ~49.3 MB into WebKit)
VT + 0x000000  — .rodata (vtables, typeinfo)
VT + 0x103800  — .data.rel.ro (false .dynamic groups: G1 at +0x1B0, G2 at +0x4A0)
VT + 0x106000  — gBase (.got.plt start)
```

## Path to setcontext: Option B (WebKit .dynamic → link_map)

**STATUS: v140 LIVE — resolving GOT[374] symbol name via .rela.plt → .dynsym → .dynstr**

### Approach (revised after v141/v142)

DT_DEBUG path is DEAD — WebKit is a shared library. The v137/v138 ".dynamic" was a FALSE POSITIVE — both entry groups at VT+0x103800..VT+0x104800 are .data.rel.ro content (v141: sequential tags 1-12; v142: d_vals ~200 KB from VT). No SCE tags exist.

Group 1's d_val pointers ARE plausible as .dynsym/.dynstr/.rela addresses (~49 MB into WebKit). v143 tests them by walking the full relocation chain to resolve GOT[374]'s symbol name.

**Fixed offsets (from v142, Group 1 d_vals — UNVALIDATED until v143):**
- .dynsym = VT - 0x3004DE
- .dynstr = VT - 0x343511
- .rela = VT - 0x32A93D
- DT_PLTRELSZ at .dynamic buffer offset 472

### Probe history

| Boot | Version | Goal | Result |
|------|---------|------|--------|
| v134 | XOM test | Read T389's prologue bytes | SEGV — .text is XOM |
| v135 | ELF scan | Read pg-0x1000 (below .text) | SEGV — also unreadable |
| v136 | GOT[0..2] | Check for reserved GOT entries / link_map | GOT[0,1,2] all code addrs. pg+0x1000 also dead |
| **v137** | **.dynamic scan** | **16 MB backward scan from gBase** | **DY=0xFFDD00 → gBase-0x2300. DONE ✓** |
| **v138** | **.dynamic read** | **Extract DT_DEBUG, DT_SYMTAB, DT_STRTAB** | **DB=-1 (no DT_DEBUG), ST=0x816150b4d, SS=0x8161de57b** |
| **v139** | **wider .dynamic + ELF** | **12 KB scan for DT_DEBUG; pg-0x2000 ELF header** | **DB=-1 (definitive), PG=0x80d20cf26 (false positive). Callback died: pg-0x2000 unreadable** |
| **v140** | **symbol name** | **DT_JMPREL → .rela.plt[374] → .dynsym → .dynstr** | **N:-1 (DT_JMPREL not found in 1280-byte range)** |
| **v141** | **diagnostic dump** | **4096-byte tag dump at VT+0x103800** | **Two groups: G1 (7 tags at +0x1B0), G2 (tags 1-12 sequential = .data.rel.ro)** |
| **v142** | **G1 d_vals + SCE** | **Read G1's DT_SYMTAB/STRTAB/RELA d_vals; scan for SCE tags** | **d_vals ~200KB from VT; SC empty (no SCE tags). G1 d_vals plausible as WebKit offsets** |
| **v143** | **full chain** | **PLTRELSZ → .rela.plt[374] → .dynsym → .dynstr → name** | **P=0x8347DD7D7 (pointer, not size!) → OOM. Group 1 CONFIRMED FALSE** |
| **v144** | **ELF header** | **Read ELF header at WebKit_base → e_phoff → PT_DYNAMIC → real .dynamic** | **OOM after T — WebKit_base is XOM (ELF header unreadable)** |
| **v145** | **DT_NULL scan** | **Backward scan VT+0x104800..VT+0x106000 for 8 zero bytes → dump preceding tags** | **LIVE — awaiting beacons** |

### Why GOT[1] ≠ link_map (v136)

For Full RELRO, the linker resolves ALL entries and clears reserved slots.
v136 proved: G0=0x82f534e10, G1=0x82f544710, G2=0x82f52a640 — all code addresses.
No _DYNAMIC, no link_map, no dl_resolve in the GOT.

### v137 technique: backward DT_* scan

```javascript
// Set varr backing store to gBase - 16MB, length 16MB
rdr(vt-0xEFA000, 0); h0[d2+0x1B] = 1;  // length hack: 0x01000000
// Scan backward from gBase for two consecutive Elf64_Dyn entries
for(var p=0xFFFFF0; p>=16; p-=16) {
  if(varr[p]>0 && varr[p]<32 && !varr[p+1]
  && varr[p-16]>0 && varr[p-16]<32 && !varr[p-15]) {
    h = p; break;
  }
}
```

~1M iterations, zero-alloc, completed in <100ms. The rdr length hack writes byte 3 of the ArrayBuffer length directly (rdr hardcodes bytes 2-3 to 0, so we override after the call).

### v138 technique: .dynamic entry extraction

```javascript
rdr(vt+0x103900, 1280);  // .dynamic ± 0x400 around the hit
for(var i=0; i<1280; i+=16) {
  var tg = varr[i];
  if(tg===21 && !varr[i+1]) db = rdV(i+8);  // DT_DEBUG → r_debug
  if(tg=== 6 && !varr[i+1]) st = rdV(i+8);  // DT_SYMTAB
  if(tg=== 5 && !varr[i+1]) ss = rdV(i+8);  // DT_STRTAB
}
```

### v143 technique: full symbol-name chain (5 rdr cycles)

```javascript
// 1. Read T389
rdr(vt+0x106000+0xC28,8); t=rdV(0); X();
// 2. Read PLTRELSZ from .dynamic buffer offset 472
rdr(vt+0x103800,4096); ps=rdV(472); X();
// 3. Compute .rela entry address: SY - PLTRELSZ + 374*24
//    SY = VT - 0x3004DE. entry = SY - ps + 8976
ea = vt - 0x3004DE - ps + 8976;
rdr(ea, 24); ro = rdV(0);
// 4. Verify r_offset == gBase + 374*8 = VT + 0x106BB0
if (ro === vt + 0x106BB0) {
  ix = varr[12] + (varr[13]<<8);  // symbol index from r_info
  X();
  // 5a. Read .dynsym[ix].st_name (4 bytes)
  rdr(vt-0x3004DE + ix*24, 4);
  nm = varr[0] + (varr[1]<<8) + (varr[2]<<16);
  X();
  // 5b. Read .dynstr + nm → symbol name ASCII
  rdr(vt-0x343511 + nm, 12);
  for(n='',k=0; k<12 && varr[k]; k++) n += String.fromCharCode(varr[k]);
  X(); bs('N:'+n+',IX:'+ix);
} else { X(); bs('M:'+hx(ro)); }
```

Assumes PLT relocations are at the END of .rela, so entry = SY - PLTRELSZ + 374*24.
MISS beacon (`M:`) means estimation was wrong (PLT not at end, or Group 1 is false).

### Remaining boots (plan)

| Boot | Goal |
|------|------|
| v144 | Read ELF header at WebKit_base → e_phoff → PT_DYNAMIC → real .dynamic address |
| v145 | Read real .dynamic → DT_SYMTAB/DT_STRTAB/DT_JMPREL → resolve GOT[374] name |
| v146 | If N=sigreturn: fire frame with G374 (T389-0x380) as target |

### Eliminated options

| Option | Status | Why |
|--------|--------|-----|
| A. Backward ELF scan | DEAD | pg-0x1000 and pg+0x1000 both SEGV. 3+ pages of unreadable memory |
| B. GOT[1] = link_map | DEAD | GOT[0,1,2] all code addresses (Full RELRO) |
| C. Forward scan from .text | DEAD | pg+0x1000 unreadable (v136) |
| D. Hardcoded offsets | N/A | No 14.10 libkernel image available |
| E. DT_DEBUG → link_map | DEAD | WebKit is a shared library — DT_DEBUG only in main exe (v138/v139) |
| F. pg-0x2000 ELF header | DEAD | 4th consecutive unreadable page (v139 callback death) |
| **G. Symbol name via .rela.plt** | **ACTIVE** | **v143 LIVE: PLTRELSZ → .rela[374] → .dynsym → .dynstr (no DT_JMPREL — PLT merged into DT_RELA)** |

## Cross-boot T389 corpus (21 observations, all low12=0xC10)

```
v121: 0x82ef1ec10    v122: 0x83e9cac10    v123: 0x830966c10
v126: 0x83b07ac10    v129: 0x81ac4ac10    v130: 0x828426c10
v131: 0x8367c2c10    v132: 0x812e8ec10    v133: 0x801b16c10
v134: 0x82a7d2c10    v135: 0x82b752c10    v136: 0x80e9d2c10
v137: 0x83be2ec10    v138: 0x83c246c10    v139: 0x80a2c2c10
v140: 0x81b2eec10    v141: 0x837c1ec10    v142: 0x805012c10
corpus: 0x8063fec10, 0x813d7ec10, 0x81f046c10
```

## Open questions

1. ~~How far is _DYNAMIC from gBase?~~ **v137 "FOUND" at gBase-0x2300 was FALSE POSITIVE (v141/v142)**
2. ~~Does PS5 FreeBSD use DT_DEBUG in shared libraries?~~ **NO — shared libs never have DT_DEBUG (v138/v139)**
3. ~~Is the link_map list traversable?~~ **MOOT — using symbol table instead**
4. ~~Are there SCE-specific dynamic tags?~~ **NO — SC empty in v142's 4096-byte scan**
5. Are Group 1's d_val pointers the REAL .dynsym/.dynstr/.rela? (v143 will answer — r_offset verification)
6. What is GOT[374]'s symbol name? (v143 will answer if Group 1 is real — if "sigreturn", we have the address)
