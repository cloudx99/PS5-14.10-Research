# Stage 1: Primitives

**Status: DONE**

Build the memory corruption primitives from the FontFace UAF.

## Inputs

- `D:/ps5-14.10-research/probes/phase13_webkit/walk0.html` (lines 1–321)
- `../_shared/constraints.md`

## Process

1. Trigger FontFace UAF → free internal C++ object
2. SP spray reclaims freed memory with Uint8Array backing stores
3. CSS oracle (readQ/readBytes) reads arbitrary memory via `String(faces[zi].style)`
4. Locate self-address (sa) via self-scan pattern in SAB
5. Find adjacent TypedArray cell via CELL scan
6. Expand OOB access via cell metadata corruption
7. Redirect varr backing store for arbitrary R/W (rdr/rdV/X)
8. Locate VT (vtable pointer) → compute gBase, wkB

## Outputs

- Arbitrary read: `rdr(addr,len) + rdV(offset) + X()`
- Arbitrary write: `rdr(addr,len) + wV(offset,value) + X()`
- Known addresses: VT, gBase, wkB, sa, d2
- GOT access: T389 (close), G374 (sigreturn)

## Check

- `bs('E4')` beacon confirms exploit landed
- `bs('T=0x...')` confirms GOT read (T389, low12=0xC10)
- Write verification: write value to heap addr, read back, MATCH (v179)

## Key probes

v100–v150 (original exploit development), v178 (setTimeout GC fix)
