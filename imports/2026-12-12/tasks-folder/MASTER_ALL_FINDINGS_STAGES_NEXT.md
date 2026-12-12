# PS5 14.10 — MASTER FINDINGS, STAGES, AND NEXT STEPS

**Compiled:** 2026-12-04
**Scope:** Consolidated findings, evidence status, dead ends, staged roadmap, and next actions for the PS5 14.10 WebKit FontFace UAF research.
**Method:** 7-agent full-corpus exploration round plus direct synthesis.
**Console tests in this round:** None.
**Status:** Research document only. No jailbreak claim.

---

## 0. Truth gate

**There is no proven 100% jailbreak for PS5 14.10.**

Currently proven or partially proven:
- Guide/browser unsigned JS execution.
- Lua loader userland code execution in a separate process.
- FontFace UAF renderer arbitrary userland read/write as implemented.
- Partial native dispatch / SROP artifacts on older layouts.
- Per-boot kernel image base estimation by fault oracle.

Not proven:
- Renderer sandbox escape.
- Kernel read/write.
- Hypervisor bypass.
- Persistent jailbreak.
- A reproducible full 14.10 chain.

Any claim of a 100% jailbreak is rejected unless it supplies all of these artifacts:
1. Kernel R/W: read and write chosen kernel virtual addresses with categorical side effects.
2. Sandbox escape: a measured capability transition outside the renderer/game sandbox.
3. Persistence/recovery-safe validation: the effect survives the relevant restart/boot boundary.
4. Full JB capability: homebrew/ELF loading, kernel patching, or equivalent user-visible control with forensic evidence.

Planning priors, not measurements:
- Full jailbreak: ~6% over 20 boots.
- Userland code execution: ~30% within 6 cycles.
These are prioritization priors only.

---

## 1. Public and scene status

| Item | Status | Evidence |
|---|---|---|
| Highest fully public jailbreak | **13.60** | Public status report, 2026-10-16 |
| 13.60 chain | Relapse: userland + kernel, published 2026-09-29 | `PS5-FW-14.10-Jailbreak-Status-Report.md` |
| 14.00 | Patched Relapse `aio_multi_wait` kernel UaF | Public status report |
| 14.10 | S3-resume HV status **conflicting in corpus** — status report (2026-10-16): patched per Sonic_Iso (~Oct 3–4, supersedes Jordy’s “survives” claim); repo `scene_research_oct2026.md` §6.1 + `UPSTREAM_STATE` R25 retract only the repo’s own unsourced Byepervisor “patched” line → treat as unresolved pending a 14.10 artifact | `PS5-FW-14.10-Jailbreak-Status-Report.md` L10/L75/L90/L153; `scene_research_oct2026.md:30,254`; `UPSTREAM_STATE` R25 |
| Public 14.10 userland exploit | **None** | Public status report |
| Public 14.10 kernel exploit | **None** | Public status report |
| Private/announced 14.x kernel exploits | Rumored/modeled (Sonic-Iso, SaudiDos, Jordy); nothing usable shipped. **Prolapse** is public for 14.00/14.10 (patched 14.20) but gated on a renderer sandbox escape we lack | `PS5-FW-14.10-Jailbreak-Status-Report.md`; `RESEARCH_OSINT_2026-11-19.md:29`; `Q199:111` |
| Scene model | Report to HackerOne; publish after Sony patches; 14.10 owners wait for future firmware retroactive unlock | Public status report |

**Implication:** This is original research. It cannot rely on a public 14.10 chain.

---

## 2. Entry points and initial execution

### 2.1 Guide/manual browser JS execution — PROVEN

- Guide DNS/HTTPS hijack works on retail 14.10.
- `ps5.np.playstation.net` is the app shell/WebView.
- `manuals.playstation.net` is the content guide.
- Self-signed certificate warning is accepted after on-screen confirmation.
- No certificate pinning observed.
- Arbitrary unsigned JS runs.
- `guides.playstation.com` is stale on 14.10.
- Observed UA: `Mozilla/5.0 (PlayStation; PlayStation 5/14.10) AppleWebKit/605.1.15 ... Version/17.0 Safari/605.1.15`.
- Query order observed: `envelope*.np.dl.playstation.net` → `manuals.playstation.net` → `ps5.np.playstation.net`.
- Sources: `docs/BROWSER_ENTRY_INFRA_2026-10-19.md`, `docs/WEBKIT_STAGE1_1410_LIVE_TEST_2026-10-19.md`.

### 2.2 Lua loader path — PROVEN, separate process

- Entry through Artemis embedded Lua via Hamidashi Creative save plus TCP 9026 worker.
- Gives userland code execution in the Lua loader process.
- The Lua loader is a **separate process** from the WebKit `WebProcess`.
- Whether that process has a different sandbox boundary from the renderer is **not proven**.
- `thr_create(430)` and `thr_new(455)` work in the loader; renderer behavior is unknown.
- Loader results are not renderer proof.
- The Lua kernel attack surface is considered exhausted: AIO dead, netcontrol behavior-only, syscall probes negative.

### 2.3 Relapse stage-1 scope leak — DEAD on 14.10

- Deterministic 54/54 failure at the first pure-JS step.
- `leakScopeObject()` uses pure JS `super.foo` through a `Proxy` get-trap.
- Throws `"Scope not leaked."`
- Offset-independent; engine behavior changed.
- Relapse is not revivable by offset-fixing; a new WebKit bug is required.
- `offsets/14.10.js` is a verbatim copy of `13.60.js`.
- Source: `WEBKIT_STAGE1_1410_LIVE_TEST_2026-10-19.md`.

### 2.4 Canvas/Prolapse relation

- **CVE-2026-43720** is a Canvas `getContext()` reentrancy UAF: a second WebKit write primitive, confirmed present/unpatched on 14.10, blocked at the info-leak/self-address gap.
- **Prolapse** is a separate 14.00/14.10 kernel chain (WebKit sandbox escape → `aio` UAF → kernel R/W), patched in 14.20. It is gated on a prior renderer sandbox escape we do not have.
- Prolapse’s AIO-based kernel stage is dead on 14.10, but the Canvas UAF itself is live and blocked, not dead.
- No independent kernel result from the Canvas path.

---

## 3. WebKit FontFace UAF primitive

### 3.1 Primitive status

| Primitive | Status | Notes |
|---|---|---|
| FontFaceSet UAF | PROVEN | Entry to renderer arbitrary R/W as implemented |
| `readQ` | PROVEN | 48-bit read via corrupted JSC object; reads 8 bytes but combines only low 6 bytes; not a full-QWORD getter |
| `forgeRead` | PROVEN | Arbitrary-ish read helper |
| `w6` | PROVEN | 6-byte write followed by 2 zero bytes |
| `rdr` | PROVEN | Read primitive used in GOT/dynamic work |
| Trigger rate | ~41% per boot | Each trigger is precious |
| Reboot cost | ~2 min | Manual user reboot |
| UAF per reboot | Operational rule | Multi-step chaining is not proven |

**BigInt:** The corpus conflicts. Some handoffs say “no BigInt” because BigInt hangs the PS5 browser; an on-device 2026-11-04 probe in `ALL_RESULTS.md` reports `BigInt: TRUE`, `BigUint64Array` available. Treat BigInt as **unresolved**: do not use it in exploit code unless re-verified; use number-only arithmetic. Separately, WebAssembly, SharedArrayBuffer, OffscreenCanvas, and ArrayBuffer.transfer are unavailable in the relevant WebKit surfaces.

### 3.2 Fixed and per-boot addresses

| Symbol | Address | Status |
|---|---|---|
| `es` | `0x10003069F0` | Cross-boot stable per `HANDOFF_Q197.md` |
| `jR` | `0x10001c8230` | JSC CodeBlock/fixed target; never write frames to `jR+0x4000` |
| `RFSP` | `0x1000306ad8` | R-segment frame stack anchor |
| `R40` | `0x1000306a40` | R-segment anchor |
| `R40X` | `0x1000308e60` | R-segment anchor |
| `E1` | `0x1000300118` | Fixed address |
| `E6` | `0x100018c480` | Fixed address |
| `GO` | `0x10004f8d68` | Main frame/register-file write area |
| `gBase` | `vt + 0x106000` | Per-boot derived libkernel base |
| `RegFile` | `0x1000300000` | Register-file base; UNTOUCHABLE |
| VM | near `0x100021c7f8` | Real VM observed; `VM+0x20` unverified/NULL |
| `p58` | `0x10001cb0d0` | Reclaim pointer observed on some boots |

**Correction:** `0x1000300000` is the register-file base, not the VM. `LOGBOOK.md` line 52’s “VM at 0x1000300000 (fixed)” conflicts with Q202 and is superseded.

### 3.3 GOT counts and semantics

The corpus uses several different counts. They are not interchangeable:

| Count | Meaning | Source |
|---|---|---|
| ~437 populated | G0–G436 numbered stubs | `HANDOFF_Q197.md` |
| 422 entries | `got_final.mjs` heuristic scan | `Q202` |
| 9 groups | Address-gap clusters | `Q202` |
| 262 “safe” | Did not crash in a sweep only | `Q202` |
| ~2033 callable | Named import classification | `GOT_CLASSIFICATION_REPORT.md` |
| 5 named libkernel imports | Of 2033 scanned; none setcontext | `Q199` |

**“Safe” means only “did not crash in the sweep.”** It does not mean identified, useful, or callable. `GOT[417]` was mislabeled safe; it is associated with sigreturn. Group labels are address-gap clusters, not symbol identification. GOT-index = syscall-number assumptions are dead.

### 3.4 Dispatch evidence

| Evidence | Status | Meaning |
|---|---|---|
| att=28 | PROVEN | Early dispatch/arg-control artifact |
| att=39 | PROVEN | Dispatch artifact |
| att=40 | PROVEN | Dispatch artifact |
| v44 | PROVEN | Dispatch artifact |
| Q12V | PROVEN | Dispatch artifact |
| att=133/134 | NOT proof | Normal `T1=OK / VT2 / G5 / G6 / BOOT`; no NULL-write dispatch proof |

Source for refutation: `tools/browser_runner/beacon_logs/beacons_3006c7a0-ba2c-463a-9b45-8833adb3ecc9.log` and `GOT_CLASSIFICATION_REPORT.md`.

---

## 4. Memory protection, XOM, JIT, execution surface

### 4.1 W^X / mprotect — DEAD for RWX

- Full 65,536-value protection sweep: exactly the values with bit `0x4` clear were accepted (32,768 values).
- Values with bit `0x4` set are refused.
- `mprotect(rw, PAGE, 0/1/3)` returns 0; protections can be removed/downgraded.
- `mprotect(rw, PAGE, 5/7)` returns `-1`; entry stays `prot=0x33`.
- GPU window `mprotect(gpu, RX=5 / RWX=7 / X=4)` all return `-1`.
- Replacing an eboot X page with `MAP_FIXED`, then `mprotect(target, PAGE, 4/5/6)` all return `-1`.
- JSC heap is RW/NX.
- **Conclusion:** shellcode on a writable page is dead. Hypervisor enforces W^X. `mprotect`→RWX/JIT shellcode is not viable on 14.10.

### 4.2 XOM

- Text is execute-only across the relevant surfaces.
- libkernel text is execute-only (`EXEC_ONLY_LIBKERNEL_14_10.md`).
- WebProcess text is XOM (`WEBPROCESS_XO_TEXT_14_10.md`).
- Backward scan from rodata into `.dynstr` across `.text` is invalid and withdrawn.

### 4.3 JIT / VM

- Real VM observed near `0x100021c7f8`.
- `VM+0x20` JIT pool claim is unverified/NULL.
- `0x1000300000` is RegFile, not VM.
- No proven JIT pool executable write path.

### 4.4 ROP/SROP pivots

- Q129: crash at `0xDEAD0000` proved frame control.
- Q137: JSC frame header 7 slots `0x00–0x37` overwritten; everything `>=+0x38` survives.
- Q151: double-SROP chaining worked on old layout: frame B at `jscRdi`/`jR`, full register control (rdi/rsi/rdx/rcx/rax/rip/rsp).
- FreeBSD RSYSCALL stub is 13 bytes: `mov r10,rcx`; `mov eax,NR`; `syscall`; `jb cerror`; `ret`.
- Syscall instruction at `T389+0x08`; `jb cerror` at `+0x0A`; `ret` at `+0x0C`.
- `pop rdi; ret` at `T389+0xB` is **suspected/unverified**; it may be the `jb cerror` displacement byte. Some corpus notes state it flatly, while `ANGLE_F_G_TRIAGE.md` and `ANGLE_CE_NETWORK_SIDECHANNEL.md` flag it as suspect. Verify with a one-frame gadget test before use.
- `cerror` survives.

---

## 5. Ucontext, mcontext, threads, register installation

### 5.1 Authority rule

For 156c mcontext placement/gates: **`Q198E_CONSENSUS.md` wins** (kernel disassembly plus measured 156c positive control).
For merged-boot sequencing/safety/oracle shape: **`Q200N_CONSENSUS.md` wins** where it does not contradict 156c layout.

### 5.2 Q198E ratified 156c frame

- `mcontext = GO + 0x40`.
- Never touch `GO+0x00`, `GO+0x08`, or `GO+0x010..0x03F`.
- Key offsets are relative to `GO` (ucontext base). Q198E states “Offsets are from GO”; mcontext-relative offsets are these values minus `0x40` (see §5.3).

| Offset | Field | Value |
|---|---|---|
| `+0x048` | rdi | controlled |
| `+0x050` | rsi | controlled |
| `+0x058` | rdx | controlled |
| `+0x078` | rax | syscall NR |
| `+0x0C0` | dead/selector blob | do not rely on |
| `+0x0D0` | flags | `0` |
| `+0x0E0` | rip | `T389+0x08` |
| `+0x0F0` | rfl | `0x202` |
| `+0x0F8` | rsp | `RFSP+0x600` |
| `+0x100` | ss | `0x3B` |
| `+0x108` | magic | `0x480` |
| `+0x110` | type | `0x10000` |

- `+0x88` is rbp, **not** rax. Earlier `GO+0x88=209` was wrong.
- `mc_len`/magic region is `+0x108`, not `GO+0xB0`/`GO+0xD8`.

### 5.3 Installer gates and loads

- Gate 1: mcontext `+0xc8 == 0x480`.
- Gate 2: flags `+0x90 <= 7`.
- Gate 3: type `+0xd0` in `{0x10000, 0x10002}`.
- Installer loads RIP from `+0xa0`, RSP from `+0xb8`, SS from `+0xc0`, masked rflags from `+0xb0`.
- CS at `+0xa8` is never loaded.

**Q202 amendment:** Treat these gates as **spec-to-verify**, not proven 14.10 mappings. Do not conflate Q198E field offsets with installer internal offsets without an explicit mapping.

### 5.4 417 vs 422/423/430

- `417 sigreturn` is distinct from the `422/423/430` installer path at RVA `0xa0ac60`.
- There is no valid NR-delta identity math between them.
- `156c thr_create(430)` created a live thread TID `0x18E3D` in loader context.
- That is **loader-context proof only**, not renderer/JSC proof.
- `T374` identity is unresolved.

### 5.5 v15 RED result

| Item | Value |
|---|---|
| Probe | v15 |
| Frame | Full 156c mcontext at `GO+0x40` |
| Fire | `za2.push(1)` through `T374` (`T389-0x380`) |
| `FIRING` | `0x8063fec18` |
| `t374` | `0x8063fe890` |
| FIRING→BOOT | `2.49s` |
| Expected GREEN | ~17.5s sleep oracle |
| `T4:ALIVE` | absent |
| Canary `GO+0x108` | `0x1000739140` live JSC heap pointer, overwritten with `0x480` |
| Canary `RFSP+0x600` | `0x0`, mapped writable |
| Canary `RFSP+0x700` | `0x0`, mapped writable |

Timeline:

```text
06:26:45.285 Q200N:PRE,t389=0x8063fec10
06:26:46.001 Q200N:T1=OK,gB=0x837f43b28,go=0x10004fe868
06:26:46.703 Q200N:T2:m108=0x1000739140,r6=0x0,r7=0x0
06:26:47.400 Q200N:T3:FIRING,t374=0x8063fe890,rip=0x8063fec18
06:26:49.892 BOOT
```

All three canary addresses were live and writable. The frame write likely succeeded; the dispatch path did not produce the expected sleep. v15 is RED and does not resolve T374 identity. The linker was never proven: `za2.push(1)` never returned, so frame 2 never executed.

### 5.6 Dynamic symbol resolution / `.dynamic` fix

- Failure: v11 read correct byte count `456` from window `[alignDown(gotLo,0x1000), gotLo)`, parsed 28 entries, but every tag was zero.
- An all-zero window cannot be a real `.dynamic`; a real `.dynamic` must contain at least `DT_STRTAB(5)` and `DT_SYMTAB(6)`.
- 7/7 panel converged on **GOT[0] → `&_DYNAMIC`** as primary anchor.
- Secondary: bounded backward walk.
- Tertiary diagnostics: `link_map->l_ld`, explicit tags.
- Withdrawn: pure alignment-shift hypothesis; backward rodata→`.dynstr` scan across XOM `.text`; `DT_PLTGOT ≈ gBase` primary key; `min(GOT)&~0xFFF -> b"ELF"`; `base = slot - r_offset`; `mincore` pre-frame oracle.
- Status: **paper consensus only; not console-validated; not implemented.**

---

## 6. Syscalls, sandbox, IPC, and filesystem

### 6.1 Confirmed syscall behavior in renderer/JSC context

| Syscall | Number | Result | Notes |
|---|---|---|---|
| `getpid` | 20 | PROVEN via `T389+8` | Categorical side effect/beacon |
| `close` | 6 | PROVEN allowed | `close(999)` usable as categorical marker |
| `socket` | 97 | MAC-blocked in WebKit renderer/WebContent context | No AF_INET socket creation from renderer; Lua-loader process can create fds via SOCK_DGRAM and `/system_tmp` connects |
| `mprotect` | 74 | RWX blocked | See W^X section |
| `nanosleep` | 240 | Historically blocked/no-op | Timing-only oracle invalid |
| `poll` | 209 | Historically blocked/no-op | Timing-only oracle invalid |
| `aio_submit` | 661 | ENOSYS | AIO dead on 14.10; Prolapse’s AIO kernel stage is dead |
| `aio_create` | 668 | ENOSYS | AIO dead on 14.10; Prolapse’s AIO kernel stage is dead |

**Timing-only oracles are invalid.** Categorical crash/side-effect markers are required. A 2.49s reboot is RED for a 17.5s sleep oracle, but it does not prove the frame write failed; it proves the expected sleep did not happen.

### 6.2 Sandbox state

- Renderer/game process filesystem visibility is restricted.
- Credential/authid/bit62/priv gates hold.
- CAPABILITY, JAIL, and USER_ACCESS family audits found no sandbox escape.
- System sockets (`/system_tmp`, compositor, netcontrol) show lifetime/behavior effects, not memory corruption.
- `netcontrol` shows socket-lifetime behavior, not a kernel bug.
- No proven cross-process capability change from WebKit renderer.
- Sandbox checks are partly Lua-side `syscall.resolve()` and partly kernel-enforced.
- `0x800D0219 SANDBOXED` is the Sony sys-532 GPU-dispatch subcommand-0x20 inner status; `is_in_sandbox` is the corrected upstream label for sys 585. Do not bundle them as one mechanism.
- Sandbox checker + credential check gates exist, but their exact renderer mapping is not fully known.
- The exact renderer sandbox boundary is not fully mapped.

### 6.3 Next sandbox probes

Only after the register-install oracle is categorical:

1. Enumerate renderer syscall allowlist by side effects, not timing.
2. Test `close(999)` and other harmless no-ops with categorical beacon/canary markers.
3. Test capability/credential syscalls only as pure side-effect probes.
4. Keep sandbox escape and kernel R/W as separate gates.

---

## 7. Kernel R/W, KASLR, CVEs, AIO, Prolapse, Relapse, hypervisor

### 7.1 Kernel R/W

- **Not achieved.**
- No supervisor-range value has ever been produced by a live path.
- Kernel image base is solved per boot by fault-code oracle, but the read primitive is still missing.
- Only confirmed kernel read is 16 bytes of public timezone data from syscall 638.

### 7.2 KASLR

- 17+ techniques dead.
- No kernel pointer from any syscall.
- KASLR is not proven impossible, but no current leak exists.
- Kernel image base measured per boot by fault-code oracle; that is not kernel R/W.

### 7.3 AIO / Prolapse / Relapse

- Relapse kernel bug `aio_multi_wait` UaF patched in 14.00.
- 14.10 AIO dead twice over:
  - boot tunable gates submit path and never opens;
  - delete never drops table lock;
  - `663 mode 0 && count>1` returns EINVAL;
  - `aio_submit(661)` returns ENOSYS;
  - `aio_create(668)` returns ENOSYS;
  - subsystem dispatches no I/O.
- “Doubles” in probe 65l were double-STATUS reports, not double frees.
- Prolapse’s AIO-based kernel stage is dead on 14.10. The Canvas UAF/CVE-2026-43720 is live and blocked at the info leak; Prolapse overall is **blocked**, not dead.

### 7.4 Public CVEs

- Public FreeBSD/PS5 kernel CVEs are blocked or stubbed on 14.10.
- `CVE_KERNEL_RW_ASSESSMENT_2026-11-10.md` found no reachable kernel R/W primitive.
- Private 14.x exploits are rumors, not evidence. Prolapse is public but requires a renderer sandbox escape we do not have.

### 7.5 Hypervisor

- 14.10 S3-resume HV status is **contested**: the public status report attributes “patched in 14.10” to Sonic_Iso’s ~Oct 3–4 posts (Reddit-snippet sourced; his writeup itself is 13.60-only), while `scene_research_oct2026.md` §6.1 (2026-10-19) retracts only its own unsourced “patched” line and states “No source states that the hypervisor bug was fixed.” Byepervisor-Reborn README: could work on 14.00 “with modifications” — untested, not a fixed bug. Unresolved until a 14.10 artifact settles it.
- No hypervisor bypass proven.
- W^X enforcement is hypervisor-enforced on the relevant surfaces.
- Full JB requires a hypervisor bypass or equivalent kernel privilege path. No **proven or ready** candidate remains; named candidates are Prolapse (blocked at renderer sandbox escape/info leak) and Byepervisor S3-resume (unresolved on 14.10, downstream of kernel R/W).

### 7.6 Kernel gate summary

| Gate | Required | Current |
|---|---|---|
| Kernel bug | Reachable kernel handler with security defect | Open |
| Exploitation primitive | Controlled kernel info leak/OOB/UaF | Open |
| Address knowledge | Kernel pointer/slide or slide-independent exploit | Partial: per-boot image base only |
| Kernel read/write | Selected kernel addresses read/written | Open |
| Persistent privilege | Controlled permission change with recovery-safe validation | Open |
| Full JB | User-visible capability across required gates | Open |

---

## 8. Probe history, measurement, operational constraints

### 8.1 Operational rules

- PS5: `10.99.99.73`, firmware 14.10.
- PC: `10.99.99.78:443`.
- Beacon server needs manual restart.
- Batch 8 entries per `sendBeacon`.
- Never write frames to `jR+0x4000`.
- `kill(-1,SIGSTOP)` may freeze console requiring power cycle.
- One UAF per reboot is the operational rule.
- Multi-step chaining is not proven; assume one trigger per reboot.
- Trigger ~41%; each attempt precious.
- Reboot ~2 min, user performs manually; do not use ps5upload for reboot.
- Number-only arithmetic; avoid BigInt in exploit code.
- Build probes immediately after analysis, but console execution is gated on user go-ahead.

### 8.2 Beacon/log reliability

- `done` vs `stall` was the original coarse classification; refined into five buckets.
- Timing differences alone are confounded by crash/exit/reload latch.
- Categorical crash/side-effect markers required.
- att=133/134 refuted as dispatch proof by beacon log.
- Q200N v15 timeline shows FIRING→BOOT 2.49s; no T4:ALIVE; RED.

### 8.3 Probe evidence map

| Probe/att | Finding |
|---|---|
| Q8/Q12 | Early dispatch/arg-control artifacts |
| Q129 | SROP crash at `0xDEAD0000` |
| Q137 | JSC frame header clobber boundary; `+0x38` survives |
| Q151 | Double-SROP full register control on old layout |
| Q195d | GOT dump/safe classification origin |
| Q196–Q200N | Frame/layout and R-segment probes |
| v15 RED | 156c frame fire did not sleep |
| att=28/39/40/v44/Q12V | Dispatch positive evidence |
| att=133/134 | Not proof; normal boot path |

---

## 9. Panel history and consensus decisions

### 9.1 Q193

Early capability triage and crash-register evidence encoding; established the need for categorical evidence rather than timing.

### 9.2 Q195 / Q195d

Blackbox deliberation and GOT dump; produced safe/group heuristics. “Safe” means no crash in sweep only.

### 9.3 Q197B

Refined deliberation; preserved need for categorical oracles. Confirmed loader-vs-renderer distinction: every threading result is from the Lua loader, not the WebKit renderer.

### 9.4 Q198E

7/7 YES on corrected 156c frame and 15s sleep oracle. Decisive finding: `mc_rip` at `+0xE0`, not `+0xB0`/`+0xC0`; rax at `+0x78`, not `+0x88`. Prior `poll/nanosleep` results were due to wrong frame, not necessarily kernel rejection.

### 9.5 Q199

7/0 audit: 14.23 “working jailbreak” brief fabricated/unusable. No kernel R/W boundary crossed.

### 9.6 Q200N

- R-segment handoff rejected as written; 7/7 voted **YES** to the replacement plan (`Q200N_CONSENSUS.md:12`). The reconciled spec was then created.
- Dynamic parse fix converged 7/7 on GOT[0]→`&_DYNAMIC`.
- v15 RED recorded.

### 9.7 Q202

- 4 rounds, 28 agent turns.
- 7/7 `RATIFY` on amended plan A0–A6.
- 7/7 `100_PROVEN: NO`.
- Supersedes briefing2 claims:
  - att=133/134 do not prove dispatch;
  - mprotect→RWX/JIT shellcode dead;
  - `0x1000300000` is RegFile, not VM;
  - T374 unresolved;
  - 156c `thr_create(430)` is loader-context proof only.

### 9.8 Q202 A0–A6 mapping

| Q202 ID | Purpose | Roadmap stage |
|---|---|---|
| A0 | Truth gate / reject 100% claim | Stage -1 |
| A1 | Evidence freeze / authority order | Stage -1 |
| A2 | Per-attempt fault attribution, explicit heartbeats, categorical markers | Stage 1 |
| A3 | Dynamic parse via `GOT[0] -> &_DYNAMIC`, `.dynsym/.dynstr`, symbol assertions | Stage 2 |
| A4 | Canary preflight | Stage 3 |
| A5 | Register-install oracle: 156c frame, `rax=6`, `rdi=999`, `[RSP]=0xDEAD0001` | Stage 4 |
| A6 | Log boot results honestly into `LOGBOOK.md`; no kernel-R/W claim from dispatch | Stages 4–5 and all logging |

---

## 10. Dead ends and withdrawn claims

| Claim | Status | Reason |
|---|---|---|
| `mprotect`→RWX/JIT shellcode | DEAD | W^X hypervisor-enforced; JSC heap RW/NX; mprotect bit 0x4 blocked |
| Shellcode on writable page | DEAD | Same as above |
| att=133/134 dispatch proof | WITHDRAWN | Normal T1/VT2/G5/G6/BOOT pattern |
| `T422 = T389 + (422-6)*0x10` | WITHDRAWN | Stub/GOT delta not NR-linear |
| `GO+0x88 = 209/rax` | WITHDRAWN | `+0x88` is rbp; rax at `+0x78` |
| `T374` identity resolved | NOT PROVEN | v15 RED uninformative about identity |
| Backward rodata→`.dynstr` scan across XOM `.text` | WITHDRAWN | XOM text unreadable; invalid anchor |
| `DT_PLTGOT ≈ gBase` primary | WITHDRAWN | Heuristic not reliable |
| `min(GOT)&~0xFFF -> ELF` | WITHDRAWN | Produced all-zero windows |
| `base = slot - r_offset` | WITHDRAWN | Wrong anchor math |
| `mincore` pre-frame oracle | WITHDRAWN | Unreliable/timing confounded |
| AIO on 14.10 | DEAD | ENOSYS/gates/no I/O |
| Prolapse on 14.10 | BLOCKED, not dead | Canvas UAF/CVE-2026-43720 live; AIO kernel stage dead; needs renderer sandbox escape |
| 14.23 “working jailbreak” brief | FABRICATED | Q199 7/0 audit |
| Timing-only oracle | INVALID | Crash/reload latch confounds |
| `kill(-1,SIGSTOP)` as probe | HAZARD | Freezes console; power cycle required |
| `0x1000300000` as VM/JIT pool | WRONG | RegFile base, UNTOUCHABLE |
| Loader `thr_create(430)` as renderer proof | WRONG | Loader-context only |
| GOT-index = syscall-number | WRONG | Import table not NR-sorted |

---

## 11. Full staged roadmap

### Stage -1 — Evidence freeze and truth gate

**Goal:** Freeze current corpus as authoritative baseline.

**Actions:**
- Treat `Q202_BRIEFING2_CONSENSUS.md`, `Q198E_CONSENSUS.md`, `Q200N_RECONCILED_SPEC.md`, and `Q200N_DYNAMIC_FIX.md` as current authority.
- Mark all claims in this master file with proven/unproven/dead status.
- Do not import briefing2 claims except through Q202 corrections.

**Pass criterion:** No active plan uses withdrawn claims.

### Stage 0 — Safety and ops check

**Goal:** Ensure manual test is safe.

**Actions:**
- User gives explicit go-ahead for each boot.
- One UAF per reboot.
- Restart beacon server manually if needed.
- Confirm PC/PS5 addresses.
- Avoid `kill(-1,SIGSTOP)`.
- Never write frames to `jR+0x4000`.

**Pass criterion:** User confirms ready; no automated reboot.

### Stage 1 — Harden `walk0.html` instrumentation (A2)

**Goal:** Per-attempt fault attribution and categorical beacons.

**Implement:**
- Explicit `FIRING`, `T1`, `T2`, `T3`, `T4:ALIVE` beacons with unique attempt IDs.
- Per-attempt fault attribution: which GOT slot, which frame, which preflight result.
- Heartbeats before and after every destructive write.
- Categorical crash markers: crash RIP/RSP, `GO+0x210`, canaries, all beacons.
- Remove timing-only scoring; use timing only as secondary diagnostic.

**Pass criterion:** A boot produces a parseable timeline with exact failure stage.

### Stage 2 — Dynamic symbol resolution (A3)

**Goal:** Reliably identify `close`, T374, T389, and 417/422/423/430 family.

**Implement:**
- Primary anchor: `GOT[0] -> &_DYNAMIC`.
- Parse `.dynsym`/`.dynstr` from that anchor.
- Assert `close == T389` NR 6.
- Identify 422/423/430 family by symbol names/addresses, not NR-delta math.
- Add `link_map->l_ld` diagnostics.
- If parse yields zeros, emit beacon and stop; do not fire frame.

**Pass criterion:** Nonzero dynamic tags with `DT_STRTAB(5)` and `DT_SYMTAB(6)`; `close` symbol resolved.

### Stage 3 — Canary preflight (A4)

**Goal:** Prove all registers/addresses are live and writable before firing.

**Check:**
- `GO+0x108` readable and holds expected live pointer before overwrite.
- `RFSP+0x600` readable/writable.
- `RFSP+0x700` readable/writable.
- `GO+0x40` frame region writable.
- `GO+0x210` untouched sentinel.

**Pass criterion:** All canaries logged and sane; no frame write to forbidden region.

### Stage 4 — Register-install oracle (A5)

**Goal:** Prove the 156c frame installs registers before attempting anything stronger.

**Implement:**
- 156c frame at `GO+0x40`.
- `rax=6` (`close`).
- `rdi=999` (nonexistent fd; categorical marker if accepted).
- `[RSP]=0xDEAD0001` marker at `RFSP+0x600`.
- RIP to verified syscall stub `T389+0x08`, not unverified wrapper.
- Use true installer `base+0xa0ac60` if reachable; otherwise verified mapped stub.
- Fire through the selected dispatch path.

**Expected GREEN:** `close(999)` returns -1 with `cerror` survival; canary/marker change categorically; no reboot.

**Expected RED:** immediate crash/reboot with no `T4:ALIVE`; record RIP/RSP.

**Pass criterion:** Categorical side effect attributable to the frame, not timing.

### Stage 5 — Controlled syscall dispatch proof

**Goal:** Prove arbitrary NR and argument dispatch in renderer context.

**Actions:**
- Repeat Stage 4 with `getpid(20)`, `close(6)`, `close(999)`.
- Compare categorical artifacts.
- Enumerate allowlisted syscalls by side effect.
- Keep `socket(97)` as known MAC block negative control.

**Pass criterion:** At least two distinct syscalls with distinct categorical artifacts from one frame primitive.

### Stage 6 — Userland code execution

**Goal:** Controlled native call/code execution in renderer without W^X violation.

**Constraints:**
- No RWX pages.
- No shellcode on writable heap.
- Must use legitimate executable code: libkernel/JSC text via ROP/SROP/return-oriented dispatch.
- JIT pool unverified; do not assume it.
- Return-to-JS after frame fire is not proven.

**Actions:**
- Use proven double-SROP/full register control.
- Chain calls to existing functions with controlled arguments.
- Build read/write helpers from allowed syscalls and existing code.

**Pass criterion:** Arbitrary native function call with controlled args and observable output; still userland only.

### Stage 7 — Renderer capability expansion recon

**Goal:** Explore sandbox boundaries without claiming escape.

**Actions:**
- Map filesystem visibility.
- Probe capability/credential syscalls with categorical markers.
- Test IPC/socket family only if Stage 6 proven.
- Cross-check all results against `JAIL_14_10.md` and CAPABILITY audits.

**Pass criterion:** Categorical cross-process or higher-capability effect; otherwise remain recon.

### Stage 8 — Kernel R/W research

**Goal:** Find and artifact kernel R/W.

**Actions:**
- Reassess copyout/read candidates from `COPYOUT_*` docs.
- Search for kernel pointer leak beyond image base.
- Test any newly discovered kernel handler with categorical read/write side effects.
- Public CVEs remain dead until new evidence.
- AIO is dead on 14.10. Prolapse’s AIO kernel stage is dead; the Canvas UAF remains live but blocked at the info leak.

**Pass criterion:** Read and write chosen kernel addresses; supervisor-range values produced.

### Stage 9 — Sandbox escape

**Goal:** Cross from renderer/game process to higher privilege.

**Actions:**
- Independent gate: may run in parallel with Stage 8. The corpus’s only public 14.x kernel route, Prolapse, requires this escape **first**, not after.
- Identify process/IPC boundary with artifacted capability change.
- Validate recovery-safe.

**Pass criterion:** Persistent measured capability change outside renderer sandbox.

### Stage 10 — Persistence and full JB proof

**Goal:** Prove user-visible jailbreak.

**Actions:**
- Kernel patch/ELF loader/homebrew capability.
- Persistence across restart/boot as required.
- Full forensic log.

**Pass criterion:** All four truth-gate artifacts present.

---

## 12. Next 1–3 boots: exact sequence

### Boot 1 — Instrumentation + dynamic parse only

1. Implement Stage 1 beacons in `walk0.html`.
2. Implement Stage 2 GOT[0]→`&_DYNAMIC` parse.
3. Do **not** fire frame if dynamic tags parse to zero.
4. Log `gBase`, `GO`, `T389`, `GOT[0]`, dynamic tags, symbol hits.
5. User reboots manually and runs probe.
6. If parse succeeds, proceed to Boot 2; if not, fix anchor using `link_map->l_ld` diagnostics.

### Boot 2 — Canary preflight + register-install oracle

1. Run Stage 3 canaries.
2. If all pass, run Stage 4 156c frame with `rax=6`, `rdi=999`, `[RSP]=0xDEAD0001`.
3. Record FIRING→BOOT, `T4:ALIVE`, crash RIP/RSP, `GO+0x210`, canaries.
4. Categorical read: did `close(999)` produce a distinct marker?
5. If RED with no T4, do not claim frame failure; inspect RIP/RSP to attribute.

### Boot 3 — Controlled syscall family

1. If Boot 2 GREEN, test `getpid(20)` and `close(6)` as distinct categorical artifacts.
2. If Boot 2 RED with useful crash RIP, adjust installer path to `base+0xa0ac60` or verified stub and repeat once.
3. Never use timing-only success.

---

## 13. `walk0.html` implementation checklist

- [ ] Preserve existing working UAF/RW setup; do not rewrite blindly.
- [ ] Add attempt ID to every beacon.
- [ ] Add explicit `FIRING` beacon with chosen GOT index and frame address.
- [ ] Add `T1=OK`, `T2=OK`, `T3:PRE`, `T3:FIRING`, `T4:ALIVE` sequence.
- [ ] Add dynamic parse from `GOT[0]`.
- [ ] Assert `DT_STRTAB(5)` and `DT_SYMTAB(6)` nonzero.
- [ ] Resolve `close` and assert it maps to expected syscall stub.
- [ ] Identify 417/422/423/430 by symbol/address, never NR-delta.
- [ ] Add canary reads at `GO+0x108`, `RFSP+0x600`, `RFSP+0x700`, `GO+0x210`.
- [ ] Add guard: if any preflight fails, emit beacon and abort.
- [ ] Add frame write only to `GO+0x40` region; never `GO+0x00..0x3F`, never `jR+0x4000`.
- [ ] Add categorical marker write at `RFSP+0x600` (`0xDEAD0001`).
- [ ] Add crash capture for RIP/RSP if console provides it.
- [ ] Batch beacons in groups of 8 max.
- [ ] Keep line count under any hard limit; check current file before edit.
- [ ] Avoid BigInt unless re-verified.

---

## 14. Open questions

1. Is `T374` actually setcontext on 14.10, or a different loader/context helper?
2. Does the 156c installer gate mapping in Q198E need adjustment for 14.10’s `base+0xa0ac60` path?
3. Can `GOT[0] -> &_DYNAMIC` be validated on console despite XOM?
4. Is there any reachable kernel read primitive beyond timezone syscall 638?
5. Is any 14.10 JIT pool actually executable, or is `VM+0x20` null?
6. Can renderer context reach any syscall with a kernel-address side effect?
7. Is there any private/public kernel bug not yet modeled in the corpus?
8. Does BigInt actually work on the current 14.10 browser, and does using it hang the probe?
9. Is the Lua loader sandbox boundary actually different from the WebKit renderer boundary?
10. Are the GOT counts 422/437/2033 different scans or different tables?

**None of these are answered. Treat all as open.**

---

## 15. Confirmation-round corrections already folded in

1. **Master file existence:** The first confirmation agent correctly found the master file did not exist. It now exists at this path.
2. **BigInt:** Corrected from “no BigInt” to “BigInt status unresolved; avoid in exploit unless re-verified.” `ALL_RESULTS.md` on-device probe says `BigInt: TRUE`; older handoffs say it hangs.
3. **Lua loader sandbox:** Corrected from “separate sandbox” to “separate process; sandbox separation from renderer unproven.”
4. **One UAF per reboot:** Corrected to “operational rule; multi-step chaining unproven.”
5. **GOT counts:** Corrected to list all counts: ~437 populated, 422 `got_final`, 9 groups, 262 safe, ~2033 named imports, 5 named libkernel imports. They are not interchangeable.
6. **Fixed addresses:** Corrected to note module bases are ASLR’d per boot; `gBase` is derived; fixed addresses are cross-boot observations that must still be checked.
7. **T374:** Kept unresolved; v15 RED did not prove or disprove identity.
8. **Loader `thr_create(430)`:** Kept as loader-context only, not renderer proof.
9. **Timing oracles:** Kept invalid; categorical markers required.
10. **`readQ`:** Corrected to 48-bit read (8 bytes fetched, only low 6 combined), not a full-QWORD getter.
11. **`pop rdi; ret`:** Corrected to suspected/unverified at `T389+0xB`; may be the `jb cerror` displacement byte. One-frame gadget test required.
12. **Hypervisor status:** Corrected to “conflicting: status report = patched per Sonic_Iso (Oct 3–4); repo retraction (2026-10-19) = its own Byepervisor claim withdrawn, no source states fixed → unresolved.”
13. **Prolapse:** Corrected from “dead” to “blocked.” Canvas UAF/CVE-2026-43720 is live on 14.10 and blocked at the info leak; only Prolapse’s AIO kernel stage is dead.
14. **No candidate remains:** Corrected to “no proven/ready candidate remains”; named candidates are Prolapse and Byepervisor S3-resume, plus untested copyout/CVE probes.
15. **Socket scoping:** Corrected to “MAC-blocked in WebKit renderer/WebContent context”; Lua-loader process can create fds via SOCK_DGRAM and `/system_tmp` connects.
16. **Sandbox attribution:** Corrected: `0x800D0219 SANDBOXED` is sys-532 GPU-dispatch subcommand-0x20 status; `is_in_sandbox` is sys 585. Not one mechanism.
17. **Offset base:** Corrected: Q198E offsets are relative to `GO`; mcontext-relative values are minus `0x40`.
18. **Q200N vote wording:** Corrected from nonexistent `RECONCILE` one-word vote to 7/7 YES on the replacement plan.
19. **Q193:** Corrected from GOT/dispatch probing to early capability triage and crash-register evidence encoding.
20. **Stage ordering:** Sandbox escape is an independent gate that may run in parallel with kernel R/W; Prolapse requires escape first.

### 15.1 Final confirmation votes

| Agent | Model | Domain | Final vote |
|---|---|---|---|
| A1 | `opencode/seaglass-alpha-free` | WebKit/entry/primitives | **CONFIRM** |
| A2 | `opencode/hy4-flash-free` | Memory/W^X/XOM/ROP | **CONFIRM** |
| A3 | `opencode/iceman-free` | GOT/ucontext/threads | **CONFIRM** |
| A4 | `opencode/flint-40b-free` | Sandbox/syscalls/IPC | **CONFIRM** |
| A5 | `opencode/deepseek-v4.1-flash-free` | Kernel/AIO/Prolapse/HV | **CONFIRM** |
| A6 | `opencode/nemotron-3.5-super-vl-free` | Probe/measurement/ops | **CONFIRM** |
| A7 | `opencode/mimo-v2.6-flash-free` | Public/strategy/panels | **CONFIRM** |

**Result: 7/7 CONFIRM on the corrected master file.** The confirmations are research/document checks only. They do not prove kernel R/W or a jailbreak.

---

## 16. Final answer

The corpus does not contain a 100% jailbreak for 14.10. It contains a proven renderer arbitrary R/W primitive, partial native dispatch/SROP evidence, a loader-context thread control proof, and a per-boot kernel image-base oracle. It does not contain kernel R/W, sandbox escape, hypervisor bypass, or persistence.

The next concrete move is **not** a jailbreak attempt. It is to implement Stage 1 and Stage 2 in `walk0.html`, then obtain user go-ahead for one gated boot to validate dynamic symbol resolution. Only after that should the 156c register-install oracle be fired with categorical markers. Kernel R/W and full JB remain separate, unproven gates.

```text
┌─────────────────────────────────────────────────┐
│ MASTER FINDINGS + STAGES + NEXT STEPS           │
│ 7-agent full-corpus round: complete             │
│ Confirmation round: 7/7 CONFIRM                 │
│ Userland R/W: PROVEN                            │
│ Dispatch: PARTIAL/PROVEN (old artifacts)        │
│ Register install: UNPROVEN (v15 RED)            │
│ Kernel R/W: NOT PROVEN                          │
│ Sandbox escape: NOT PROVEN                      │
│ Full JB: NOT PROVEN                             │
│ 100% claim: REJECTED                            │
│ Next: implement walk0 A2/A3, then gated boot    │
└─────────────────────────────────────────────────┘
```



---

## 17. Kernel R/W plan (2026-12-05)

The kernel R/W plan is now a separate, 7/7 verified document:

- `KERNEL_RW_PLAN_14_10.md`
- `KERNEL_RW_PLAN_VERIFICATION.md`

Summary:

- **Primary:** browser → K1 verified dispatch → K2 renderer/WebProcess syscall surface → K3 candidate hunt.
- **Backup:** SO_SNDBUF TOCTOU first; one PKTINFO retest only; poll/close dormant.
- **Parallel offline:** acquire a plaintext 14.10 kernel image and audit reachable handlers.
- **Success:** ≥8 bytes read from two chosen supervisor VAs with independent validation; ≥8 bytes written, read back, and restored on two kernel addresses.
- **Truth gate:** kernel R/W is NOT PROVEN; full JB is NOT PROVEN; no likelihood or deadline is attached to K3/K4.

Verification history:

- Round 1: 0 CONFIRM / 7 AMEND / 0 REJECT.
- Round 2: 5 CONFIRM / 2 AMEND / 0 REJECT.
- Final: 7/7 CONFIRM on the same final text.

---

## 18. DUAL-RDR OOM blocker review (2026-12-05)

Review file:

- `DUAL_RDR_OOM_BLOCKER_REVIEW.md`

Vote: **0 CONFIRM / 6 AMEND / 1 REJECT**.

The rejection applies to the document's recommended `D+F` frame fire, not to a diagnostic-only boot.

Key findings:

- `T389` low 12 bits are `0xC10` across 7/7 observations; this is the strongest claim.
- `T389+0x08` is likely the `syscall` instruction in a 13-byte FreeBSD `RSYSCALL` stub, not an ENDBR64-based prologue.
- `rdr(t,12)` cannot read libkernel `.text` on XOM; the document's runtime prologue check is invalid and circular.
- v121/v126 are 1/1 each; the `~36%` figure is the v61 clean-run rate, not callback reliability.
- `GO` is not cross-boot stable; it must be re-read live before frame writes.
- v15 already fired the full frame with `T389+0x08` and got RED; repeating `D+F` through the same dispatch path is likely uninformative until T374 is resolved.
- `wr6`/`rd6` are not global; Option A's premise is false.
- `h0`→`GO+0x40` overlap is unverified; Option F still needs a second `rdr` unless that overlap is proven.
- Best next test: offline `close`-stub disassembly, then one diagnostic boot with live `GO`, phase beacons, and an `h0`→`GO+0x210` sentinel test. No frame fire.

---

## 19. DUAL-RDR OOM blocker review verification (2026-12-05)

Review-of-review file:

- `DUAL_RDR_OOM_BLOCKER_REVIEW_VERIFICATION.md`

Initial check: **3 CONFIRM / 4 AMEND / 0 REJECT**.
Final check: **7/7 CONFIRM**.

Material corrections folded into `DUAL_RDR_OOM_BLOCKER_REVIEW.md`:

- The live `walk0.html` is not the v121 baseline; it has two synchronous `rdr` cycles and a nested 10 ms `rdr`. The synchronous second read completed once; the nested one did not.
- `h0` is forward-only from `sa`; `GO < sa`, so `GO+0x210 - sa` is a negative index, not a write. `h0` cannot write the frame; `varr` redirect is still required.
- Live `GO` discovery has no validated method; `VM+0xC0` back-pointer is a possible but unverified path.
- T374/T422 identification is now scheduled before any frame fire.
- `+0x08` is plausible but not confirmed; the direct corpus conflict is `+0x05` vs `+0x08`; no 14.10 libkernel image is on disk.
- Diagnostic boot is GO for GO-independent parts; frame work and frame fire remain NO-GO.

Truth gate unchanged: register install UNPROVEN, kernel R/W NOT PROVEN, full JB NOT PROVEN.

---

## 20. V129-V136 critique review (2026-12-05)

Review file:

- `V129_V136_CRITIQUE_REVIEW.md`

Seven agents checked the user's critique over two rounds. There is no single-label consensus:

- Round 1: **0 CONFIRM / 5 AMEND / 2 REJECT**
- Round 2: **0 CONFIRM / 4 AMEND / 3 REJECT**

The panel agreed on the facts: the verification record is pre-v129 and materially stale. The critique's stronger labels do not survive.

Key corrections:

- `"Second rdr is fatal"` is retired for readable **data** addresses (v129-v133), not disproven for arbitrary or nested-timer reads. v134/v135 XOM reads and v136's page-above-`.text` read died.
- ENDBR64 and `close+0x0C` are **not proven**. v131 read back `T+0x08`; v132 read back `T+0x0C`. Both are frame values, not execution artifacts. `.text` is XOM, so ENDBR64 bytes were never read.
- `sa+0x1FC0` is proven only as the `this`/fake-object address plus frame write/readback. It is not a proven executed mcontext. `GO` is avoided only for this forge path; the old 156c-at-`GO+0x40` plan still needs live `GO`.
- Frame write/readback is proven (v130-v132 `FW`/`VF`). Register install and frame execution remain unproven. `VF:rp` is a readback, not a `T4:ALIVE` or syscall artifact.
- T374 is **not absent or irrelevant**. It is GOT[374], `T389-0x380`, and behaviorally a context-restore function (Q8F Test C: `mc_rip` write -> `FIRE` -> controlled crash; Q8E `GOB0=0`). Exact identity is open: raw setcontext vs wrapper. The blanket "none is setcontext" is unsupported.
- The real gate is therefore not "find setcontext's address." It is: which context-restore contract T374 uses, whether the frame is accepted, and whether a categorical execution artifact appears. If raw 422/setcontext is required, it must still be found; the stub/GOT delta is not NR-linear.
- `GOT[0..2]` returned three readable qwords; it did not dereference `link_map`. The "Full RELRO / no link_map" conclusion is an inference. GOT[0] is normally `_DYNAMIC`, not code.
- The ELF-header "scan" tested only single pages (`pg`, `pg-0x1000`, `pg+0x1000`, later `pg-0x2000`); it is not a full scan and does not prove exhaustion.
- The live probe moved beyond v136 during the review: v137 found `.dynamic` near `gBase-0x2300`; v138 reads `.dynamic` at `vt+0x103000`. `DT_DEBUG` returns `0x-1` on three boots; `DT_SYMTAB`/`DT_STRTAB` appeared once; the `t-0x2C10` read then kills the process. `DT_DEBUG` is normally a main-executable field, so a shared-library `.dynamic -> DT_DEBUG -> link_map` route may be structurally wrong.

Truth gate unchanged: frame write/readback PARTIAL/PROVEN; frame execution UNPROVEN; register install UNPROVEN; ENDBR64/`+0x0C` UNPROVEN; T374 raw setcontext UNRESOLVED; GOT[0..2] link_map UNPROVEN; full ELF scan NOT DONE; kernel R/W NOT PROVEN; sandbox escape NOT PROVEN; full JB NOT PROVEN; 100% claim REJECTED.


---

## 21. Kernel R/W roadmap consensus (2026-12-09)

Review file: `KERNEL_RW_ROADMAP_CONSENSUS.md`

A second 7-model panel reviewed the draft next-step plan to reach **kernel R/W only** (not sandbox escape, persistence or full JB).

- Result: **7/7 AMEND, 0 REJECT**. No model proposed a different chain.
- Shared amendments: operationalize P0; pre-register a differential P1 oracle; add a one-shot -> repeatable gate; add a runtime-base/KASLR gate; harden K4 with negative controls and restore verification.
- Truth gate unchanged: **kernel R/W NOT proven**; 0 supervisor R/W artifacts; no known reachable 14.10 kernel defect.

Gated plan (each phase has one pass artifact):

- **P0** - evidence freeze + claim registry (claim / artifact / build / PROVEN-PARTIAL-DEAD-UNVERIFIED / owner); quarantine unresolved rows; start image acquisition in parallel.
- **P1** - pre-registered A/B external oracle: chosen syscall, sink, expected observable, build pin, paired runs + benign and dead-call controls. FIRE, no-NOPE, -1, TLS-only bytes and the ~2s crash do not count.
- **P1.5** - one-shot -> repeatable bridge: N independent re-triggers, one sigreturn each, distinct syscall per attempt (C32: no chaining).
- **P2** - oracle-gated K2 WebContent matrix: allowed / EPERM / ENOSYS / crash / UNKNOWN; safe or read-only variants first.
- **P3** - offline-first K3 hunt on a build-matched plaintext 14.10 image + symbols; audit only P2-reachable handlers; rank and validate one at a time. **P3B** - runtime kernel base / KASLR gate.
- **P4** - K4 supervisor R/W proof: scratch symbol, read original -> write known value -> independent readback -> restore -> verify restore, negative controls, per-attempt re-exploit. Only this pass artifact justifies a kernel R/W claim.

Quarantined leads (still unverified): `mmap477`, `thr_create`, `galberik`, `RTM_GET`, `AIO`. mmap returns a user VA, not a kernel-pointer leak.

Dossier consistency pass applied the same day: stale "5 open questions" text removed; v317g chain marked CONTESTED/dead under C32; duplicate `srop-chain` task id fixed; community mmap477/thr_create downgraded PROVEN -> LEAD/UNVERIFIED; SQ22/SQ24/SQ26 statuses corrected; GO stability claim corrected (no proven stable value); K1.2 marked DEAD/SCE OELF; K1 oracle RIP corrected to `T389+0x09`; P0/P1/P1.5/P3B/P4 tasks and neural-map nodes added.

Truth gate unchanged: kernel R/W NOT PROVEN; sandbox escape NOT PROVEN; full JB NOT PROVEN.
