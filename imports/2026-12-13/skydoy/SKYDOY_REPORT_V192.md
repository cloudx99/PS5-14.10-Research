# Skydoy Test Series - PS5 14.22

Consolidated measurements from the `Test_V1xx_skydoy` pages served by the Testkit HTTPS server.
Firmware: **PlayStation 5 / 14.22** (from the console user-agent). Last update: 2026-12-12, evening.

**Convention since V162:** every new test is a cumulative suite that re-runs all previous steps
that passed and are still needed, plus the new step. Never edit an old test - always a new number.
The full index of all pages is **V161** (`/Test/Test_V161_skydoy/`), because the Web UI only lists
pending / running / recent tests.

## Working primitives

### Canvas2D same-type reclaim (CVE-2026-43720)
Two independent triggers produce a stale `CanvasRenderingContext2D` wrapper over a freed 768-byte slot, reclaimed by a same-type spray:

| Trigger | Shape | Spray | Result |
|---|---|---|---|
| A | `desynchronized` getter, outer `getContext('2d')` | 80 contexts | 3/3 rounds bidirectional (V128) |
| B | `alpha` getter, outer `getContext('bitmaprenderer')` | 20 contexts | 3/3 rounds bidirectional (V128) |

The alias index must be discovered dynamically. Observed values range from 3 to 15 and drift per round with heap state (+3 in V125, +4 in V128). Discovery via `lineWidth` markers is reliable in both directions.

### Channel map (V122, corrected from V121)
17 channels alias bidirectionally: `lineWidth`, `miterLimit`, `lineDashOffset`, `shadowBlur`, `shadowOffsetX`, `shadowOffsetY`, `globalAlpha`, the six transform doubles (`a`-`f`), `fillStyle`, `strokeStyle`, `font`, `textAlign`, `textBaseline`, `globalCompositeOperation`, `lineCap`, `lineJoin`, and `save()/restore()`. `lineDash` (`setLineDash`/`getLineDash`) does **not** alias.

### Float64 channel and denormals (V130)
The `lineWidth` channel preserves normal doubles (`1.5`, `777.25`) but rejects subnormal/pointer-shaped doubles: assignments of `5e-324`, `1e-310`, and `0x00000010008d8920` left the previous value unchanged. Whether this is MXCSR DAZ or the float storage plus the `lineWidth > 0` validation, the result is the same: **the canvas numeric channel cannot carry a raw 48-bit heap pointer.** Do not retry pointer reads through `lineWidth`/`globalAlpha`/transform getters.

### Idle GC works (V143, V147, V162, V164)
JSC runs a GC after roughly 13-16 s of idle with enough garbage (V143: WeakRef probe collected at ~13 s; V162/V164: collected within ~4 s once the page had allocated heavily). Every earlier free attempt waited < 1 s, which is why they all failed. Priming with tens of thousands of short-lived objects schedules the GC reliably.

### State stack is intact (V157, V162-V164)
11 saves with distinct `lineWidth` markers, then 11 restores read back `110..100` with 0 mismatches. The `Vector<State, 1>` growth (`1→2→3→4→6→8→11`, 4608 class) does not lose or dangle states.

### Repeatability and memory
- V125: 3/3 rounds with light GC pressure between rounds (indices 7, 10, 13).
- V123: OOM after two rounds with heavy GC pressure while keeping 80 UAF contexts per round. Release references and use light pressure; reopen the browser between heavy runs.
- Repeated UAF runs degrade the WebProcess: later loads fail with a memory error. **Close/reopen the browser** (fresh WebProcess); do not reboot the console for this.
- V165 adds end-of-run reference cleanup to reduce the post-run memory pressure.

## Free/reclaim path - parked

- Reading the victim while its chunk is free (nothing sprayed) crashes the tab (V139). Reading right after a canvas reclaim is safe.
- ArrayBuffers never take the freed canvas chunk, at any size (V136-V139), consistent with AB backing stores living in the Gigacage, not the object heap.
- GC with the stale victim alive is flaky: V147 collected the owner context/canvas (finalizers `ctx=1 canvas=1`) while the victim survived, but V148/V149 died during the same wait. The free path is parked; a leak primitive is still missing.
- AB(768) content scans after freeing the owner (V126, V129) were all zero - inconclusive by construction, since a new ArrayBuffer is zero-filled.

## Capability baseline (V120)
| Present | Absent |
|---|---|
| BigInt, Worker, FontFace, structuredClone, WeakRef, FinalizationRegistry, Canvas2D | WebAssembly, SharedArrayBuffer, OffscreenCanvas, WebGL2, IndexedDB, CSSFontFaceSet |

Hardware concurrency: 4.

## Negative results (do not retry as-is)

- **FontFace reclaim leak does not reproduce on 14.22** (worked on 14.10). V110-V119 with every reclaim shape (AB sweep, late scans, p563/p599 ports), and V153 with a JS-string spray (48-78 strings, ALL-CLEAN). The `then` getter path never leaves an engine write we can read. Closed.
- **XML parser span-lifetime bug is not reachable this way.** Frame-detach variants all end before the vulnerable copy: navigation is asynchronous (V158), `window.stop()` aborts the parse so the next element is never created (V159, V160), `document.open()` wipes the document and aborts the script (V159). The cumulative XML step also fails (V162). Needs a different trigger that frees the buffer without aborting the parser.
- **String reclaim of the 768 chunk:** 5 strings of length 704 did not take it (V141, canvas control still aliased); 300 strings crashed, likely allocation pressure rather than reclaim (V140).

## Live bugs, parked
- **ReadableStream.tee() OOB (14.22):** tampering with `Array.prototype[Symbol.iterator]` so the internal conversion yields one item kills the page - the release build's `ASSERT(size == 2)` is stripped and `results[1]` reads uninitialized inline-vector memory (V150). Two fake objects are accepted without validation (V151), but the branches are dead (`getReader()` -> TypeError) and indexed properties 0-63 do not impersonate internal slots (V152, V156, V164). Exploitation needs control of the uninitialized stack slot.

## Cumulative suite results
- V162: capabilities, XML, canvas, channels, DAZ, state, GC - **6 passed, 1 failed** (XML span).
- V163: same suite re-ordered - partial run (stopped before FontFace/GC); FontFace moved last and guarded afterwards.
- V164: + tee fake-slots - **7 passed, 1 failed** (FontFace is a known negative).
- V165: V164 + end-of-run cleanup - ready to run.
- 121 old reports stuck on `running` were marked `completed` so the Web UI lists them as done.

## Jailbreak status and plan (14.22)

### Gate map
| Gate | State | Evidence |
|---|---|---|
| 0. Userland entry | **Have** - browser JS execution (the only vector) | Testkit pages run |
| 1. Kernel bug | **Open** | No reachable kernel defect reproduced from the browser yet |
| 2. Exploitation primitive | **Partial** - WebKit UAF with same-type alias (Ring 3 only) | V109-V178 |
| 3. Address knowledge | **Missing** - no pointer leak into JS | DAZ blocks float channels; no engine write into a readable buffer |
| 4. Kernel R/W | **NOT PROVEN** | Truth gate; nothing demonstrated |
| 5. Privilege/policy effect | Open | - |
| 6. Full jailbreak | Open | - |

### What we have
- A stable Canvas2D UAF (CVE-2026-43720) with same-type reclaim and a bidirectional alias: 17 channels, stable across 100+ save/restore and resize.
- The alias shares the real state stack and style objects with the stale wrapper - it is the same C++ object, not a copy.
- Operational knowledge: alias index is dynamic (3-15), immediate spray avoids OOM, idle GC runs after ~4-16 s, one UAF run per fresh WebProcess is the safe cadence.
- Confirmed live but unconverted bugs: ReadableStream.tee() OOB (V150), XML parser span lifetime (unreachable through frame detach so far).

### What is missing
1. **An info leak** - the single blocker. We need engine memory (a pointer, ideally a self-address) to become a JS-readable value:
   - numeric canvas channels cannot carry pointers (DAZ / positive-finite validation),
   - ArrayBuffers never land in the freed 768 chunk (Gigacage),
   - the FontFace disclosure that worked on 14.10 does not reproduce,
   - the XML span bug aborts the parse before the vulnerable copy.
2. **A controlled reclaim** - a reclaim object whose layout has a valid pointer where the context's state pointer sits, or a way to write one.
3. **A kernel entry** - a reachable kernel bug from the browser process (or another sandboxed process) with a memory-safety signal.
4. **Kernel R/W, KASLR defeat, privilege change** - nothing started.

### Plan
- **P0 - leak (next):** test the last untested source-verified WebKit candidate, `CSSSegmentedFontFace::fontRanges()` HashMap reentrancy (V110-V119 only tested the 192 B reclaim, not the rehash). If it crashes, map it with a controlled heap layout. In parallel, re-examine the tee OOB: any way to place a known JSValue in the uninitialized inline-vector slot.
- **P1 - convert leak to R/W:** with a heap pointer, use the canvas alias to place a fake state and reach arbitrary read/write (the 14.10 strategy document's self-address approach).
- **P2 - kernel surface:** inventory which syscalls the WebProcess/GPU/Network processes can actually reach (browser sandbox), then match against the audited FreeBSD vectors (`sound(4)` mmap TOCTOU, `sysv_sem` wrap - SysV IPC appears absent, `execve` overflow, IPv6 msfilter).
- **P3 - kernel R/W:** only after a kernel primitive exists. WebProcess `.text` RVA (`text_size >= 42.87 MB`) remains the Ring 3 ROP blocker.
- **Rule:** no step is marked done without a demonstrated signal; kernel R/W stays NOT PROVEN until a supervisor read/write exists.


- The `Kerlapse.v1-main` project still has `leakKernelBase()` / `leakUserRip()` placeholders and 14.10-era offset values; they are not verified for 14.22.
- Full jailbreak still needs the kernel-side gates (kernel bug, primitive, address knowledge, kernel R/W, privilege) documented in `V14.00-v14.23-Research/JAILBREAK_CHAIN_14_10.md`. Truth gate: **kernel R/W NOT PROVEN**.

## External model advice, reviewed (`Info/`)
Three outputs from a local gemma-4-E4B model were reviewed against our measurements:
- **Usable:** reduce allocation volume instead of mass-spraying (their "carve one big chunk" idea does not map to bmalloc, which keeps large and small allocations in separate classes, but the underlying OOM advice matches what worked); the distinction between the JS wrapper (JSC heap) and the C++ context (bmalloc) matters.
- **Contradicts measurements or environment:** SharedArrayBuffer, OffscreenCanvas and WebGL2 are absent on 14.22 (V120); the claimed `m_impl` offset `0x10` is speculation; "you already have ROP and a kernel exploit" is false for 14.22.
- **Untested lead:** media/audio (AudioWorklet/MediaStream) lifecycle UAFs - no evidence yet.

## Test index

| Test | Purpose | Outcome |
|---|---|---|
| V109 | Corrected UAF trigger + reclaim | Alias bidirectional (2 runs) |
| V110-V119 | FontFace reclaim attempts | No engine write |
| V120 | 14.22 capability baseline | Recorded |
| V121 | First channel map | 10 alias / 7 no-alias (invalid string values) |
| V122 | Corrected channel map | 17 alias, lineDash no-alias |
| V123 | Reliability, heavy GC | OOM after 2 rounds |
| V124 | Roundup page | 16 tests listed |
| V125 | Reliability, light GC | 3/3, indices 7,10,13 |
| V126 | AB reclaim readback (A) | Zero-filled; inconclusive |
| V127 | B trigger port | 3/3, indices 12,5,6 |
| V128 | A/B comparison | A=3/3, B=3/3 |
| V129 | AB reclaim readback (B) | Inconclusive; rerun OOM'd |
| V130 | DAZ / denormal channel test | Normals preserved, pointer-shaped rejected |
| V131 | AB(768) reclaim - victim readback | Run 1 inconclusive; run 2 OOM during GC |
| V132 | Freed-chunk + allocator identification | OOM during GC |
| V133 | Lighter retry of V132 | 0 finalizers, no reclaim; run 2 OOM |
| V134 | Who keeps the alias context alive (FR phases) | 0 finalizers in both phases; phase 2 had a ref bug |
| V135 | GC probe (WeakRef) + clean reference drop | Churn never triggers GC; run 2 OOM |
| V136 | Synchronous cross-type reclaim (AB over freed context) | AB(768) spray then victim read crashes the tab |
| V137 | AB size control with canvas baseline | Canvas read safe; died inside AB(512) round |
| V138 | Pinpoint the AB read crash (4096/512/768) | AB(4096) also crashes -> not a 768-class effect |
| V139 | One AB(768) at a time with a read between each | Baseline read of the free chunk crashes -> ABs never take it |
| V140 | String reclaim (bmalloc, not Gigacage) | L64 control reclaims; L704 (300 strings) crashes |
| V141 | String reclaim with GC probe | 5 strings: no reclaim, probe alive |
| V143 | Can we trigger a GC at all (idle + external ladder) | Idle GC works: WeakRef probe collected after ~13 s idle |
| V144 | Free with a real idle GC | OOM; phase A: probe alive after 15 s, 0 finalizers |
| V145 | Idle GC with priming + visible countdown | Died during first wait |
| V146 | Idle GC control + free check (no victim reads) | Both probes alive at 10 s; no GC in that window |
| V147 | Idle GC with heavier priming (30k objects, 16 s) | Control probe collected; owner ctx/canvas collected with victim alive |
| V148 | Free + reuse proof via idle GC | Died during the 16 s GC wait |
| V149 | Free + reuse, canvas kept (V147 shape) | Died during the 14 s wait (2 runs) -> free path parked |
| V150 | ReadableStream.tee iteration probe | Tampered 1-item iterator kills the page -> bug live on 14.22 |
| V151 | tee with fake branch objects | No validation: plain objects accepted, 2 branches returned |
| V152 | Fake internal slots via indexed properties (0-11) | Branches created but dead: getReader -> TypeError |
| V153 | FontFace reclaim with string spray | ALL-CLEAN (strings unchanged) |
| V154 | XML parser span lifetime probe (SVG iframe) | Fixed broken script tag; not rerun since |
| V155 | XML span probe, stop-first order | Fixed broken script tag; not rerun since |
| V156 | tee with 64 indexed slots | Same TypeError - class check rejects fakes regardless of slot count |
| V157 | Canvas state-stack growth verification | All 11 states intact after reallocation (no bug) |
| V158 | XML span probe, navigate-away free | Clean: navigation is async, buffer not freed in the microtask |
| V159 | XML span probe, sized spray + all abort paths | document.open() wiped the doc and aborted the script; no spray |
| V160 | XML span probe, stop + remove + sized spray (no open) | Parse aborted by stop(): targets missing |
| V161 | Full index of all skydoy tests | Ran (51 entries) |
| V162 | Cumulative suite (caps, XML, canvas, channels, DAZ, state, GC) | 6 passed, 1 failed (XML span) |
| V163 | Cumulative suite v2 (FontFace added) | Partial run; FontFace moved last and guarded |
| V164 | Cumulative suite + tee fake-slots | 7 passed, 1 failed (FontFace negative) |
| V165 | V164 + end-of-run reference cleanup | 7 passed, 1 failed (FontFace negative); memory error later (WebProcess leak) |
| V166 | V165 + full 17-channel map + Worker transfer step | Ran the pre-edit copy: 7 passed, 1 failed (FontFace negative) |
| V167 | V166 + full 17-channel map + Worker transfer step | 8 passed, 1 failed (FontFace negative); 17/17 channels, worker ok |
| V168 | V167 + trigger-B alias round | Ran pre-edit copy: 8 passed, 1 failed (B step not in served page - reload needed) |
| V169 | V168 + 20-save state-stack stress | 10 passed, 1 failed (FontFace); B alias idx8, 20 saves 0 mismatches |
| V170 | V169 + structuredClone transfer + stream API probes | 12 passed, 1 failed (FontFace); Transform/TextDecoder/Writable streams present, BYOB throws |
| V171 | V170 + canvas resize alias probe | 13 passed, 1 failed (FontFace); resize keeps the same context object |
| V172 | V171 + crypto.subtle digest + fetch probe | 15 passed, 1 failed (FontFace) |
| V173 | V172 + image decode probe | 15 passed, 2 failed (FontFace; image assertion too strict - alpha 127) |
| V174 | V173 + fixed image assertion + Intl probe | 17 passed, 1 failed (FontFace only) |
| V175 | V174 + willReadFrequently/colorSpace trigger shapes | 17 passed, 3 failed - only alpha/desynchronized are read synchronously |
| V176 | V175 + settings-key map + shared-stack/over-restore probe | 20 passed, 3 failed; over-restore safe (no underflow) |
| V177 | V176 + 100-save stack stress + style-object sharing | 22 passed, 3 failed; settings map: 2d reads only desynchronized, bitmaprenderer only alpha; styles shared |
| V178 | V177 + draw-through-alias pixel proof | 23 passed, 3 failed; px=255,0,0,255 confirms shared rendering state |
| V179 | V178 + fontRanges reentrancy stress (64 faces x 64 sizes) | 24 passed, 3 failed; stress survived (no rehash forced) |
| V180 | V179 + reentrant measurement from the FontFace then getter | 25 passed, 3 failed; getter never fired (fired=0) |
| V181 | V180 + load-driven reentrancy (document.fonts.load in the loop) | 26 passed, 3 failed; getter still never fired |
| V182 | V181 + armed via face.loaded | 27 passed, 3 failed; getter still never fired |
| V183 | V182 + newer string channels + FontFaceSet mutation-during-iteration | 29 passed, 3 failed; `direction` aliases, other new channels do not |
| V184 | V183 + canvas extras + platform APIs + 4 MB worker transfer | 32 passed, 3 failed; extras 5/6 (reset absent), APIs 5/5, big transfer ok |
| V185 | V184 + ImageBitmap + context attrs/canvas identity + RNG | 35 passed, 3 failed (x2 runs); sameCanvas=true, ImageBitmap ok |
| V186 | V185 + PNG encode + Path2D ops + rAF timing | Ready |
| V187 | V186 + storage roundtrip + environment report | 39 passed, 4 failed; path test was transform-dependent (test bug) |
| V188 | V187 + transform-independent path/stroke hit-test | 39 passed, 5 failed; path2 ok, idle GC missed this run |
| V189 | V188 + GC retry with heavier priming (30 s cap) | 41 passed, 4 failed; both GC steps collected |
| V190 | V189 + WebAudio + media devices + image error path | 43 passed, 5 failed; AudioContext absent, mediaDevices false |
| V191 | V190 + media elements + network APIs + screen orientation | 46 passed, 5 failed; only mp4/webm `maybe`; WebSocket/EventSource/MessageChannel present |
| V192 | V191 + messaging roundtrips + capture APIs + navigator extras | Ready |
