# Q200N — Consensus on the R-segment probe, and the one plan

**Date:** 2026-12-02
**Panel:** 7 agents, 3 rounds, OpenCode Zen models only
**Input:** `Q200N_HANDOFF.md` (R-segment address boundary probe)
**Question:** check the handoff, then agree on **one plan to achieve the jailbreak**

---

## 0. Verdict on the handoff

**Unanimous: do not run it as written.** Seven of seven voted YES to the replacement plan; none defended the original four ticks.

| Element of Q200N | Verdict |
|---|---|
| R0 at `gBase−0x3D6FDB` (control) | **Keep.** Sound, proven 3/3. |
| R1 = R0 (duplicate, "proves the interval") | **Cut.** Ritual. R0 fired 3/3; the interval is not in doubt. |
| R2 at 2 MB, R3 at 3 MB | **Cut.** Both are *smaller* offsets than the known-good 4 MB read — they sit inside the already-proven window and carry zero boundary information. |
| "Scan for `sprx` / `_ZN`" | **Cut.** 128 B per 700 ms over a multi-MB segment is not a search. |
| Diagnosis: "24 MB is unmapped" | **Probably wrong**, and irrelevant either way. |

### Why the backward scan cannot work at all

This is the structural finding, and it is not a matter of tuning:

```
PT_LOAD 2 (RX)   .gnu.hash  .dynsym  .dynstr  .rela.*      <-- what we want
PT_LOAD 3 (RX)   .init  .plt  .text  .fini                 <-- XOM, unreadable
PT_LOAD 4 (R)    .rodata  .eh_frame                        <-- gBase lives here
PT_LOAD 5 (RW)   .data.rel.ro  .dynamic  .got  .data  .bss
```

`.dynsym` and `.dynstr` are **above** `.text`, in the *first* read-only segment. `.rodata` is in the **fourth**, below `.text`. To walk from rodata to the symbol tables you must cross XOM `.text`, and a single read there kills the renderer. **There is no offset, stride, or ordering that fixes this.** The team was scanning in the one direction that is physically blocked.

### And the "unmapped" diagnosis is probably the opposite

ICEMAN dissolved the anomaly that made the handoff's story attractive. A `#PF → SIGSEGV` is microseconds; the observed 2.5–3 s is the **core dump** of a several-hundred-MB renderer (100–300 MB/s ⇒ 1–3 s) plus respawn plus kiosk relaunch. That latency is what a normal fault looks like, not a hang and not a scheduled death.

So the 24 MB crash most likely means *"we read into `.text`"* — a **protection** fault on mapped memory — not *"we ran off the mapping."* The distinction matters because the team has been reasoning about a segment boundary that may not exist in the direction they assumed.

---

## 1. The one sound anchor

`.dynamic` sits in the RW segment **immediately before `.got`**, and `.got` starts at a known byte:

```
gotLo = gBase − 812 × 8 = gBase − 0x1960
```

`.dynamic` is an array of 16-byte `Elf64_Dyn` records, `DT_NULL`-terminated, ending exactly at `gotLo`. Its last ≤4 KB are therefore inside the page that contains `gotLo` — a page we already read during the GOT scan.

**Two Round-1 claims died in cross-examination, both by their own authors:**

- `DT_PLTGOT(3) ≈ gBase` — **withdrawn.** On this linker the 812/2033 split around `gBase` is the internal `.got`/`.got.plt` seam, and `DT_PLTGOT` is *link-time* in a PIE. It is corroboration at page granularity, never the primary key.
- `min(GOT) & ~0xFFF → b"ELF"` — **demoted to validator.** Under BIND_NOW/RELRO the GOT is full of *foreign* addresses, so the minimum belongs to another module; the read succeeds, finds no ELF, and records a false negative. SEAGLASS withdrew it.
- NEMOTRON's `base = slot − r_offset` was withdrawn as dimensionally wrong (the correct identity for `R_X86_64_RELATIVE` is `slot − r_addend`), and it presupposes `.dynamic` anyway.

---

## 2. The safety fix that dissolves the ordering argument

Three agents wanted the frame fired *before* the DT read, to "bank the win"; three wanted it read first, to have symbols in both branches. NEMOTRON produced the line that makes the question moot:

```
T2 window = [ alignDown(gotLo, 0x1000), gotLo )
```

Every address in that window lies in **`gotLo`'s own page**, and that page is mapped because `gotLo` is readable. A read confined to a known-mapped page **cannot fault** — not "probably won't", cannot. (Edge case: if `gotLo mod 0x1000 == 0`, use `[gotLo−0x1000, gotLo)`.)

The window is at most 0x1000 bytes, and a `.dynamic` array is typically 0x1e0–0x400, so it captures the whole thing including the `DT_NULL` terminator. **T2 is now free.** No gamble, no ambiguity, and it runs before the fire without costing anything.

---

## 3. The merged boot

```
ONE BOOT — one 30 s window, single pass.
```

Pre-allocate every buffer and hold strong references **before any read**. Reads redirect typed-array backing stores and can trigger compaction; a compaction between the frame write and the push would move the memory the frame lives in.

| Tick | Address | Bytes | Expect | On failure |
|---|---|---|---|---|
| **T0** | — | — | `PRE` marker, `t=0`, durable | no T0 ⇒ trigger missed (the 41 % tax) |
| **T1** | `gBase − 0x3D6FDB` | 32 | `"following-sibling"` | stale read ⇒ **abort**, do not fire |
| **T2** | `[alignDown(gotLo,0x1000), gotLo)` | ≤ 0x1000 | `.dynamic` tag chain | log raw, **do not widen**, continue |
| **T3** | `GO + 0x00 … + 0x118`, `RFSP+0x600`, `RFSP+0x700` | 156c sweep | canaries intact | mismatch ⇒ **abort** |
| **T4** | `GO` | 156c frame | write | zero allocations from here |
| **T5** | `ne+0x28` | 6 | `w6(ne+0x28, T374)` then `za2.push(1)` | — |
| **T6** | `DT_STRTAB` | 32 | `.dynstr` head | only if T2 hit **and** T5 red |

**T2 matcher.** Walk 8-aligned offsets. Accept a chain of **≥6 consecutive** `(tag, val)` pairs, all tags nonzero and in the known set {1,3,4,5,6,7,8,9,10,11,12,13,15,16,20,23,25,26,0x6ffffef5}, `DT_NULL` present within the final 64 bytes, **and** `DT_SYMTAB(6)` + `DT_STRTAB(5)` both present. Relational test (HY4): both pointers canonical and within ±64 MB of `gBase`. If `DT_SYMENT(11)` is present it must equal 24; if `DT_STRSZ(10)` is present, `0 < it < 0x40000`. A miss **never blocks the fire** — T2 is a bonus, not a gate.

**Logging.** `PRE`/`OK` around T1, T2, T3, T5, T6, each carrying the computed address in `hi:lo` form, `fsync`'d after T2 and T3 before T4. Re-read the T1 sentinel after any non-OK read.

**Oracle.** ≈17.5 s = frame **accepted**, full register control (`rax` `rdi` `rsi` `rdx` `rip` `rsp` all ours). ≈2.4 s = frame **rejected** (EINVAL) and the process is still alive.

### What each outcome licenses

| T2 | T5 | Conclusion |
|---|---|---|
| hit | green | symbols **and** register control. Best case; go straight to the pivot. |
| hit | red | symbols known, frame rejected ⇒ BOOT 2 dispatches `T422` directly with the identical frame. |
| miss | green | frame accepted; symbols deferred to post-takeover reads. |
| miss | red | both unknowns; BOOT 2 tries `T422`, then widens the sweep one page at a time while the process lives. |

---

## 4. Boot 2

```
green → kill(-1, SIGSTOP) NR 37, rdi=-1, rsi=17   [categorical cross-process proof]
        ...or the _longjmp pivot (jmp_buf at GO: +0x30 rsp, +0x38 rip)
red   → dispatch T422 directly, identical 156c frame
```

`mincore` appears **only** here, as post-green confirmation that `[GO, RFSP]` is mapped. It is circular before green: it needs a syscall, a syscall needs an accepted frame, and the frame is the thing under test.

---

## 5. What died, and what it cost

- **Three triggered boots** produced one usable datum (`4 MB reads; 24 MB does not`) plus a crash mode. The alternative — fire Q198e, take a definitive green/red — was one boot. BIG-PICKLE's accounting: the scan optimised for map-making before proving the vehicle moves.
- **Step 0 was underspecified.** Q199 called it a zero-boot symbol walk but never said where the ELF base was. The team substituted blind scanning. That is the root of this round.
- **Q200N's four ticks** would have spent a boot proving the interval works (already known 3/3) and sampling two addresses on the safe side of a known-good mark.

---

## 6. Scope

T0–T6 buy **userland code execution and controlled-argument syscall dispatch**. They do not produce kernel R/W. Nothing in the DT sweep changes that: it resolves names, not privilege. Prolapse remains gated on a renderer sandbox escape — which is this problem, one layer earlier.

**Full-jailbreak odds over the next 20 boots: ~6 %.** Userland code exec within 6 cycles: **30 %** (BIG-PICKLE), and the panel did not contest it.

```
┌─ PS5 14.10 ─────────────────────────────────────────────────────────┐
│ WebKit FontFace UAF                                [########--] 80%  │
│ Userland ARW (read/write)                          [#########-] 90%  │
│ .dynamic anchored at gBase−0x1960                  [#########-] 85%  │
│ .dynstr / symbol names                             [---------]  0%  │
│ 156c frame accepted (Q198e)                        [---------]  0%  │
│ Arbitrary syscall dispatch                         [---------]  0%  │
│ Userland code exec                                 [---------]  0%  │
│ Kernel R/W                                         [---------]  0%  │
│ Full jailbreak                                     [---------]  0%  │
│                                                                      │
│ next: merged boot — T0..T6 in ONE window, frame last                 │
└──────────────────────────────────────────────────────────────────────┘
```

---

## 7. Record corrections

- **`.dynstr` is not reachable by any backward scan.** It is in PT_LOAD 2, above `.text`; `.rodata` is in PT_LOAD 4, below it. XOM `.text` is between them.
- **"24 MB is unmapped" is unsupported.** The read is 20 MB *below* the rodata string, i.e. squarely in `.text`; a protection fault on mapped memory produces the identical beacon pattern. The 2.5–3 s latency is a core dump, not a hang.
- **`DT_PLTGOT ≈ gBase` is not an invariant** on this linker. Page-level corroboration only.
- **`b"ELF"` from `min(GOT) & ~0xFFF` is unsound** under BIND_NOW — the GOT holds foreign addresses.
- **`base = slot − r_offset` is wrong**; it is `slot − r_addend` for `R_X86_64_RELATIVE`, and it needs `.dynamic` first regardless.
- **`w6` never truncates a PS5 pointer** — 2⁴⁸ ≈ 256 TiB, and every address here is ≤ 40 bits.
- **`mincore` is a post-green instrument**, not a pre-frame oracle.
