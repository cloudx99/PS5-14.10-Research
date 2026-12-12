# Q200N .dynamic parse — stuck after 4 probes

**Date:** 2026-12-02 05:43  
**Status:** All 4 attempts (v8-v11) returned zero for every .dynamic tag

---

## What happened

v8-v10 read **below** the .dynamic page (a simple off-by-one on the direction). v11 read the correct 456 bytes at `[alignDown(gotLo, 0x1000), gotLo)` per the reconciled spec. Result:

```
nc=28, dL=456, 3=0x0, 5=0x0, 6=0x0, A=0, B=0
sS=0x0, sSz=0, sT=0x0, sTz=0
```

28 entries parsed, zero known tags matched. DT_STRTAB (5) and DT_SYMTAB (6) are mandatory in any real .dynamic — their absence means either:

1. **The data isn't .dynamic.** The 456 bytes at `[dBa2, gotLo)` are something else (relocation entries, padding, etc.). The reconciled spec's assumption that `.dynamic` ends exactly at `gotLo = gBase - 0x1960` may be wrong.

2. **8-byte alignment offset.** If `.dynamic` starts at `dBa2 + 8` instead of `dBa2`, all my 16-byte parses are shifted — reading values as tags and tags as values. Pointer values (0x8xxxxxxxx) won't match any tag constant.

3. **gotLo is wrong.** `gBase - 0x1960` (812 entries × 8 bytes) assumes 812 backward GOT slots. If the actual backward count is different, gotLo points to the wrong address and .dynamic isn't here.

4. **.dynamic is elsewhere entirely.** Maybe it's not immediately before the GOT in this binary's layout.

---

## What I haven't tried

- **Raw hex dump** of the first 64-128 bytes at `dBa2` to see what's actually there (tags? pointers? zeros? padding?)
- **Second alignment** — parse at 8-byte offset (tags at j*16+8 instead of j*16)
- **Wider scan** — read 4KB starting at dBa2 and dump the first N tag-sized values to identify the structure
- **Walking backward from gBase** looking for the DT_NULL terminator (16 zero bytes) to find .dynamic's real end
- **Reading the ELF program headers** to find PT_DYNAMIC directly (the canonical way, but requires knowing the ELF base)

---

## Decision needed

Which approach do you want me to try next?

| Option | Cost | What it tells us |
|--------|------|------------------|
| **A. Hex dump** at dBa2 (64 bytes, both alignments) | 1 boot | Whether the data looks like .dynamic at all, and which alignment |
| **B. Try offset +8** alignment | 1 boot | Whether the parse was just shifted by half an entry |
| **C. Scan backward from gBase** for 16 zero bytes (DT_NULL) | 1 boot | Where .dynamic actually ends |
| **D. Abandon .dynamic**, go straight to the SROP frame fire per reconciled spec §2-§3 | 0 boots | Symbols deferred, but we test register control now |
| **E. Something else** | ? | Your call |

Options A+B can be combined in one boot (hex dump reveals alignment, then parse at correct offset in tick 3).

```
┌──────────────────────────────────────────────────┐
│  R200N v11 — ALL ZEROS                           │
│  nc=28, dL=456 — right region, wrong content     │
│  4 probes, 4 boots, 0 .dynamic tags found        │
│  Waiting for direction.                           │
└──────────────────────────────────────────────────┘
```
