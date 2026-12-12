# Q200N Handoff — Merged boot: .dynamic + 156c frame fire

## Panel correction (7-agent consensus, 2026-12-02)

**The backward R-segment scan was structurally wrong.** `.dynstr`/`.dynsym` are in PT_LOAD 2, ABOVE XOM `.text`. `.rodata` is in PT_LOAD 4, BELOW `.text`. Scanning backward from gBase toward rodata can never reach the symbol tables — XOM `.text` is between them.

**The "24MB unmapped" diagnosis was wrong.** The crash at gBase-0x1800000 was a protection fault on XOM `.text`, not an unmapped read. The 2.5-3s latency is a core dump of the renderer, not a hang.

## The new anchor: .dynamic is in the RW segment

`.dynamic` sits immediately before `.got` in the RW PT_LOAD segment. The GOT's lower boundary is:

```
gotLo = gBase - 812 * 8 = gBase - 0x1960
```

The .dynamic array ends at gotLo with DT_NULL. Its last ≤4KB are in gotLo's own page — a page we KNOW is mapped because gotLo is readable. Reading `[alignDown(gotLo, 0x1000), gotLo)` **cannot fault**.

For this binary: gotLo & 0xFFF = 0x1C8, so dynLen = 456 bytes. One rdr() call covers it.

## Merged boot: T0–T6 in one window

| Tick | What | Address | Bytes |
|------|------|---------|-------|
| **T0** | PRE marker + addresses | — | — |
| **T1** | Control read | gBase-0x3D6FDB | 32 |
| **T2** | .dynamic scan | [dynBase, gotLo) | 456 |
| **T3** | Pre-fire canary | go+0x108 | 8 |
| **T4** | Write 156c frame | go+0x48..+0x2F0 | 14 w6 calls |
| **T5** | FIRE | ne+0x28 ← t374, push | — |
| **T6** | .dynstr head (if T2 hit + T5 red) | dtStrtab | 64 |

### T2 .dynamic matcher

Walks 16-byte Elf64_Dyn entries. Tracks longest consecutive run of known tags:
{1–13, 15, 16, 20, 23, 25, 26, 0x6ffffef5}. Extracts DT_STRTAB(5), DT_SYMTAB(6), DT_STRSZ(10), DT_SYMENT(11).

Validation: bestRun ≥ 6, dtStrtab and dtSymtab both within ±64MB of gBase, DT_SYMENT=24 if present, DT_STRSZ < 0x40000 if present.

T2 is a **bonus, not a gate** — a miss never blocks the fire.

### T4 frame layout (corrected mcontext offsets)

```
go+0x48=0 (rdi)    go+0x50=0 (rsi)      go+0x58=10000 (rdx)
go+0x88=209 (rax)  go+0x90=0 (r10)      go+0xD0=0 (flags≤7)
go+0xE0=gate (RIP) go+0xF0=0x202 (rfl)  go+0xF8=0 (RSP)
go+0x100=0x3B (SS) go+0x108=0x480 (magic) go+0x110=0x10000 (type)
go+0x118=0 (sub)   go+0x2F0=fsb (fsbase)
```

Syscall: poll(NULL, 0, 10000) — NR 209, sleeps 10s then crashes from RSP=0.

### Oracle

| Duration PRE→BOOT | Meaning |
|--------------------|---------|
| ~17.5s | **GREEN** — frame accepted, poll(10s) worked, full register control |
| ~2.4s after T5 | **RED** — frame rejected (EINVAL), process alive |
| T5:RED beacon | Dispatch didn't execute sigreturn (bad stub?) |

### Expected beacons

```
Q200N:PRE,t389=0x...,t374=0x...
Q200N:T1=OK,gB=0x...,go=0x...
Q200N:T2:n=<run>,hit=<0|1>,strtab=0x...,symtab=0x...,strsz=<n>,dL=456
Q200N:T3:go=0x...,m108=0x...,fsb=0x...,gate=0x...
Q200N:T4:FRAME
  [if GREEN: 10s silence then BOOT at ~17.5s]
  [if RED:]
Q200N:T5:RED
Q200N:T6:strtab=<hex>  (only if T2 hit)
Q200N:END
```

### What each outcome buys

| T2 | T5 | Next step |
|----|-----|-----------|
| hit | GREEN | Symbols AND register control — go straight to pivot |
| hit | RED | Symbols known, frame rejected — fix the frame with known stubs |
| miss | GREEN | Frame accepted — symbols deferred to post-takeover reads |
| miss | RED | Both unknown — widen .dynamic search, try T422 directly |

## Record corrections from the panel

- `.dynstr` is NOT reachable by backward scan from gBase — XOM `.text` blocks
- 24MB crash = protection fault on mapped XOM, not unmapped memory
- `DT_PLTGOT ≈ gBase` is page-level corroboration only, not an invariant
- `min(GOT) & ~0xFFF → b"ELF"` fails under BIND_NOW (foreign addresses in GOT)
- `base = slot − r_offset` is dimensionally wrong; correct: `slot − r_addend`
