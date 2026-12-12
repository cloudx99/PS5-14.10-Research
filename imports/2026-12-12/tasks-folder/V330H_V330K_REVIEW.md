# V330H–V330K REVIEW — 7-MODEL PANEL

Date: 2026-12-09
Scope: read-only review of `MASTER_UPDATE_v330h_v330k.md` against `KERNEL_RW_ROADMAP_CONSENSUS.md`.
No console tests. No exploit claims. No dossier edits.

## Panel result

| # | Model | Verdict | Confidence | Main objection |
|---|-------|---------|------------|----------------|
| 1 | `opencode/seaglass-alpha-free` | AMEND | high | JSType formula applied to wrong operand; 32s timing is not P1; frame overlaps SA+0x58/+0x68; restore/wr6/R3 gaps |
| 2 | `opencode/deepseek-v4.1-flash-free` | AMEND | med | No RSP/RDI pivot shown; frame overlap; JSType ambiguity; timing-only oracle; canonical mcontext offsets questioned |
| 3 | `opencode/nemotron-3.5-super-vl-free` | **REJECT** | high | Timing-only “SROP PROVEN”; poll semantics disputed; wr6 high bytes; missing restore; R3 undefined; not pre-registered |
| 4 | `opencode/hy4-flash-free` | AMEND | med | Timing-only oracle; JSType pointer/header confusion; frame overlap; restore/wr6/R3/offset gaps |
| 5 | `opencode/iceman-free` | AMEND | high | P1 gate violation; JSType ambiguity; SA frame collision; undefined R3/fexe; incomplete restore; unverified stub offsets |
| 6 | `opencode/subq-savant-1.4-free` | AMEND | high | Restore incomplete; stub-base vs stub+9 conflict; JSType ambiguity; timing-only oracle; wr6/R3/frame overlap |
| 7 | `opencode/flint-40b-free` | AMEND | high | Timing-only oracle; frame overlap; unverified offsets; JSType; restore/wr6/R3; 2s ambiguity |

**Consensus: 6 AMEND / 1 REJECT / 0 CONFIRM.**

## Bottom line

The **direction** is plausible: bypassing T374/GO with a JSType morph + native-call dispatch is a legitimate research path, and the heap-filter correction is arithmetically sound. But `v330k` as written is **not a P1 oracle** and **not proof of SROP**. The `~32s` signal is a timing-only observation with no external sink, no paired A/B run, and no benign/dead-call controls — all of which the P1 gate explicitly requires. The document also contains a technical gap around how the sigreturn syscall receives the `SA` frame pointer, and several chain details are undefined or unverified.

Truth status is unchanged: **register install UNPROVEN; kernel R/W NOT PROVEN; full JB NOT PROVEN.**

## Blocking issues (ranked)

### B1. Truth-gate violation: `~32s` is a timing-only oracle, not a P1 pass
`§22.8` maps `~32s from FIRE to crash/reload` to **“SROP PROVEN”**, and `§22.11` calls v330k the **“first pre-registered differential test”** under `KERNEL_RW_ROADMAP_CONSENSUS.md`.

The roadmap requires:
- pre-registered syscall number, sink, expected observable, build pin;
- paired runs differing only in syscall/arg;
- a benign negative control and a known-dead-call control;
- a **differential external effect**, explicitly **not** FIRE, no-NOPE, `-1`, TLS-only bytes, or the `~2s` crash.

`poll(NULL, 0, 30000)` produces no external sink. A 30s sleep is still a timing signal. The stop rule says: **“never infer syscall success from timing.”** v330k therefore cannot advance to P1.5 on a 32s observation.

**Fix:** demote v330k to a **timing probe**. Keep the result as diagnostic, not proof.

### B2. The sigreturn frame pointer is not explicitly established
`§22.7` writes the mcontext at `SA+0x10`, but never states how the kernel receives `SA` as the ucontext pointer. Under JSC’s native-call ABI the native function is entered with `RDI = JSGlobalObject*` and `RSI = CallFrame*`; FreeBSD `sigreturn(417)` expects `RDI` to point at the ucontext. `mc_rdi = 0` inside the frame is the **post-sigreturn** value, not the syscall argument.

The v327p log says the design intent is to **control RDI via the globalObject field**, and v330k writes `SA` to `d2+0x10`. If `d2+0x10` is indeed the globalObject/scope slot, then step 10 is the pivot and the design is coherent. But `§22.7` never says this, and `§22.6` only describes `d2+0x18` as the executable slot. This must be stated and verified; otherwise sigreturn reads a ucontext from the wrong address and returns `EINVAL`/faults.

Open sub-issue: the dossier still has two mcontext offsets — `GO+0x10` (Q8F, `mc_rip GO+0xB0`) and `GO+0x40` (Q198E, `mc_rip GO+0xE0`). The doc uses the `+0x10` convention. That conflict is unresolved without disassembly or a canary RIP test.

**Fix:** document the pivot (`d2+0x10 = SA` → `RDI = SA`), confirm the mcontext offset with a readback/canary, and add a pre-trigger check that `RDI == SA` (or the chosen frame base).

### B3. The SA frame overlaps live SA fields and exceeds the listed extent
The mcontext table starts at `SA+0x10` and runs through `SA+0xE0+`; with `mc_len = 0x480`, the kernel may read up to `SA+0x490`. `§22.3` classifies:
- `SA+0x58` as a C++ internal structure pointer;
- `SA+0x68` as the **butterfly pointer itself**.

Under the documented register order, `SA+0x58` = `mc_rbp` and `SA+0x68` = `mc_r11`. The doc does not publish a full `SA+0x10..SA+0xE7` overwrite map, does not prove those fields are dead after the v330j scan, and does not prove `0x480` bytes at `SA+0x10` are mapped RW. If the frame writer is contiguous, it clobbers the butterfly before `varr()`; if it is sparse, the kernel still loads RBP/R11 from live pointers.

**Fix:** publish the full overwrite map; move the frame to a proven-safe buffer (e.g., `SA+0x100` or a separate OOB allocation); or snapshot/restore `+0x58/+0x68` and prove dispatch does not need them after step 5.

### B4. JSType formula and table are inconsistent
`§22.5` gives:

```
JSType = Math.floor(value / 1099511627776) % 256
```

This is byte 5 of an 8-byte JSCell header, **not** byte 5 of a bare object pointer. `§22.4` lists `B6 = 0x10002f8fc0` with `JSType = 0x07`, but:

```
0x10002f8fc0 / 2^40 = 1.0000...
floor = 1
1 % 256 = 0x01  → not 0x07
```

The table’s `0x07` can only come from reading the header word at the pointer. Conversely, every SA pointer in `§22.3` is below `2^40`, so applying the formula to the pointer yields `0x00` for all of them — the “JSType 0x00” column proves nothing. The inference “`0x00` (CellType) → not a JSCell” is also invalid: `0x00` is a legitimate JSType (`CellType`).

**Fix:** state explicitly: `hdr = readQ(ptr); JSType = (hdr >> 40) & 0xFF`. Add a worked example with real header bytes. Reclassify the SA rows or mark them `UNKNOWN`.

### B5. Stub identities/offsets are unverified, and the stub-base convention conflicts with the K1 correction
`§22.7` treats these as facts:
- `gBase = VT + 0x106000`
- `T389 = rdG(gBase + 0xC28)` = `close()` stub
- `pollStub = T389 + 0xCB0` = `poll(209)`
- `sig = T389 + 0x19B0` = `sigreturn(417)`

The arithmetic is correct **if** `stub(N) = T389 + (N-6)*16` and the syscall numbers are right. But the document gives no 14.10 disassembly/readback artifact, and the roadmap states there are **no build-matched symbols**. `poll(209)` is a FreeBSD number; Orbis renumbering is not excluded. Also, the dossier’s K1 correction moved the oracle RIP from `T389+0x08` to the syscall at `T389+0x09`; v330k uses the **stub base** (`+0xCB0`), not `+0xCB9`. One of these conventions is wrong, or `mc_rax` must be pre-set for the `+9` form. The doc does not resolve it.

**Fix:** read and log the stub bytes, verify the embedded syscall immediate (`close=6`, `poll=0xD1`, `sigreturn=0x1A1`), pin the build, and state whether `mc_rip` lands at stub base (executes `mov eax,N`) or at the `syscall` instruction (requires `mc_rax=N`).

### B6. Restore set is incomplete
- Step 9 saves `d2+0x08`, `d2+0x20`.
- Step 10 writes `d2+0x10 = SA`, `d2+0x18 = fexe`.
- Step 14 restores only `d2+0x05`, `d2+0x08`, `d2+0x20`.

`d2+0x10` and `d2+0x18` are left pointing at fake structures. On the NOPE/return path, later JS/GC can crash and confound the diagnostic. C33/C36 mean a return is not expected, but the NOPE row explicitly depends on a return.

**Fix:** save and restore all five fields (`+0x05`, `+0x08`, `+0x10`, `+0x18`, `+0x20`) in reverse order, or document why the two are intentionally left and why that is safe.

### B7. `wr6` leaves the top 2 bytes of every pointer slot stale
`wr6` writes 6 bytes. `R3+0x108` (native function), `d2+0x10/+0x18` (fake pointers), and `SA+0x18` (mc_rdi) are 8-byte slots. If the high 2 bytes are not already zero, the pointer/RIP is non-canonical. The doc does not pre-zero or read back the full 8 bytes.

**Fix:** pre-zero the slots, use an 8-byte write where available, and read back the full pointer before the trigger. Log the high 2 bytes.

### B8. `R3` and `fexe` are undefined; the `SA+0x18` comment is contradictory
`R3` is used as the fake-ExecutableBase base (`R3+0x100`), the native function slot (`R3+0x108`), and the post-sigreturn stack (`R3+0x200`), but never defined. `fexe` is used in steps 10–11 without definition. Step 8 says `wr6(SA+0x18, 0)` “overwrites R3 field!” — but the address written is `SA+0x18`, not `R3+0x18`.

**Fix:** add a symbol table: `SA`, `VT`, `R3`, `fexe`, `d2`, `varr`, `gBase`, `T389`, `pollStub`, `sig` — with source/per-boot value and whether `R3 == SA`. Correct the step 8 comment to name the actual field.

### B9. `~2s` is overloaded, and “crash” vs “reload” is conflated
`§22.8` maps `~2s` to “NativeExecutableType or offset wrong; sigreturn rejected frame.” But `C36` already defines a `~2s` post-syscall crash with heap RSP. The same window also fits:
- dispatch crashed before sigreturn;
- sigreturn returned `EINVAL` and the thread continued;
- the wrong stub returned immediately;
- the frame was accepted with a bad RIP;
- the page reloaded due to a watchdog.

The `~32s` row says “crash/reload” without distinguishing a crash from a reload. A reload is not proof that `poll` slept.

**Fix:** add per-step beacons; run a timeout control (`poll(..., 3000)` vs `poll(..., 30000)`); record crash time, reload time, and mapping separately.

### B10. “Pre-registered” is unsupported; P0 is not done
`§22.11` calls v330k the first pre-registered differential test “under the framework.” P1 requires pre-registration of syscall/sink/observable/build **and** paired A/B + benign/dead-call controls. None are present. The P0 evidence freeze/claim registry is also not yet a real artifact.

**Fix:** label v330k a **timing probe**. Do not call it P1 or P1-compliant. Pre-register the P1 A/B design before the next run.

## What the panel accepts

- **Heap-filter math (`§22.2`) is correct.** `0x10008xxxxx` ≈ 68.7B = `0x1000000000` ≈ `2^36`; the old `2^40` filter was 16× too high. The corrected range is directionally right.
- **The morph direction is plausible.** JSType morph + NativeExecutable-style dispatch is a real JSC attack surface, and bypassing T374/GO is a legitimate simplification.
- **Frame offsets match the dossier’s Orbis readback.** The `+0x10` base, `mc_rip +0xA0`, `mc_rsp +0xB8`, `mc_len +0xC8`, `mc_fpformat +0xD0` pattern matches Q8F/v324X. One reviewer applied canonical FreeBSD layout (with `fs/gs/es/ds`) and got different offsets; that objection is **not** automatically correct for PS5, but the doc must cite the readback artifact rather than assume.
- **Stub arithmetic is internally consistent** with `stub(N) = T389 + (N-6)*16`: `poll(209) → +0xCB0`, `sigreturn(417) → +0x19B0`. The identities still need a build-pinned artifact.

## Contested panel points (do not treat as facts)

1. **`poll(NULL, 0, N)` behavior.** One model (nemotron) said it returns immediately on FreeBSD. POSIX and the FreeBSD/Linux man pages say `nfds = 0` waits for the timeout. This must be settled with a local control, not a model assertion. Either way, the timing-only oracle fails P1.
2. **mcontext layout.** One model (deepseek) applied the canonical FreeBSD `mcontext` with `fs/gs/es/ds` between `trapno` and `err`, which moves `mc_rip` to `+0xD0`. The dossier’s prior Orbis readback supports `+0xA0`; the PS5 layout is the authority, but the artifact must be shown. The unresolved `GO+0x10` vs `GO+0x40` conflict is the real issue.
3. **RDI pivot.** The panel says no pivot is shown. The v327p log says the design intent is to control RDI via the globalObject field; v330k's `d2+0x10 = SA` appears to be that slot, but the update never confirms it. That is a documentation/verification gap, not necessarily a fatal design flaw. It becomes fatal if `d2+0x10` is not the globalObject slot.
4. **Stub base vs stub+9.** The dossier’s K1 correction uses `T389+0x09`; v330k uses `T389+0xCB0`. If landing at the base, the stub’s `mov eax,N` sets the syscall; if landing at `+9`, `mc_rax` must be `N`. The doc must pick one and show the bytes.

## Must-fix before any run

1. **Stop calling v330k a P1 oracle or “SROP PROVEN.”** Demote to timing probe.
2. **Design a real P1 A/B** with an external sink (pre-opened pipe/file/host readback), paired runs differing only in syscall/arg, a benign negative control, and a known-dead-call control. Pre-register build, syscall number, sink, expected observable.
3. **Document and verify the RDI pivot** (`d2+0x10 = SA` → `RDI = SA`), and resolve the mcontext offset (`+0x10` vs `+0x40`) with a canary/readback.
4. **Publish the full SA overwrite map**; move the frame or prove `SA+0x58/+0x68` and the `0x480`-byte extent are safe.
5. **Clarify JSType extraction**: header word at the pointer, not the pointer; add a worked example; reclassify `0x00`.
6. **Pin the stub offsets** with disassembly/readback; resolve stub base vs `+9`; set `mc_rax` if needed.
7. **Complete the restore set** (`+0x05`, `+0x08`, `+0x10`, `+0x18`, `+0x20`); pre-zero or full-width-write every pointer slot.
8. **Define `R3`/`fexe`** and correct the `SA+0x18` comment.
9. **Add per-step beacons + a timeout control** so `~2s`/`~32s`/reload can be attributed.

## Revised P1 design (minimal, evidence-safe)

Use a syscall with a **host-visible sink**, not a sleep:

| Element | Design |
|---------|--------|
| Sink | pre-opened pipe write end; host/child reads a fixed token. Or a host-visible file. |
| A run | `write(fd, token, len)` via the SROP chain |
| B run | same chain, `write(-1, token, len)` (benign failure) |
| Dead-call control | an unused/known-dead syscall number with the same frame |
| No-trigger control | no morph/trigger; confirm no token |
| Build pin | firmware/build string + `gBase`/`T389` readback |
| Observable | token appears on host/file **only** in the A run |
| Record | beacon timeline, mapping address, crash time, host readback |
| Pass | categorical token differential; no token in controls |
| Fail | no token differential → P1 stays open; do not start P2 |

If a host-visible sink cannot be built, stop at the pre-registration and do not run. A 30s sleep is not a substitute.

## Truth status after review

| Claim | Status |
|-------|--------|
| Heap filter correction | ACCEPTED (math checks out) |
| Morph dispatch direction | PLAUSIBLE / UNPROVEN |
| v330k is a P1 oracle | **NO** |
| `~32s` proves SROP | **NO** (timing-only) |
| Sigreturn register install | **UNPROVEN** |
| Kernel R/W | **NOT PROVEN** |
| Sandbox escape | **NOT PROVEN** |
| Full 14.10 JB | **NOT PROVEN** |

## Panel provenance

All seven reviewers were read-only, used distinct OpenCode models, and ran no console tests. Their outputs were synthesized above; where a reviewer’s claim conflicted with the dossier or POSIX/FreeBSD behavior, it is marked **contested**, not adopted.
