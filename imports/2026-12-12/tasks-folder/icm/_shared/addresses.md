# Fixed Addresses and GOT Layout

Cross-boot stable values confirmed over 90+ boots.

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
| 374 | 0xBB0 | ~~sigreturn~~ wrapper | 0x890 | T389 - 0x380, crashes on dispatch — NOT a syscall stub |
| 389 | 0xC28 | close (T389) | 0xC10 | 90+ boots, all low12=0xC10 |

### Syscall stub table (computed from T389)

Stub for SYS N = T389 + (N - 6) * 16. Each stub is 16 bytes: endbr64 + mov eax,N + syscall + ret.

| Syscall | Number | Stub address | Notes |
|---------|--------|-------------|-------|
| close | 6 | T389 | GOT[389], confirmed |
| nanosleep | 240 | T389 + 0xEA0 | standard FreeBSD |
| sigreturn | 417 | T389 + 0x19B0 | v313: called, didn't return (crash = succeeded with garbage frame) |
| getcontext | 421 | T389 + 0x19F0 | assumed from FreeBSD |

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
ret             (1 byte)
nop             (1 byte)   — padding to 16B
```

**NO cerror handler** (constraint 35, v327z-f). Both success and error return raw C int in rax.
Total = 16 bytes per stub. ENDBR64 confirmed on all stubs. IBT enforced on indirect calls.
stub(N) = T + (N-6)*16 where T = close stub (SYS 6).

## JSGlobalObject

**Address: 0x10004fdb68** — JSType=51 (0x33), confirmed v184. Root of JS object graph.
Found via C2+0x10. In a different heap region (0x10004xxx) from the shifting 0x10007xxx objects.

## JSType reference (PS5 14.10 WebKit)

| JSType | Meaning | Confirmed by |
|--------|---------|--------------|
| 0 | Empty/free cell | v180, v184 |
| 8 | ProgramExecutable | v180 (C1), v184 (shifted to C0) |
| 26 | Unknown (32-byte cells, dense in 0x1000730xxx) | v180, v183, v184 |
| 27 | InternalFunction | v309 (bfly[-16]), v312 (morph proof) |
| 40 | TypedArray (Uint8Array) | v271 (d2 scan check) |
| 51 | JSGlobalObject | v184 |
| 126 | Unknown (at 0x10007242a0) | v184 |

## Orbis mcontext_t values (SR6 correction, v315)

Q198E installer gate proved these work in the loader context. SR6 consensus: stock FreeBSD values are likely WRONG for Orbis.

| Field | Orbis (Q198E) | Stock FreeBSD | Used in v315 |
|-------|---------------|---------------|--------------|
| mc_cs | 0x43 | 0x33 | 0x43 |
| mc_ss | 0x3B | 0x2B | 0x3B |
| mc_len | 0x480 | 0x320 | 0x480 |
| mc_fpformat | 0x10002 | 0x10000 | 0x10002 |

If v315 fails (RET beacon fires = EINVAL), try stock FreeBSD values as v315b fallback.

## JSType morph technique (v312+ / MINIMAL v324R+)

**Minimal morph (v324R+, recommended):** Change ONLY d2+0x05 from 0x28 to 0x1B (1 byte).
StructureID stays TypedArray (SID=0xA1D0) → GC scans as TypedArray → safe.

| Offset | TypedArray field | InternalFunction overlay | Write value |
|--------|-----------------|-------------------------|-------------|
| +0x05 | JSType (in JSCell) | JSType | 0x1B (InternalFunction) |
| +0x10 | m_vector | m_nativeFunctionForCall | Target stub (T, SIG, etc.) |
| +0x18 | m_length | m_nativeFunctionForConstruct | (leave as-is) |
| +0x28 | byteOffset | m_globalObject | vmv (for SROP) or leave as-is |

**Return-to-JS: IMPOSSIBLE** (constraint 33). Syscall stubs return C int in rax, thunk
interprets as EncodedJSValue → crash. Use SROP only (sigreturn never returns to thunk).

**Old full morph (v312, superseded):** Copy 8-byte JSCell header from bfly[-16]. GC follows
m_globalObject → must be JSGlobalObject. Fragile (GC data race).

**Objects in 0x10007xxxxx shift between boots** — the heap region is fixed but object placement varies.
**Butterfly address also shifts** — v185: 0x1000704578, v186: 0x10008fc578, v309: 0x10008f4578.
**MUST be read dynamically** from JSGlobalObject+0x08 each probe (hardcoded values go stale).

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

## External intel (KRECON + kernel diff + collab notes)

Source files: `intel/KRECON-14.10-RESULTS.md`, `intel/FINDINGS.md`, `intel/collab-notes-14.00.md`

### 14.10 build identity
- Build string: `r230171/releases/14.10 Sep 28 2026 02:18:33`
- Revision between 13.60 (r229358) and 14.22 (r230580)

### Sysctl surface (KRECON, live 14.10)
- kern.ostype, kern.osrelease, kern.osrevision, kern.version, kern.boottime, {1,10}=0, {1,20}=0, {1,24}=900000
- KERN_PROC node 8 only: returns caller's own 6576-byte record ("SceNKWebProcess")
- **ZERO kernel pointers in the sysctl surface** — no shortcut to kernel base
- /dev/klog, /dev/kmem, /dev/mem = all EPERM

### Kernel mitigations (collab notes, 14.00/14.22)
- Clang forward-edge CFI: ON — indirect call must land in CFI jump-table
- UMA magazine: randomized (SHA-1-keyed CSPRNG) — heap reclaim probabilistic
- **SMAP: OFF** — kernel gadgets can touch userland buffers directly
- Orbis sandbox: uid=1, sandbox=1 (WebProcess)

### Post-SROP targets
- **RTM_GET KASLR leak** (FreeBSD SA-26:05): PF_ROUTE socket over-reads kernel stack
  - `slide = leaked_r15 - 0xffffffff83b5c310` (14.22 RVA; needs 14.10 RVA)
  - `KERNEL_BASE = 0xffffffff80210000 + slide`
  - Also leaks `__stack_chk_guard` (stable cross-boot)
  - Requires: socket(PF_ROUTE, SOCK_RAW, 0) + SO_USELOOPBACK — may be sandbox-blocked
- **Cap bit 62 at cred+0x60**: privilege escalation gate once kernel R/W is available
- **devstat pointer disclosure** (fix #18): ID field was kernel pointer in 13.60, counter in 14.22. 14.10 status unknown — worth probing.

### Syscall gate detector (fix #27 from FINDINGS)
- Function `805f8460` (14.22) / `9e7df4c0` (13.60): "The application directly issues a syscall instruction"
- 14.22 added NULL checks on three pointer dereferences
- Our SROP jumps to the syscall instruction within a legitimate stub (T389), so the detector may not flag it (instruction is at a valid code address). But worth monitoring for unexpected behavior.
