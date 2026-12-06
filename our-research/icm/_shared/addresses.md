# Fixed Addresses and GOT Layout

Cross-boot stable values confirmed over 60+ boots.

## Fixed-region addresses

| Symbol | Address | Contents |
|--------|---------|----------|
| es | 0x10003069F0 | VT - 0xEB5C0 each boot |
| jR | 0x10001c8230 | — |
| RFSP | 0x1000306ad8 | VT - 0xEB5C0 each boot |
| R40 | 0x1000306a40 | — |
| Static data | 0x1000300000 | NOT the register file |

## Computed addresses (per-boot, from VT)

| Symbol | Formula | Description |
|--------|---------|-------------|
| VT | read from exploit | vtable pointer |
| gBase | VT + 0x106000 | .got.plt section start |
| WebKit_base (wkB) | VT - 0x324dB28 | WebKit binary base |

## GOT entries

| Index | Offset from gBase | Symbol | Low 12 bits | Notes |
|-------|-------------------|--------|-------------|-------|
| 374 | 0xBB0 | sigreturn (G374) | — | T389 - 0x380, behavioral confirmed |
| 389 | 0xC28 | close (T389) | 0xC10 | 62+ boots, all low12=0xC10 |

## T389 corpus (sample)

All entries: low 12 bits = 0xC10, confirming syscall stub alignment.

v172: 0x80589ec10, v173: 0x81d3b2c10, v174: 0x8050c2c10, v175: 0x81888ec10,
v177: 0x83d5f6c10, v178: 0x801b66c10 / 0x83d662c10, v179: 0x818ca6c10 / 0x833a42c10,
v180: 0x829072c10, v181: 0x83c9cac10, v182: 0x838b7ac10

## "NE" candidates (NOT NativeExecutable — v180 disproved)

| Address | JSType | Notes |
|---------|--------|-------|
| 0x10007304a0 | 8 (ProgramExecutable) | Only one with code ptr at +0x28; F38=null |
| 0x10007344a0 | 26 | Unknown type, needs investigation |
| 0x100072c4a0 | 0 | Varies per boot |
| Others | 0 | Empty/uninitialized |

## Syscall stub layout

```
endbr64         (4 bytes)
mov eax, N      (5 bytes)  — syscall number
mov r10, rcx    (3 bytes)
syscall         (2 bytes)
jb .cerror      (2 bytes)
ret             (1 byte)
```

ENDBR64 confirmed on all syscall stubs. IBT enforced on indirect calls.

## JSGlobalObject

**Address: 0x10004fdb68** — JSType=51 (0x33), confirmed v184. Root of JS object graph.
Found via C2+0x10. In a different heap region (0x10004xxx) from the shifting 0x10007xxx objects.

## JSType reference (PS5 14.10 WebKit)

| JSType | Meaning | Confirmed by |
|--------|---------|--------------|
| 0 | Empty/free cell | v180, v184 |
| 8 | ProgramExecutable | v180 (C1), v184 (shifted to C0) |
| 26 | Unknown (32-byte cells, dense in 0x1000730xxx) | v180, v183, v184 |
| 51 | JSGlobalObject | v184 |
| 126 | Unknown (at 0x10007242a0) | v184 |

**Objects in 0x10007xxxxx shift between boots** — the heap region is fixed but object placement varies.
**Butterfly address also shifts** — v185: 0x1000704578, v186: 0x10008fc578.

## JSGlobalObject butterfly layout (v186)

| Slot | JSType | Likely identity | Notes |
|------|--------|----------------|-------|
| B-1 | — | null | padding / empty |
| B-2..B-5 | 27 | JSFunction | B-2..B-4 in 0x10002xxx, B-5 in 0x10007xxx |
| B-6..B-7 | 26 | Unknown (32-byte cells) | 0x10007xxx |
| B-8..B-10 | 27 | JSFunction | 0x10007xxx, 0x30 spacing |
| B-11 | 23 | InternalFunction? | single instance |
| B-12..B-16 | 6 | GetterSetter? or NativeExecutable? | 0x10007188xx, 0x90 spacing |

**WebAssembly = NOT AVAILABLE** (WASM=0, v186). Path eliminated.

## Memory protection map

| Region | Protection | Confirmed by |
|--------|-----------|--------------|
| .text (WebKit) | XOM (execute-only) | read attempts fail |
| .text (libkernel) | XOM | read attempts fail |
| .rodata | R | vtable reads succeed |
| .got.plt (gBase) | R (Full RELRO) | v182: CTL=OK, GOT write faults |
| .data | RW (assumed) | v183 pending |
| JSC heap | RW | v179: write MATCH, v182: CTL=OK |
| JIT pool | RW (not RX) | JIT compiler dead |
