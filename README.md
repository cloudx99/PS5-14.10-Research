<div align="center">

# PS5 Firmware 14.10 - Kernel Research

**Open, evidence-graded kernel and WebKit exploit research on PlayStation 5 firmware 14.10.**

WebKit userland exploitation, kernel attack-surface analysis, and a reproducible probe-and-evidence workflow.

[![Firmware](https://img.shields.io/badge/firmware-14.10-00439C?style=for-the-badge)](STATUS.md)
[![Milestone](https://img.shields.io/badge/milestone-50%2F100-yellow?style=for-the-badge)](docs/PROGRESS_AUDIT.md)
[![WebKit chain](https://img.shields.io/badge/WebKit%20chain-userland%20R%2FW%20proven-brightgreen?style=for-the-badge)](docs/WEBKIT_FINDINGS.md)
[![Kernel R/W](https://img.shields.io/badge/kernel%20R%2FW-not%20proven-red?style=for-the-badge)](STATUS.md)
[![Offline tests](https://img.shields.io/badge/offline%20tests-passing-brightgreen?style=for-the-badge)](tools/verify_offline.py)
[![Discord](https://img.shields.io/badge/Discord-join%20the%20server-5865F2?style=for-the-badge&logo=discord&logoColor=white)](https://discord.gg/NhUwNErxpj)

</div>

---

> [!TIP]
> **New here?** Start with [STATUS.md](STATUS.md) for the current snapshot, then the [entry vectors](#entry-vectors) below. Every claim in this repository carries its scope - nothing here claims kernel read/write, sandbox escape or a jailbreak unless a document proves it with the limits stated.

> [!IMPORTANT]
> **Honest status.** Kernel R/W, sandbox escape and a full 14.10 jailbreak are **NOT PROVEN**. The FontFace chain has userland WebProcess R/W and native dispatch on device, with SROP entry confirmed but register install unproven. The Canvas2D alias is a userland heap overlap only. The Lua loader's kernel surface is exhausted with no kernel pointers found.

As of 2026-12-13: 1,660 Lua probe scripts · 1,802 result captures · 207 documents under `docs/` · 43 probe phase directories · 235+ merged PRs · 150+ documented dead ends. The progress audit inventories 1,127 probe files and 1,224 result files.

---

## Contents

- [Start here](#start-here)
- [Status](#status)
- [Entry vectors](#entry-vectors)
- [Research progress](#research-progress)
- [Quick start](#quick-start)
- [Reference](#reference)
- [Repository map](#repository-map)
- [Userland entry](#userland-entry)
- [Using this repository with AI](#using-this-repository-with-ai)
- [Related research](#related-research)
- [Key constraints](#key-constraints)
- [Community and support](#community-and-support)
- [Documentation index](#documentation-index)
- [Why this is open source](#why-this-is-open-source)
- [Credits](#credits)
- [License](#license)

---

## Start here

| Reader | Entry point |
|---|---|
| Wants the current state of the project | [Status](#status), then [STATUS.md](STATUS.md) |
| Has a PS5 on 14.00-14.10 and wants to help test | [Quick start](#quick-start) and the tester note in [Using this repository with AI](#using-this-repository-with-ai) |
| An AI assistant ingesting the corpus | [Using this repository with AI](#using-this-repository-with-ai) |
| Wants to contribute | [Documentation index](#documentation-index) and [CONTRIBUTING.md](CONTRIBUTING.md) |

The project attacks the PS5 security stack from four directions:

- **Lua 5.1 loader** (TCP 9026, via game save exploit) for direct kernel/syscall research.
- **WebKit FontFace UAF exploit chain** (CVE-2026-43715), which has achieved **arbitrary WebProcess read/write and native function dispatch on-device**.
- **WebKit Packed-Winnerview exploit chain** (MetadataTable overflow), which consistently reaches the split-target stage with all pre-checks passing.
- **WebKit Canvas2D same-type alias**, proven only as userland heap overlap.

> **Goal:** userland code execution → kernel R/W → hypervisor bypass.

---

## Status

| Line | State |
|---|---|
| **FontFace UAF chain** (WebKit, primary) | Userland R/W, KASLR defeat, GOT mapping and JSType-morph native dispatch **PROVEN on-device**. SROP entry confirmed (v327q); register install **UNPROVEN**. |
| **Packed-Winnerview chain** (WebKit) | `SPLIT_TARGET` every boot with all pre-checks passing; blocked at the WeakPtr shape marker (`mk=0`). |
| **Canvas2D same-type alias** (WebKit) | **PROVEN** userland heap overlap between two `CanvasRenderingContext2D` wrappers; 16/16 tested channels carry bidirectionally. |
| **Lua 5.1 loader** (game process) | Kernel attack surface exhausted - no kernel pointers found. |
| **Kernel R/W · sandbox escape · full 14.10 jailbreak** | **NOT PROVEN** |

### Active leads (ranked)

1. **SROP completion (WebKit, active).** SROP entry via morph dispatch is documented (v327q, PARTIAL - entry evidence only): sigreturn consumed the frame and entered the syscall. Register install is **UNPROVEN** - no returnable-SROP artifact exists yet, and chained sigreturn is blocked. The intended full chain is: morph dispatch → sigreturn(frame) → kernel restores registers → jump to mc_rip (any syscall stub).
2. **Kernel syscall execution via SROP.** Once SROP is proven: nanosleep → write() → socket+connect → full TCP exfiltration from the WebProcess. This gives arbitrary kernel syscall invocation from the browser; kernel R/W then requires a privileged syscall or a kernel pointer leak reachable from the WebProcess sandbox.
3. **Kernel pointer acquisition from WebProcess.** The Lua loader exhausted all kernel pointer leak surfaces from the game process. The WebProcess may have different sandbox boundaries - different open file descriptors, device access and sysctl visibility. Once syscall execution exists, enumerate the WebProcess attack surface.
4. **Kernel copyout TOCTOU exploitation.** Blocking syscalls (recv, kevent) do not re-validate the buffer VA after wakeup (PR #137). munmap + MAP_FIXED remap during the block redirects the kernel write to a new page (15/15 both paths). The kernel sanitizes output data; combined with WebProcess syscall execution this becomes more powerful.

### Closed or superseded

- ~~JSC crash corpus~~ - FontFace UAF is the working vector; corpus approach superseded
- ~~Kernel image acquisition~~ - not needed; WebKit exploit chain proceeds without kernel dump
- ~~BSD-native syscall range~~ - Lua loader kernel surface exhausted; WebProcess syscalls are the new frontier
- ~~GOT cluster scan~~ - resolved: JSType morph bypasses GOT-based dispatch entirely (v312)
- ~~Butterfly slot identification~~ - resolved: JSType morph doesn't need a specific butterfly slot (v312)
- ~~OOB frame writes via length hack~~ - dead: corrupts adjacent GC objects past the 192-byte backing store (v314)

---

## Entry vectors

### 1. Lua 5.1 loader (secondary; kernel surface exhausted)

The game **Hamidashi Creative** (Artemis/Lua engine) loads a modified save file that starts a TCP listener on port 9026. Lua probe scripts are sent over the network. This provides:

- Direct memory read/write via the `memory.*` API
- Syscall invocation via `make_syscall(N)` (bypasses the Lua-side filter; kernel restrictions still apply)
- GPU mmap for large heap R/W (256+ pages, no guard pages)
- CClosure function pointer redirect for calling existing Lua C functions
- `native.fcall_with_rax` for arbitrary userland function calls
- Thread creation via `thr_create(430)` with full register control
- Per-connection ASLR (fresh process per TCP connection)

Kernel R/W from the game process is **NOT PROVEN**; every primitive listed here is userland.

### 2. WebKit FontFace UAF (primary chain)

The PS5's built-in browser runs a WebKit engine (Safari 17.0-era, JIT disabled, LLInt only). **CVE-2026-43715 (CSSFontFace use-after-free)** is the active exploit vector: a staged chain with on-device WebProcess artifacts (walk0 v137-v327q) and cross-boot address stability recorded across 90+ boots. SROP entry is confirmed but register install is **UNPROVEN**; kernel R/W, sandbox escape and full jailbreak are **NOT PROVEN**.

Exploit chain stages (private probe `walk0.html`, not published; public subset in `probes/`):

```
FontFace UAF → heap spray reclaim → CSS oracle (arbitrary 48-bit read)
  → TypedArray backing store redirect (arbitrary R/W)
    → GOT mapping → syscall stub table discovery
      → JSType morph (arbitrary native function dispatch) PROVEN v312
        → SROP via sigreturn (entry v327q; register install UNPROVEN)
```

The per-stage primitive table, key addresses and platform constraints are in [Reference](#reference); the write-up is in [docs/WEBKIT_FINDINGS.md](docs/WEBKIT_FINDINGS.md) and [docs/WEBKIT_CORPUS.md](docs/WEBKIT_CORPUS.md).

### 3. WebKit Packed-Winnerview (MetadataTable overflow)

A second browser exploit chain on the same WebKit engine via a different vulnerability class: **MetadataTable overflow via packed object corruption** (CVE-2026-64784) in the JavaScriptCore (JSC) bmalloc infrastructure. Same DNS hijack infrastructure (`manuals.playstation.net`), different exploit mechanism. Scope: browser-side chain only - no arbitrary read/write has been achieved (`mk=0` blocks the pivot); kernel R/W and sandbox escape are **NOT PROVEN**.

Current status:

```
MetadataTable overflow → heap spray (1700 stream pairs + 1400 face carriers)
  → calibrated slot reclaim → SPLIT_TARGET (string/dash branch)
    → packed self-read (BLOCKED: mk=0 WeakPtr shape marker)
```

- **SPLIT_TARGET** fires consistently on every boot (both string and dash branches)
- **All pre-checks pass** on the string branch: `add=1|reg=1|det=1|car=1|b4=1|b5=1|src=1`
- **Blocked at mk=0**: the packed object at the target slot lacks the expected WeakPtr shape marker byte
- **OOM mitigated**: FACE_CARRIER_COUNT reduced from 2000 to 1400

Verdict breakdown (18 runs, one log, 2026-12-12):

| Verdict | Count | Branch |
|---------|-------|--------|
| `WEAKPTR_SHAPE_FIRST (mk=0)` | 9 | string |
| `EARLY_PLAN_GEOMETRY_DRIFT` | 6 | dash |
| `STAGE_ADDRESS_VALIDATION` | 3 | string |

Counts are from a single 18-run log; they are indicative frequencies, not measured success rates. See [docs/PACKED_WINNERVIEW_CHAIN_14_10.md](docs/PACKED_WINNERVIEW_CHAIN_14_10.md).

### 4. WebKit Canvas2D same-type alias (userland primitive)

A third browser-side primitive, separate from both chains above: alpha-getter re-entrancy during `getContext('bitmaprenderer')` plus a 20-context same-type spray with unique `lineWidth` markers leaves a stale victim context aliased to the spray. Verified bidirectionally (write through the victim, read through the spray, and the reverse) across 16/16 tested channels (V8462-V8468, **PROVEN** on 14.10); the alias index is dynamic per run (0, 5, 6, 15 observed) and must be discovered at runtime. This is heap overlap between two `CanvasRenderingContext2D` wrappers - **not kernel R/W, no sandbox escape** - and it does not depend on the FontFace getter chain. Numeric channels reject pointer-shaped doubles (14.22 measurement, SKYDOY V130; no 14.10 result reported), so only string channels are pointer-bearing. See [docs/WEBKIT_FINDINGS.md](docs/WEBKIT_FINDINGS.md) and [docs/FINDINGS_2026-12-13_canvas_alias_gc.md](docs/FINDINGS_2026-12-13_canvas_alias_gc.md).

---

<!-- RESEARCH_PROGRESS:START -->
## Research progress

[![14.10 evidence-weighted milestone estimate: 50/100](docs/images/research_progress.svg)](docs/PROGRESS_AUDIT.md)

**50/100 (~50%) on a subjective, evidence-weighted milestone rubric.** This is not a measured percentage of unknown exploit work, time remaining, or probability of success. **Kernel read/write on 14.10 is not demonstrated.** Hypervisor bypass is excluded from this score.

| Milestone | Points earned / weight |
|---|---:|
| 14.10 research environment | 5/5 |
| Probe tooling and captured evidence | 10/10 |
| Target characterization | 10/10 |
| Kernel attack surface mapping | 9/10 |
| WebKit Packed-Winnerview exploit chain | 4/10 |
| WebKit FontFace UAF exploit chain (primary) | 12/15 |
| Validated 14.10 kernel vulnerability | 0/10 |
| Demonstrated 14.10 kernel read/write | 0/20 |
| Repeatable complete kernel exploit | 0/10 |

Audited 2026-12-13. [Evidence and counting rules](docs/PROGRESS_AUDIT.md) · [Machine-readable rubric](docs/progress.json)

**Correction:** Probe 45c retracts earlier `fn_addr`/ROP execution and W^X-bypass claims. Those are not credited by this meter; historical diagrams and older findings are not current proof. 13.60 artifacts do not establish 14.10 exploitability.
<!-- RESEARCH_PROGRESS:END -->

---

## Quick start

```bash
# Send a probe (Python)
PYTHONIOENCODING=utf-8 python tools/send_probe.py --save probes/phase14_final_push/56c_redirect_nonvm.lua

# Send a probe (PowerShell, no Python required)
.\tools\send_probe.ps1 probes\phase14_final_push\56c_redirect_nonvm.lua -Save

# Run multiple probes sequentially
python tools/run_probe_batch.py probes/phase17_new_vectors/271*.lua

# KASLR brute-force driver (multi-connection)
python tools/kaslr_bruteforce.py --ps5-ip YOUR_PS5_IP --step 0x200000

# Syscall isolation sweep (one connection per number)
python tools/syscall_isolation_sweep.py --range 661-670

# Harvest WebKit crash corpus from public regression tests (writes to results/webkit/corpus/)
python tools/webkit_crash_corpus.py harvest

# Hardware-free CI verification (no console needed)
python tools/verify_offline.py
```

See [tools/README.md](tools/README.md) for tool documentation.

---

## Reference

Deep reference tables, folded for length. Each section carries its own scope notes.

<details>
<summary><b>Attack surface diagram</b></summary>

```
+------------------------------------------------------------------+
|                    PS5 Security Architecture                     |
|                                                                  |
|  +------------------------------------------------------------+  |
|  |  ENTRY VECTORS                                             |  |
|  |  1  Lua 5.1 loader - TCP 9026, game save (game process)    |  |
|  |  2  WebKit FontFace UAF - CVE-2026-43715 (WebProcess)      |  |
|  |  3  WebKit Packed-Winnerview - MetadataTable overflow      |  |
|  |  4  WebKit Canvas2D same-type alias (userland overlap)     |  |
|  +---------------------------+--------------------------------+  |
|                              |                                   |
|  +---------------------------v--------------------------------+  |
|  |  USERLAND                                                  |  |
|  |  Game process (Lua loader) |  WebProcess (browser sandbox) |  |
|  |  Heap R/W, thread ROP,     |  Arbitrary R/W, JSType        |  |
|  |  syscall invoke, CClosure  |  morph, SROP (in progress)    |  |
|  +---------------------------+--------------------------------+  |
|                              |                                   |
|  +---------------------------v--------------------------------+  |
|  |  FreeBSD KERNEL (Sony-modified)                            |  |
|  |  676 syscalls (measured sysent)  |  Sony device drivers    |  |
|  |  UMTX subsystem  |  VM subsystem  |  Network stack         |  |
|  +---------------------------+--------------------------------+  |
|                              |                                   |
|  +---------------------------v--------------------------------+  |
|  |  DEVICE DRIVERS / COPROCESSORS                             |  |
|  |  /dev/ajm (A53 coprocessor)  |  /dev/gc  |  /dev/dce       |  |
|  |  34 of 76 /dev nodes open from the game process            |  |
|  +---------------------------+--------------------------------+  |
|                              |                                   |
|  +---------------------------v--------------------------------+  |
|  |  HYPERVISOR                                                |  |
|  |  requires kernel R/W - not reached                         |  |
|  |  kernel R/W and sandbox escape NOT PROVEN                  |  |
|  +------------------------------------------------------------+  |
+------------------------------------------------------------------+
```

</details>

<details>
<summary><b>Environment</b></summary>

| Property | Value |
|----------|-------|
| Firmware | 14.10 |
| Kernel | FreeBSD r230171 (2026-09-28) |
| Entry points | Lua 5.1 loader on TCP 9026 + WebKit browser engine |
| Page size | 16 KB (0x4000) |
| CPU | Zen 2, 8C/16T (16 logical cores) |
| Securelevel | 1024 (PS5-specific) |
| Measured sysent | 676 entries (677+ lethal) |
| Open /dev nodes | 34 of 76 (gc, dce, ajm, dmem0-2, rng, gic, camera, usb, hid, bt, notification*, HMD sets) |
| Consoles tested | 2 (primary + second-console confirmation, PR #95) |

</details>

<details>
<summary><b>Working primitives - WebKit chain (primary)</b></summary>

Each artifact is confirmed on PS5 14.10 unless labelled UNPROVEN.

| Primitive | Method | Evidence |
|-----------|--------|----------|
| **Arbitrary read (48-bit)** | CSS oracle via `faces[zi].style` - forged CSSFontFace struct returns arbitrary memory as Latin-1 | walk0 v137+; 90+ boots |
| **Arbitrary read (raw bytes)** | TypedArray backing store redirect - `rdr(addr, len)` + `rdV(offset)` reads raw bytes, no null truncation | walk0 v137+; 90+ boots |
| **Arbitrary write** | OOB write via corrupted ArrayBuffer - `wr6(offset, value)` writes 6 bytes at h0+offset | walk0 v137+; 90+ boots |
| **KASLR defeat** | VT (vtable pointer) leaked from UAF'd object → all code/data addresses derived | Every boot |
| **GOT mapping** | gBase = VT + 0x106000 → full .got.plt readable. 389 entries mapped. T389 = close (low12=0xC10 stable) | walk0 v148+; 62+ boots |
| **Syscall stub table** | 16-byte stride from T389: `stub(N) = T389 + (N-6)*16`. close/nanosleep/sigreturn all computed | walk0 v230+; v313 |
| **Native function dispatch** | JSType morph: copy InternalFunction header onto TypedArray → LLInt sees JSType=27 → calls fn at +0x10 | v312 PROVEN |
| **Sigreturn callable** | Morph dispatch to T389+0x19B0 (SYS 417) - sigreturn entered, crashed from garbage frame | v313 |
| **SROP frame construction** | ucontext_t written at JSGlobalObject (large GC allocation, safe from OOB corruption) | v314b |
| **SROP entry via morph dispatch** | sigreturn consumed the frame and entered the syscall (v327q) | Entry confirmed; register install UNPROVEN |

Boot counts are running totals from the research log, not per-primitive controlled counts; the documented breakdown covers cross-boot address stability (T389 low12 = 0xC10 across 90+ boots). Entries that list a probe version are single-probe artifacts, not boot-count claims.

</details>

<details>
<summary><b>Key addresses (cross-boot stable)</b></summary>

| Symbol | Value/Formula |
|--------|--------------|
| JSGlobalObject | 0x10004fdb68 (JSType=51) |
| Butterfly | DYNAMIC - read from JSGlobalObject+0x08 each boot |
| gBase (.got.plt) | VT + 0x106000 |
| GOT[389] = close | gBase + 3112 (0xC28); the close stub T389 measures low12 = 0xC10 in every recorded boot |
| sigreturn stub | T389 + 0x19B0 (SYS 417) |
| Any syscall N | T389 + (N-6)*16 |

</details>

<details>
<summary><b>Platform constraints (WebKit surface)</b></summary>

- **BigInt unusable** (exposed but hangs the PS5 browser - all arithmetic is Number-only, 48-bit max)
- **No WebAssembly**, no SharedArrayBuffer, no WebGL
- **JIT compiler dead** - pool stays RW, never RX
- **mprotect(PROT_EXEC) blocked** - kernel MAC policy
- **.text is XOM** (execute-only) - both WebKit and libkernel, unreadable
- **Full RELRO** - GOT is read-only (hardware-enforced)
- **One UAF per reboot** - single-shot exploit, must succeed first try

</details>

<details>
<summary><b>Working primitives - Lua loader (secondary)</b></summary>

| Primitive | How | Probe |
|-----------|-----|-------|
| **Child thread ROP syscalls** | `thr_new(455)` spawns child with controlled stack. Full 4-arg ROP: pop_rax, pop_rdi, pop_rsi, pop_rdx, pop_rcx gadgets. getpid, write, socketpair confirmed from child. No r8/r9 gadgets (max 4 args). | 271g/272a, 384b/386a |
| **Child thread TLS fix** | `sysarch(SET_FSBASE=129, &fake_tcb)` as first child ROP op. 4KB self-referencing buffer. Without it, any failing syscall crashes on `%fs:0` errno access. | 384b |
| **Thread ROP execution** | `thr_create(430)` with CS=0x43/SS=0x3B, full GP register control. Also `thr_new(455)` with simpler `start_func(arg)` interface. | 156c/156d, 56l |
| **Kernel copyout TOCTOU** | Blocking syscalls (recv, kevent) don't re-validate buffer VA after wakeup. munmap + MAP_FIXED remap during block redirects kernel write to new page (15/15 both paths). Kernel sanitizes output data. | 398d/398e, PR #137 |
| **Arbitrary userland function calls** | `native.fcall_with_rax`: getpid=0x22a, socket=0x16, close=0x0 all correct | 129b |
| **C11 threading** | `Thrd_create` spawns 5+ concurrent threads with join. `Atomic_fetch_add_8` as entry verified. Budget: 8 children max. | 126g/126h, PR #71 |
| **Heap R/W (256+ pages)** | GPU mmap adjacency, no guard pages | 41c |
| **CClosure function redirect** | Selected existing Lua C targets (rawequal/rawget/type) produced target-like outputs with restore checks. Eboot gadget execution via +0x20 redirect. | 56c/56f, 56d-56d7 |
| **Raw syscall invocation** | `make_syscall(N)` for tested numbers. Bypasses Lua-side filter only; kernel restrictions apply. | multiple |
| **Userland ASLR bypass** | `dynlib_get_info(593)` returns base addresses for 39 userland modules. Kernel ASLR is separate. | 41o |
| **Full process VM map** | sys 674 returns 317 named regions with protections. All userland VA, zero kernel pointers. | 55e/55f |
| **EVFILT_TIMER + socketpair** | kqueue(362) + kevent(363) with EVFILT_TIMER(-7) at 1ms resolution. AF_UNIX socketpair (SOCK_DGRAM) pipeline confirmed. | 271i |
| **Network packet injection** | RAW socket + IP_HDRINCL, TCP connect-back with ARP responder | 34-39 |
| **sys 624 VM operation counter** | +5 per mmap, zero jitter, monotonic. Side channel for counting kernel VM ops. | 52b |
| **Device inventory** | 34 of 76 `/dev` nodes open from game process. ioctl(54) reaches all 34 drivers. Full overcopy scan across all nodes: clean. | 259a-287a, 387c |
| **UMTX functional** | UMTX_OP_WAIT blocks on value match, NWAKE_PRIVATE returns 0, MUTEX_LOCK writes owner TID | 56i2, 152k |
| **Event flag family (538-546)** | evf_create(538) returns handles, evf_wait blocks, evf_trywait returns immediately. Live kernel objects. | 65 (PR #65) |
| **Jail mapping** | Game process jail measured: restricted filesystem, no fork/rfork, limited device access, port binding restricted (bind() refuses ports >= 40000; tested range 1024-32767). | PR #85 |
| **13.60 contract index** | 145/145 Sony syscall handler argument shapes recovered from 13.60 kernel decompile. Enables targeted 14.10 probing. | PR #80 |

</details>

<details>
<summary><b>Hard walls (blockers)</b></summary>

FontFace UAF chain:

| Wall | Detail | Status |
|------|--------|--------|
| **SROP frame validation** | SROP entry via morph is documented (v327q, PARTIAL - entry evidence only). No frame-consumption or register-install artifact yet: v315/v316 are confounded, and chained sigreturn is blocked (C1 PARTIAL). The frame may be wrong for Orbis mcontext_t, or the return address after nanosleep invalid. Kernel R/W is NOT PROVEN. | Active |
| **.text is XOM** | Both WebKit and libkernel .text are execute-only - cannot read gadgets or verify stub contents. All code addresses computed from known offsets. | Permanent |

Packed-Winnerview chain:

| Wall | Detail | Status |
|------|--------|--------|
| **WeakPtr shape marker (mk=0)** | String branch hits consistently, all 7 pre-checks pass, but the packed object at the target slot lacks the expected WeakPtr shape marker byte. The spray layout is correct but a non-WeakPtr allocation lands in the target slot. | Active |
| **CalIndex drift** | The calibration index drifts between 1498-1598 across runs. The ZigZag-style overwrite (`early_string_index = idx`) partially compensates but heap layout variability remains. | Investigating |
| **OOM pressure** | PS5 browser heap is ~256 MiB. Face spray at 2000 caused OOM; reduced to 1400. Further reduction may be needed if larger spray experiments are tried. | Mitigated |
| **Full RELRO (hardware-enforced)** | GOT is read-only. Cannot overwrite GOT entries to redirect calls. JSType morph bypasses this entirely. | Bypassed (PROVEN) |
| **JIT compiler dead** | JIT pool stays RW, never transitions to RX. No JIT spraying possible. | Permanent |
| **mprotect(PROT_EXEC) blocked** | Kernel MAC policy prevents making any page executable. All code execution must use existing code (ROP/SROP). | Permanent |
| **BigInt unusable** | BigInt is exposed by the engine but hangs the PS5 browser. All 48-bit arithmetic uses Number-only math (`val%256` instead of `val&0xFF`). | Permanent |
| **One UAF per reboot** | Single-shot exploit - the entire chain must succeed in one run. | Permanent |

Lua loader:

| Wall | Detail |
|------|--------|
| **No kernel pointers found** | 30+ info leak surfaces tested from game process. Zero kernel pointers. GPU page pool zeroed (8M qwords). |
| **W^X enforced at hypervisor** | `mmap(RWX)` gives RW only. `mprotect(EXEC)` always refused. Hypervisor enforces below kernel. |
| **All major CVEs dead** | msync, IPV6_MSFILTER, KTLS, kqueue race, UMTX SHM - all dead on 14.10. |
| **Device ioctls exhausted** | 34 open /dev nodes, ~80K calls. Zero overcopy, zero kernel pointers. |
| **Sysent ends at 676** | 677+ lethal. Sony-private range (532-676) fully contracted. |

</details>

<details>
<summary><b>Tested KASLR candidates</b></summary>

| Technique | Result | Probe |
|-----------|--------|-------|
| AF_ROUTE kernel pointer leak (Relapse) | 53b layout sanitized; `RTM_GET` `RTA_AUTHOR` (0x1f0/0x41) reported a read-only kernel pointer leak on the test unit (kernel text, lock class, canary, `&__stack_chk_guard`; 0x1c8 bytes, 2/2 chain runs, RTM-LEAK). Absolute base still needs 14.10 RVAs; ZigZag `krecon.js` claim is COMMUNITY. | 53b, RTM-LEAK |
| mincore/msync/madvise oracle | Lethal | 56k |
| Timing side-channel via CClosure redirect | SMAP blocks | 56j |
| Signal handler fault recovery oracle | Handler bypasses pcall | 56k2/56k3 |
| RDMSR (sys 626, 567) | Returns -1 | 54k |
| kldstat/kldnext (sys 307, 308) | Lethal | 56k4/56k5 |
| mod* syscalls (sys 300-302) | Returns -1 | 56k5 |
| kldsym (sys 337) | Lethal | 171a |
| sysctl kernel pointer scan | All sentinels | multiple |
| sys 674 VM map (317 regions) | All userland VA | 55e/55f |
| sys 649 module members | Userland addresses only | 54k |
| kinfo_proc full dump | Only sentinels | multiple |
| net.route.iflistl scan | sockaddr/MAC, no pointers | 54f |
| sys 593 deep struct scan | NID hashes, not pointers | 54f |
| sys 639/638 memory region | Returns -1 | 54f |
| kern.proc.filedesc/vmmap | Blocked (ret=-1) | multiple |
| sys 588 (13.60 exploit path) | No-op on 14.10 | 54d |
| GPU pool uninitialized pages | Pool zeroes all pages on allocation (8M qwords = 0) | 348a |
| NET_RT_DUMP deep scan | All "kernel ptrs" are sockaddr boundary artifacts | 56e/56e2 |
| CClosure deep Lua stack read | Only userland heap/eboot pointers | 56d5-56d7 |
| sys 624 side channel | No intra-kernel discrimination | 56f |
| Sysctl deep scan (all CTL_* trees) | Zero kernel pointers | 56g3 |
| Timing KASLR (mprotect batch) | Scheduling noise only | 56h-56i2 |
| Ioctl overcopy scan (34 /dev nodes) | All clean, zero overcopy | 56m, 387a/387c |
| Signal delivery frame (sendsig) | 2128B frame zero-initialized, all userland | 56r |
| Thread ucontext register dump | All 304 dwords userland, zero kernel ptrs | 56n |
| getsockopt (TCP_INFO, SO_LINGER, etc.) | No kernel pointers | 56n |
| Unix SCM_CREDS / sigaction / fstat / getdirentries | All clean | 56o |
| getrusage / SO_TIMESTAMP / procctl / getrlimit | All clean | 56p |
| CVE-2026-3038 sa_len=127 overflow | Accepted without panic, likely patched | 56e |

</details>

<details>
<summary><b>Exploit chain diagrams</b></summary>

FontFace chain:

```mermaid
graph LR
    A["PS5 Browser<br/>(User Guide)"] -->|DNS redirect| B["FontFace UAF<br/>(CVE-2026-43715)"]
    B -->|heap spray reclaim| C["CSS Oracle<br/>48-bit arbitrary read"]
    C -->|TypedArray redirect| D["Arbitrary R/W<br/>read + write anywhere"]
    D -->|GOT + stub table| E["JSType morph<br/>native function dispatch<br/>CONFIRMED"]
    E -->|sigreturn stub| F["SROP chain<br/>frame validation active<br/>UNPROVEN"]
    F -->|syscall execution| G["Kernel R/W<br/>not demonstrated"]
    G -->|requires kernel R/W| H["Hypervisor bypass<br/>not demonstrated"]

    style A fill:#2d5016,stroke:#4a8c2a,color:#fff
    style B fill:#2d5016,stroke:#4a8c2a,color:#fff
    style C fill:#2d5016,stroke:#4a8c2a,color:#fff
    style D fill:#2d5016,stroke:#4a8c2a,color:#fff
    style E fill:#2d5016,stroke:#4a8c2a,color:#fff
    style F fill:#d4a800,stroke:#ffd700,color:#000
    style G fill:#8b0000,stroke:#cd5c5c,color:#fff
    style H fill:#8b0000,stroke:#cd5c5c,color:#fff
```

Green = confirmed on-device (userland); amber = active and unproven; red = not demonstrated.

Packed-Winnerview chain:

```mermaid
graph LR
    W1["PS5 Browser<br/>(User Guide)"] -->|DNS redirect| W2["MetadataTable overflow<br/>(packed object corruption)"]
    W2 -->|"heap spray 1700 strings + 1400 faces"| W3["Calibrated slot reclaim"]
    W3 -->|"SPLIT_TARGET, string/dash branch"| W4["Packed self-read<br/>BLOCKED: WeakPtr mk=0"]
    W4 -.->|not demonstrated| W5["Packed R/W<br/>not demonstrated"]

    style W1 fill:#2d5016,stroke:#4a8c2a,color:#fff
    style W2 fill:#d4a800,stroke:#ffd700,color:#000
    style W3 fill:#d4a800,stroke:#ffd700,color:#000
    style W4 fill:#8b0000,stroke:#cd5c5c,color:#fff
    style W5 fill:#8b0000,stroke:#cd5c5c,color:#fff
```

Lua loader:

```mermaid
graph LR
    A2["Hamidashi Creative<br/>(Artemis Engine)"] -->|modified save file| B2["Lua 5.1 Loader<br/>TCP 9026"]
    B2 -->|memory.* / syscall.*| C2["Userland primitives<br/>Thread ROP, heap R/W,<br/>arbitrary calls"]
    C2 -->|"kernel surface exhausted"| D2["No kernel pointers<br/>found"]

    style A2 fill:#2d5016,stroke:#4a8c2a,color:#fff
    style B2 fill:#2d5016,stroke:#4a8c2a,color:#fff
    style C2 fill:#2d5016,stroke:#4a8c2a,color:#fff
    style D2 fill:#8b0000,stroke:#cd5c5c,color:#fff
```

</details>

<details>
<summary><b>CVE assessments</b></summary>

This project has reviewed 38 FreeBSD CVEs and disclosures from the 2024-2026 window ([scan](docs/CVE_SCAN_2026_10.md)). The table lists entries with a document in this repository plus community-nominated candidates:

| CVE | Title | Status | Document |
|-----|-------|--------|----------|
| CVE-2026-49418 | msync device-pager UAF | **DEAD** - MS_INVALIDATE returns -1 on all mappings | [Assessment](docs/CVE-2026-49418-PS5-14.10.md) |
| CVE-2024-43102 | UMTX SHM race | **DEAD** - UMTX_OP_SHM is stubbed; `_umtx_op` itself is syscall 454 and alive | [Evidence](docs/UMTX_454_EVIDENCE.md) |
| CVE-2026-49412 | IPV6_MSFILTER UAF | **DEAD** - Sony removed RFC 3678 API | [Evidence](docs/MSYNC_CVE_2026_49418.md) |
| CVE-2026-45257 | KTLS page-cache overwrite | **DEAD** - Sony did not include KTLS | [Evidence](docs/MSYNC_CVE_2026_49418.md) |
| CVE-2026-49419 | Kernel vulnerability | Assessed | [Assessment](docs/CVE-2026-49419-PS5-14.10.md) |
| CVE-2026-49422 | RACK TCP | Assessed | [Assessment](docs/CVE-2026-49422-PS5-14.10.md) |
| CVE-2026-49424 | Linuxulator | Assessed | [Assessment](docs/CVE-2026-49424-PS5-14.10.md) |
| CVE-2026-49427 | Kernel vulnerability | Assessed | [Assessment](docs/CVE-2026-49427-PS5-14.10.md) |
| CVE-2026-58083 | Kernel vulnerability | Assessed | [Assessment](docs/CVE-2026-58083-PS5-14.10.md) |
| CVE-2026-58090 | Kernel vulnerability | Assessed | [Assessment](docs/CVE-2026-58090-PS5-14.10.md) |
| CVE-2026-58093 | Kernel vulnerability | Assessed | [Assessment](docs/CVE-2026-58093-PS5-14.10.md) |
| CVE-2026-58087 | semctl GETALL/SETALL heap OOB | **COMMUNITY** candidate; **DEAD** in this project's scan - semget(221) and `__semctl`(510) kill the process, so no semaphore set can be created | [Scan](docs/CVE_SCAN_2026_10.md) |
| CVE-2026-58098 | Kernel vulnerability (semop) | **COMMUNITY** candidate - not assessed here; semop(222) is lethal on 14.10 | [Sysent](docs/SYSENT_PRESENCE_14_10.md) |
| CVE-2026-101308 | Kernel vulnerability (sound(4)) | **COMMUNITY** candidate - not assessed here | - |
| CVE-2026-45258 | Kernel vulnerability | Assessed | [Assessment](docs/CVE-2026-45258-PS5-14.10.md) |
| CVE-2026-7270 | execve argument overflow | **COMMUNITY** candidate - assessed here; PS5 applicability unconfirmed, execve reachability not established | [Assessment](docs/CVE-2026-7270-ASSESSMENT.md) |
| CVE-2019-5607 | SCM_RIGHTS | Binary verified | [Chain](docs/CVE-2019-5607-EXPLOIT-CHAIN.md) |

</details>

---

## Repository map

```
probes/                              # 1,698 files (1,660 Lua probes) in 43 phase dirs plus 8 root-level probes; full private corpus is larger
  phase1_identity_layout/            # 01-08: system ID, syscalls, memory layout
  phase2_kernel_objects/             # 09-21: UMTX, nwake, dmem, AIO, kqueue
  phase3_signals_codexec/            # 22-26: signals, sigaltstack, W^X, XOM
  phase4_ipc_network/                # 27-31: threading, fd passing, socket opts
  phase5_buffer_io/                  # 32-33: buffer stress, MSG_DONTWAIT
  phase6_raw_packets/                # 34-39: RAW sockets, fragments, IP options
  phase7_heap_exploitation/          # 40-41: GPU mmap, heap R/W, ROP, ASLR bypass
  phase8_live_network/               # 40tcp, 42: TCP fuzz, ktimer, live testing
  phase9_kaslr_defeat/               # 42b-42j: KASLR attempts, ROP architecture
  phase10_untested_theories/         # 43a+: theory-driven probes
  phase11_network_attacks/           # 48a-50d: SCTP, IPv6, TCP inject, exotic protocols
  phase12_kernel_analysis/           # 51a+: kernel dump sysent analysis
  phase12_kernel_dump/               # Kernel dump analysis tools
  phase13_52batch/                   # 52a-52b: Sony syscall survey 627-676 + 624 oracle
  phase13_53batch/                   # 53a-53d: evidence-audit retests
  phase13_webkit/                    # 36 published browser probes (the full private corpus is larger): FontFace UAF line, Canvas2D alias line, data-gather, corpus runners
  phase14_cclosure_redirect/         # CClosure +0x20 redirect experiments
  phase14_final_push/                # 54a-56l: deep syscall survey, CClosure, KASLR exhaustive
  phase15_jailbreak/                 # 67a-67c: msync device-pager UAF, poll fd UAF
  phase15_native_sysent/             # 57a+: native sysent survey, msync CVE probe
  phase16_kwrite/                    # 65a+: sys601 buffers, AIO and kqueue races
  phase16_thr_create_crash/          # thr_create(430) crash analysis and CS=0x43 fix
  phase17_new_vectors/               # 676 probes: massive vector exploration
  phase17_seg_hypothesis/            # Segment register hypothesis testing
  phase17_threading/                 # Threading primitive development
  phase18_bsd_native/                # 388a+: BSD-native syscalls, ksem deep exploration
  phase18_race_conditions/           # Race condition setup
  phase18_race_ingredients/          # Race primitive building blocks
  phase19_posixshm/                  # 391a+: shm_open, sendfile and shm truncation UAF
  phase19_umtx_454/                  # 25 probes: UMTX on syscall 454 (corrected from 557)
  phase20_bsd_deep/                  # 392a+: remaining BSD data-returning syscalls
  phase20_kaslr_oracle/              # 160a-165a: KASLR fingerprints, sysctl leak walk, msgbuf dump
  phase20_pup_device/                # 110c: PUP device access
  phase21_kernel_exploit/            # 167a+: device-pager races, partial munmap reuse
  phase21_kernel_leak/               # 121a+: sys642/657 gates, GPU command ranges, msync baselines
  phase21_next_vectors/              # 393a+: dl_get_metadata, sysctl TOCTOU, chain debug
  phase22_cve_hunt/                  # 145a+: RACK TCP, POSIX SHM, UMTX PI-mutex races
  phase22_dem9n101/                  # C1/P-series: evf shape hunt, dmem reach, msync CVE, thr_create
  phase22_threaded_races/            # 113 probes: PI-mutex races, gadget catalog, child syscalls
  phase23_cve_reachability/          # 50e+: IPv6 MSFILTER, KTLS, sigsys, CClosure gadget scan
  phase24_thread_rop/                # 127a+: child-thread ROP syscalls, gadget scans
  phase25_sys625_msr/                # 128a+: sys625 survey, UMTX/mmap/cv races
  phase26_cve_vectors/               # 58d: TIOCSCTTY reachability

results/                             # 2,620 raw captures in 39 phase dirs (txt, json, md, C and asm dumps)

tools/                               # 74 top-level scripts plus 8 tool dirs (170 files)
  send_probe.py                      # Primary probe sender (Python, TCP with 8B LE prefix)
  send_probe.ps1                     # PowerShell probe sender (no Python required)
  run_probe_batch.py                 # Bounded sequential probe execution
  kaslr_bruteforce.py                # Multi-connection KASLR brute-force driver
  syscall_isolation_sweep.py         # One-connection-per-syscall measurement
  webkit_crash_corpus.py             # JSC/WebKit regression corpus harvester (results/webkit/corpus)
  verify_offline.py                  # CI: hardware-free evidence verification
  analyze_result.py                  # Result file parser and kernel pointer scanner
  deep_result_scanner.py             # Cross-result pattern finder
  bounds_fuzz.py                     # Sony handler buffer size fuzzer
  restart_pressure.py                # Resource accumulation measurement across kills
  console_control/                   # Keyboard injection and watchdog for unattended PS5 control
  browser_battery/                   # WebKit canary test battery
  browser_runner/                    # On-device crash case runner
  ghidra/                            # Ghidra analysis scripts for 13.60 kernel
  v1360-dumper/                      # 13.60 kernel dump tools (C payload + receiver)
  chiaki_mcp/                        # Chiaki Remote Play bridge and MCP server
  offline/                           # Offline kernel-analysis helpers (decompile, disassemble, kptr hunt)
  pup14/                             # PUP package tooling: container inspection, payload build, USB staging

docs/                                # 140 Markdown documents plus 8 data/code files
  ATTACK_SURFACE.md                  # Complete syscall status map (676 entries)
  FINDINGS.md                        # Detailed technical findings
  PROBE_INDEX.md                     # Every probe with status and key result
  STRATEGY.md                        # Exploit strategy and dead ends
  UNTESTED_THEORIES.md               # Ranked exploit theories
  RESEARCH_PAPER.md                  # Full technical research paper
  RESEARCH_EVIDENCE.md               # Evidence ledger guide
  THREADING_ALIVE_14_10.md            # thr_create(430) full decode
  SYSENT_PRESENCE_14_10.md            # Measured sysent boundaries (676 entries)
  WEBKIT_FINDINGS.md                 # WebKit engine findings and capability map
  WEBKIT_CORPUS.md                   # JSC crash corpus documentation
  AJM_IOCTL_REVERSAL_13_60.md         # Sony NID-hash ioctl command discovery
  NETCONTROL_14_10.md                # netcontrol UAF analysis (dead on 14.10)
  UMTX_454_EVIDENCE.md               # UMTX syscall correction (557 was wrong)
  CVE-*.md                           # 12+ CVE assessments
  ALL_RESULTS.md                     # Every result concatenated (for large-context AI)
  ALL_PROBES.md                      # Every probe concatenated (for large-context AI)
  USERLAND_ENTRY.md                  # Full setup guide and game details
```

---

## Userland entry

The Lua loader entry uses **Hamidashi Creative** (a Japanese visual novel on the Artemis/Lua engine). A modified save file embeds the Lua loader, which starts a TCP listener on port 9026.

```mermaid
graph TD
    A["PS5: Play game, create save"] -->|USB| B["Find PSN Account ID<br/>(hex, from save folder)"]
    B -->|USB| C["Jailbroken PS4: Apollo activates<br/>profile with MATCHING Account ID"]
    C --> D["Decrypt save under<br/>matched profile"]
    D -->|USB| E["PC: Embed Lua loader"]
    E -->|USB| F["Jailbroken PS4: Re-encrypt save"]
    F -->|USB| G["PS5: Import save, launch game"]
    G --> H["Black screen + notification:<br/>'remote lua loader'<br/>Listening on TCP 9026"]
    H -->|"LAN: send_probe.py"| I["PC sends Lua probes<br/>over TCP"]

    style B fill:#8b0000,stroke:#cd5c5c,color:#fff
    style C fill:#8b0000,stroke:#cd5c5c,color:#fff
    style H fill:#2d5016,stroke:#4a8c2a,color:#fff
    style I fill:#2d5016,stroke:#4a8c2a,color:#fff
```

Red = critical step (the Account ID must match or the PS5 rejects the save).

- **Game:** Hamidashi Creative - free demo on Japanese PSN
- **Loader:** based on [n0llptr/remote_lua_loader](https://github.com/n0llptr/remote_lua_loader) (moved from `shahrilnet/remote_lua_loader`; the old URL redirects)
- **Kernel offsets:** from [@hammer-83](https://github.com/hammer-83)'s [ps5-jar-loader](https://github.com/hammer-83/ps5-jar-loader) (fw 1.00-10.01 only; 14.10 offsets TBD)
- **Entry method:** save file exploit via PS4 backwards compatibility

See [docs/USERLAND_ENTRY.md](docs/USERLAND_ENTRY.md) for the full setup guide.

---

## Using this repository with AI

All research data is in this repo so anyone can feed it to their AI model of choice.

For maximum-context models (1M+ tokens):
- Feed `STATUS.md` first for the current snapshot, then `docs/ALL_RESULTS.md` + `docs/ALL_PROBES.md` + `CLAUDE.md` for the entire research corpus
- Ask the model to find novel KASLR defeat paths that haven't been tried
- Ask it to cross-reference the 13.60 kernel captures against 14.10 behavior (no verified 14.10 kernel image is present in this repository)

For smaller context models:
1. Start with `README.md`, `STATUS.md` and `CLAUDE.md` for the full picture
2. Feed `docs/STRATEGY.md` for what's been tried and what's next
3. Feed `docs/FINDINGS.md` for all technical findings
4. Point it at specific probe results in `results/` for raw data analysis

Where help is needed most:
- **Canvas reclaim and GC diagnostics on 14.10** - the Canvas2D same-type alias is proven as a userland primitive, but cross-type reclaim and idle GC are unresolved. V8472 (`gc-fr`, FinalizationRegistry + WeakRef) is built and not yet run: help running it, reading the FR counters, and testing the L704 string reclaim class against the freed 768-byte canvas chunk (see `STATUS.md`).
- **Pointer-carry analysis** - numeric canvas channels are ruled out for pointer-shaped doubles (14.22); string channels (`font`, styles) are the pointer-bearing ones. Help characterise what a string channel can carry on 14.10.
- **WebProcess sandbox mapping** - once syscall execution is in place, the next task is to enumerate what the WebProcess can access that the game process cannot (different /dev nodes, sysctl paths, network capabilities).
- **Kernel pointer leak from WebProcess** - the Lua loader exhausted all game-process kernel pointer surfaces. The browser process may have different visibility. Novel info-leak ideas for FreeBSD from a sandboxed WebProcess context.
- **FreeBSD r230171 source analysis** - find exploitable kernel code paths reachable from WebProcess syscalls. Focus on syscalls that might leak kernel pointers or provide write primitives.
- **Testing on 14.00-14.10 consoles** - the exploit chain needs firmware-specific offset confirmation from multiple consoles. Change DNS, open the User Guide browser, run a 30-second probe.

---

## Related research

### 13.60 kernel research

The companion PS5 13.60 Research repository maintains the firmware 13.60 Relapse and Byepervisor-Reborn research. Relapse's 13.60 support does not imply support on 14.10 (AF_ROUTE KASLR is confirmed dead here).

### WebKit research (pastawithpesto)

[pastawithpesto/PS5-14.10-Jailbreak-Research](https://github.com/pastawithpesto/PS5-14.10-Jailbreak-Research) covers the browser side of 14.10 exploitation with a different WebKit bug (CVE-2026-43720, Canvas `getContext()` reentrant UAF) - the same trigger family as this repo's Canvas2D same-type alias (V8462-V8468):
- Their README reports the UAF trigger, same-type reclaim, alias read/write, crash oracle and ASLR defeat as confirmed on device; arbitrary read/write is designed, code execution is next, and the kernel stage is blocked behind it.
- This repo: the FontFace chain (userland R/W and native dispatch), the Canvas2D same-type alias, the Lua loader and the kernel attack surface.
- MetadataTable overflow: a documented dead end there (OOM at 3.7 GB AST); this repo measured the source bug without controlled corruption.
- CSSFontFace UAF (CVE-2026-43715): their device test measures a DoS on the font-loading trigger; this repo's chain uses other triggers on the same CSSFontFace line.
- Their KERNEL_AUDIT.md candidates are cross-checked against this repo's CVE assessments (CVE-2026-7270 assessed here; CVE-2026-45251 not yet assessed; CVE-2024-43102 dead here).

---

## Key constraints

- **W^X enforced** - `mmap` with `prot=0x7` yields a writable, non-executable mapping; `mprotect` accepts every protection with the execute bit (`0x4`) clear and refuses it when set (probe 423a)
- **Execute-only memory (XOM)** - system lib `.text` is XO (reading crashes past `pcall`); eboot is RX
- **Limited threading** - `fork`/`rfork` blocked; `thr_create(430)` works when the ucontext carries the handler's gates plus CS=0x43/SS=0x3B; `thr_new(455)` works with the simpler `start_func(arg)` interface
- **Per-connection ASLR** - fresh process per TCP connection, all addresses must be re-derived
- **SMAP enforced** - timing oracles do not discriminate kernel addresses: the CClosure timing side channel is blocked and mprotect-batch timing is scheduling noise (56j, 56h-56i2)
- **No kernel pointers found** - extensive scanning across every accessible interface
- **/dev/dmem0** - GPU aperture only, cannot access CPU/kernel physical memory
- **Port binding restricted** - bind() returns -1 for ports >= 40000; tested working range 1024-32767

---

## Community and support

Join the Discord server for live updates, the complete research Dossier (English / العربية / Deutsch), and discussion:

**https://discord.gg/NhUwNErxpj**

العربية:

انضم إلى سيرفر ديسكورد للمتابعة الحية، والملف الشامل الكامل (إنجليزي / عربي / ألماني)، والنقاش:

**https://discord.gg/NhUwNErxpj**

This research is self-funded. If you find it useful, contributions of code, testing or analysis are welcome - see [CONTRIBUTING.md](CONTRIBUTING.md).

---

## Documentation index

| Document | Contents |
|----------|----------|
| [STATUS.md](STATUS.md) | Latest findings snapshot: what is proven, what is unproven, and next actions |
| [CLAUDE.md](CLAUDE.md) | AI guide: probe template, helpers, dead ends, current priorities |
| [CHANGELOG.md](CHANGELOG.md) | Phase-by-phase progress timeline |
| [CONTRIBUTING.md](CONTRIBUTING.md) | How to contribute to this project |
| [docs/ATTACK_SURFACE.md](docs/ATTACK_SURFACE.md) | Complete syscall status map (676 entries) |
| [docs/FINDINGS.md](docs/FINDINGS.md) | Detailed technical findings |
| [docs/PROBE_INDEX.md](docs/PROBE_INDEX.md) | Every probe with status and key result |
| [docs/STRATEGY.md](docs/STRATEGY.md) | Exploit strategy, tiers, and dead ends |
| [docs/EXPLOITATION_STATUS.md](docs/EXPLOITATION_STATUS.md) | Kernel/AIO line: chain status, blockers and next actions |
| [docs/UNTESTED_THEORIES.md](docs/UNTESTED_THEORIES.md) | Ranked exploit theories |
| [docs/RESEARCH_PAPER.md](docs/RESEARCH_PAPER.md) | Full technical research paper |
| [docs/RESEARCH_EVIDENCE.md](docs/RESEARCH_EVIDENCE.md) | Evidence ledger guide |
| [docs/THREADING_ALIVE_14_10.md](docs/THREADING_ALIVE_14_10.md) | thr_create(430) full decode and mcontext layout |
| [docs/WEBKIT_FINDINGS.md](docs/WEBKIT_FINDINGS.md) | WebKit engine findings and capability map |
| [docs/WEBKIT_CORPUS.md](docs/WEBKIT_CORPUS.md) | JSC crash corpus documentation |
| [docs/FINDINGS_2026-12-13_canvas_alias_gc.md](docs/FINDINGS_2026-12-13_canvas_alias_gc.md) | Canvas2D alias, channel map, reclaim constraints and GC status (graded) |
| [docs/USERLAND_ENTRY.md](docs/USERLAND_ENTRY.md) | Userland exploit setup guide |
| [docs/SYSCALL_CONTRACTS_13_60.md](docs/SYSCALL_CONTRACTS_13_60.md) | 145/145 Sony handler argument contracts (13.60 decompile) |
| [docs/SYSENT_PRESENCE_14_10.md](docs/SYSENT_PRESENCE_14_10.md) | Measured sysent: which calls are present, absent, or lethal |
| [docs/DEVICE_IOCTL_14_10.md](docs/DEVICE_IOCTL_14_10.md) | Device ioctl space end-to-end measurement |
| [docs/SYSTEM_SOCKETS_14_10.md](docs/SYSTEM_SOCKETS_14_10.md) | /system_tmp compositor sockets measurement |
| [docs/NETCONTROL_14_10.md](docs/NETCONTROL_14_10.md) | netcontrol(99) netevent queue analysis: a leak, not a free (dead on 14.10) |
| [docs/PACKED_WINNERVIEW_CHAIN_14_10.md](docs/PACKED_WINNERVIEW_CHAIN_14_10.md) | Packed-Winnerview chain: MetadataTable overflow, spray calibration, mk=0 blocker |
| [docs/OBJECT_FAMILIES_14_10.md](docs/OBJECT_FAMILIES_14_10.md) | Sony object families: evf, osem, namedobj, jitshm - all closed |
| [docs/AIO_BATCH_14_10.md](docs/AIO_BATCH_14_10.md) | AIO batch submit/reap measurement |
| [docs/ALL_RESULTS.md](docs/ALL_RESULTS.md) | Every result in one file (for AI ingestion) |
| [docs/ALL_PROBES.md](docs/ALL_PROBES.md) | Every probe in one file (for AI ingestion) |

---

## Why this is open source

By publishing every probe, every finding, and every commit publicly, this project is ineligible for Sony's PlayStation Bug Bounty Program. This is a deliberate choice.

This research is for the community. When a kernel primitive is found, it will not be sold, it will not be held back, and it will not be gatekept. It will be published here, free of charge, for anyone to use.

**Contributors welcome.** Whether you have the hardware or just want to analyze FreeBSD kernel code, there is work to do. See [CONTRIBUTING.md](CONTRIBUTING.md).

---

## Credits

- **Userland loader:** [remote_lua_loader](https://github.com/n0llptr/remote_lua_loader) by [@n0llptr](https://github.com/n0llptr) and [@shahrilnet](https://github.com/shahrilnet)
- **Kernel offsets (fw 1.00-10.01):** [@hammer-83](https://github.com/hammer-83) via [ps5-jar-loader](https://github.com/hammer-83/ps5-jar-loader)
- **PS4 jailbreak:** [GoldHEN](https://github.com/GoldHEN/GoldHEN) by [@SiSTRo](https://github.com/SiSTRo) and the GoldHEN team
- **Save file management:** [Apollo Save Tool](https://github.com/bucanero/apollo-ps4) by [@bucanero](https://github.com/bucanero)
- **Relapse exploit research (fw 7.00-13.60):** AF_ROUTE KASLR defeat technique and AIO race condition methodology, via [Relapse-Exploit](https://github.com/ntfargo/Relapse-Exploit) by [@ntfargo](https://github.com/ntfargo)
- **Artemis engine Lua research:** the PS5 homebrew scene

Thanks to the community researchers who contributed probes, analysis, and corrections, and to the independent WebKit research this project cross-checks against ([pastawithpesto/PS5-14.10-Jailbreak-Research](https://github.com/pastawithpesto/PS5-14.10-Jailbreak-Research)). See [CONTRIBUTORS.md](CONTRIBUTORS.md).

---

## License

No license is granted. This research is published solely for educational and authorized security research purposes.
