# Angle F vs G — Triage Note & Concrete Research Steps

**Date:** 2026-12-01
**Target:** PS5 14.10 (Zen 2), FreeBSD r230171-derived syscall layer, WebKit FontFace UAF → R/W → SROP → controlled native call
**Status:** Research only — no test execution performed in this pass.
**Baseline incorporated:** LOGBOOK.md (Q8/Q12/R520/Q129–Q151), ANGLE_CE_NETWORK_SIDECHANNEL.md, GOT_CLASSIFICATION_REPORT.md, oracle.js / oracle_walki.js / walk0.html.

---

## 0. Why F and G, in context

The current exploit state (Q151):

- GOT[415] = sigreturn (GOT[374] = setcontext; libkernel cluster 374–389). `_exit` = GOT[416] NR=1.
- **SROP proven** (Q129: crash@0xDEAD0000; Q137: JSC frame header = 7 slots 0x00–0x37 overwritten, everything ≥+0x38 survives).
- **Q151 double-SROP** gives frame B @ `jscRdi` (fixed JSC CodeBlock addr, e.g. 0x10001c8230) with **full register control** (rdi/rsi/rdx/rcx/rax/rip/rsp), since JSC only clobbers the first frame's area.
- FreeBSD `RSYSCALL` stub (13 B): `mov r10,rcx` + `mov eax,NR` + `syscall` + `jb cerror` + `ret` → `syscall` @ T389+0x08, `jb cerror` @ +0x0A, `ret` @ +0x0C. `cerror` = errno store → return -1.
- Sandbox status: `close`(6) OK; `sigreturn`(417) OK; `mprotect`(74), `nanosleep`(240), `poll`(209) failed (~2 s crash). Ambiguity `done fast + crash@NULL` (allowed-instant vs no-op) documented; upgrades A–G in GOT_CLASSIFICATION_REPORT.md.

The parent session's **Angle F** = errno/TLS fingerprinting of the failed native call.
The parent session's **Angle G** = browser network-stack hijack (WebSocket/fetch/send attacker bytes to beacon).

---

## 1. Angle F — errno / TLS fingerprinting: concrete steps

### 1.1 TLS discovery method (how to get a controllable/known TLS base + where errno lives)

Facts established by prior research:

- FreeBSD x86-64 sigcontext carries the FS/GS bases at **ucontext+0x2F0 (`mc_fsbase`)** and **+0x2F8 (`mc_gsbase)`** — cross-validated against GDB `amd64fbsd_sc_reg_offset` and logbook Q8E/Q137 measurements.
- `sigreturn` (GOT[415]) / `setcontext` (GOT[374]) restore FS/GS base from the sigcontext → **sigreturn/setcontext doubles as the `arch_prctl(ARCH_SET_FS, …)`-equivalent** for our purposes (no separate arch_prctl stub needed).
- Q151 risk: stage-2 frame must set `mc_fsbase`/`mc_gsbase` explicitly; a zeroed base makes any TLS access in the `cerror` path fault.

Concrete F chain design:

1. **Frame A @ ES** (JSC frame): `mc_rip = T374`, `mc_rsp = saP+0x200`, validation fields (flags=0, cs=0x43, rflags=0x202, ss=0x3B, len=0x320, fpformat=0x10000), `mc_fsbase`/`mc_gsbase` = real value (read from ES+0x2F0/+0x2F8) or chosen fake.
2. **Frame B @ jscRdi** (fully controlled): `mc_fsbase = F`, `mc_gsbase = F` (F = page-aligned writable block we control, e.g. `jscRdi+0x800` / `saP+0x1000`; CodeBlock bytes 0x00–0x17 must be preserved); `mc_rax = <NR>`, `mc_rdi/rsi/rdx/r10 = <controlled bogus args>`, `mc_rip = T389+8`, `mc_rsp = <ret → frameC>`.
3. **Failing call** → kernel error → `jb cerror` → cerror stores errno (FS-relative → lands in fake block F or real thread TLS) → `ret` → return → frame C.
4. **Frame C** via proven ret-chain (`close→ret` pattern; or `pop rdi;ret` @ T389+0xB once gadget-verified): `mc_rip = <libc fn returning &errno / loading errno>` (GOT-located; symbol target: `__errno_location` per FreeBSD libc, or equivalent TLS-errno accessor), `mc_rsp = <ret → frameD>`.
5. **Frame D**: load the errno value → `RAX = errno` → write to beacon slot (`F:ERR=…`) or crash marker.

Read-path caveat: `__errno_location` returns `&errno`; obtaining the *value* needs a follow-up load frame (GOT-identified libc pointer→int entry, or fake-TLS-block scan). If the `pop rdi;ret` gadget at T389+0xB is wrong (ANGLE doc suspects `jb cerror` displacement), fall back to ret→setcontext-frame chaining (Q8K two-link bug shows second setcontext needs full mcontext copy incl. `uc_sigmask`).

### 1.2 Errno fingerprint table — candidate entries → expected errno (controlled bogus args)

| Target | GOT slot / NR | Bogus-arg probe | Expected errno | Fingerprint use |
|---|---|---|---|---|
| close | GOT[389] NR=6 | fd=999 (bad) | **EBADF = 9** | Baseline errno write (allowed entry) |
| write | ? (GOT §4 search) | fd=999 → EBADF 9; fd=3, buf=0x1000, len=9 → EFAULT 14 | EBADF / EFAULT | Distinguish write-vs-close behavior |
| socket | ? (GOT §4) | domain=999 → **EINVAL = 22** | EINVAL | Confirms socket entry + sandbox filter behavior |
| connect | ? (GOT §4) | fd=999 → EBADF 9; fd=3, sockaddr bogus → EINVAL/EFAULT | EBADF / EINVAL | connect vs socket discrimination |
| mprotect | ? (GOT §4) | addr=0x10000, len=5, prot=7 → allowed-or-EFAULT; addr bogus → EFAULT 14 / ENOMEM 12 | EFAULT / ENOMEM | Blocked-vs-allowed memory ops |
| munmap / mmap | ? (GOT §4) | addr bogus → EFAULT 14 / ENOMEM 12 | EFAULT / ENOMEM | |
| nanosleep | ? (GOT §4) | req=NULL → **EFAULT = 14**; req={5,0} → allowed/sleep | EFAULT | Sleep-vs-blocked discrimination |
| poll / clock_nanosleep / usleep | ? (GOT §4) | fds=NULL → EINVAL/EFAULT | EINVAL / EFAULT | |
| _exit | GOT[416] NR=1 | — | never returns | Skip (fatal) |

Expected errno set for F: **EBADF(9), EINVAL(22), EFAULT(14), EPERM(1), ENOSYS(38), ENOMEM(12)** — kernel-visible via cerror on bogus args.

### 1.3 F — open questions / blockers

- errno read-back is a **second unverified hop** (accessor → pointer → value).
- ret→frame linker unverified (`pop rdi;ret` @ T389+0xB conflict).
- Requires failing call per candidate → **~2 min/reboot, 41% trigger** each; one fingerprint per reboot.

---

## 2. Angle G — browser network-stack hijack: feasibility assessment

### 2.1 Feasibility: HIGH (JS-level), and effectively already proven

- The research infra already receives **normal JS beacons** (fetch/XHR) at `10.99.99.78:443` from the PS5 browser — i.e., the browser's own network stack sends attacker/beacon bytes routinely.
- Therefore the native `socket/connect/write` path is demonstrably reachable from the JS network stack; the open question was only whether an *exploit-triggered* write would land.

### 2.2 Minimal hijack design (JS WebSocket / fetch → beacon)

1. JS opens a WebSocket to `ws://10.99.99.78:443/wsprobe` (or `fetch()` POST with marker body) **before/around the trigger**; keepalive through the trigger.
2. At exploit time, send attacker-controlled bytes via `WebSocket.send()` / fetch body (e.g., marker `PS5G-NN`).
3. Server logs raw bytes; correlate timing with FIRE.

### 2.3 Required structure offsets / risk

- **Required offsets:** essentially **none** beyond JS API level (WebSocket object URL/send path; fetch body). Deep WebCore internals (ResourceHandle, CURL/CFNetwork state) are *not* needed for the minimal version and are **infeasible to reach from JS R/W alone** anyway.
- Risks: WS handshake support on server; keepalive lifecycle during trigger; false positives (use unique path/port); server-side logging.

---

## 3. F vs G — verdict

| Criterion | F (errno/TLS) | G (network hijack) |
|---|---|---|
| Information granularity | **High** — per-syscall errno fingerprint per candidate | **Low** — boolean/payload per reboot |
| Per-reboot cost | ~1 reboot per candidate (2 min, 41% trigger) | 1 reboot per marker batch |
| Unverified hops remaining | 2+ (errno write via cerror ✓ conceptually; read-back chain ✗; linker ✗) | 1 (server WS support / marker logging) |
| Risk | Medium (cerror TLS, frame chaining) | Low (JS-only, no new native primitives) |
| Actionability now | Low — read path not closed | **High — JS-only, nearly zero new machinery |

**Verdict:** **G gives more information per reboot right now** (immediate, unambiguous network-side signal, plus it de-risks the subsequent native `write` step and doubles as an exfil channel). **F is the higher-resolution instrument** but sits behind several unverified hops, so its information-per-reboot yield is currently speculative.

**Recommendation:** burn the next (precious) reboot on **G first** — plain JS WebSocket/fetch marker send during the trigger (possibly no SROP frames at all needed, just the live oracle context). If G fires → proceed to native write via Q151 chain (Variant B: `close(3)→socket→connect→write`); G has just de-risked that path. Reserve **F** for the post-G-positive phase, now with a concrete TLS-discovery method (sigcontext `mc_fsbase`/`mc_gsbase` as arch_prctl-equivalent) and the errno fingerprint table ready to slot into the chain.

---

## 4. Concrete next-action checklist (research only)

- [ ] G: add JS `WebSocket`/`fetch` marker send (`PS5G-*`) to walk0/or oracle page for next trigger; server raw-logging.
- [ ] F prep (no reboot needed): write frame-B designs for fake-FS-base errno probe; precompute errno table entries; verify `pop rdi;ret` @ T389+0xB independently.
- [ ] Compare: G signal = "network send OK?"; F signal = "which errno did entry X set?" — F ⊃ G in information, but G ⊃ F in readiness.

---

## 5. CRITICAL UPDATE — 2026-12-01 (from parent session): cerror-survives + controlled-NR confirmed; return-to-JS dead

**New facts:**
1. **cerror survives.** Failed syscalls now go through cerror, store errno, return -1, and the chain continues. fsbase = **0x100100071** (mapped heap) is valid → fake-TLS-base errno mechanism is live.
2. **Arbitrary syscall NR confirmed** — getpid (NR=20) via T389+8 (i.e., controlled-NR dispatch via SROP = the "G" capability from GOT_CLASSIFICATION_REPORT §4 upgrade list, now CONFIRMED).
3. **Double-SROP unlimited chaining** works.
4. **socket(NR=97) BLOCKED by MAC policy** → network beacon dead.
5. **Return-to-JS FAILED** (mc_rip=0 at ES+0xB0).
6. nanosleep no-op; Workers dead; sigreturn self-loop dies ~2s (external kill).

**Re-interpretation:**
- Angle F's premise is now **mechanically viable**: failing call → cerror → errno in TLS (fsbase-relative) → ret → next chained frame reads errno. No return-to-JS needed (native read suffices) — as you concluded.
- Remaining F engineering: read errno value into a register (accessor → pointer → load frame, or errno-as-next-arg side effect), then use for fingerprinting / side effect.

**Re-validated answers to F questions:**
1. Chain read: feasible via unlimited double-SROP chaining (failing frame → errno → ret → reader frame).
2. Errno offset from fsbase: not yet measured; fsbase=0x100100071 mapped → fake block model holds; offset fixed per FreeBSD TLS layout but must be determined empirically / via accessor.
3. Yes — errno value can be used as next syscall arg for a targeted side effect.
4. write(NR=4) on existing browser fd: residual exfil route, but socket MAC-blocked makes net path dubious.

**Revised verdict (F vs G) given critical update:**
- **Angle F upgraded → PRIMARY.** cerror-survives + unlimited chaining + TLS base valid = errno/TLS fingerprinting now architecturally unblocked; no return-to-JS required.
- **Angle G downgraded → NETWORK HIJACK SUB-ANGLE DEAD** (socket NR=97 MAC-blocked; JS-send impossible without return-to-JS). However, G's controlled-NR-dispatch core is now **CONFIRMED** (getpid NR=20).
- **Net revised verdict: F is now the recommended path forward**; the controlled-NR capability (formerly "G") gives per-NR black-box testing to complement errno fingerprinting.

**Updated execution order / checklist:**
- [x] cerror survives (fsbase 0x100100071 mapped).
- [ ] F: errno value read into register via chained frames.
- [ ] F: errno-as-arg / side-effect usage.
- [ ] F: write(NR=4) on existing browser fd (exfil) — residual.
- [ ] G: controlled-NR sweep (socket/connect/write/etc.) — absorbing G's old mission.
