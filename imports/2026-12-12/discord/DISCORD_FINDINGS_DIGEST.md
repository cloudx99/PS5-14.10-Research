# Discord Findings Digest (PS5 14.10 Research server)

Migrated to the community Discord server on 2026-12-12. This file mirrors what was posted,
so the server and this repo stay in sync.

Main research repo: https://github.com/cloudx99/PS5-14.10-Research

## Channel map

| Area | Channels |
|---|---|
| Start here | #welcome · #rules · #verify · #faq |
| Announcements | #announcements · #dossier-changelog |
| Research | #webkit-js · #kernel-exploitation · #payloads-and-probes · #logs-and-crashes · #tooling · #snippets · #symbols-signatures · #test-matrix |
| Findings | #writeups (forum) · #replication · #null-results |
| Collaboration | #open-questions · #code-review · #subagent-panels · #collab-requests · #reading-group |
| Resources | #resources · #community-resources · #glossary · #advisories · #vault |
| Hardware | #hardware-firmware · #hardware-lab · #other-consoles |
| Community | #introductions · #general · #off-topic · #media · #wins · #bot-commands · #feedback |
| Voice | Research VC · Lounge |
| Staff (private) | #mod-log · #appeals |

## Claim digest (posted to #writeups)

Truth gate: **kernel R/W NOT PROVEN · sandbox escape NOT PROVEN · full 14.10 jailbreak NOT PROVEN**.

### A. Userland primitives (WebKit)

- **A1 PROVEN** - FontFace UAF gives arbitrary userland R/W (`readQ`, `rdr`, `w6`, `wr6`). Userland only, not a kernel primitive.
- **A2 PARTIAL** - UAF trigger ~36-41% per boot; one UAF per reboot.
- **A3 PROVEN** - JSType morph drives native dispatch.
- **A4 PROVEN** - Fake ExecBase `m_function` overwrite dispatches to a chosen target (target semantics unknown).
- **A5 PARTIAL** - `GOT[388]` target returns `-1` as a JS number; identity unknown.
- **A6 PROVEN (constraint)** - libkernel `.text` is XOM; userland code reads fault.
- **A7 DEAD** - stub-byte readback from userland; needs an offline image.

### B. SROP / frame

- **B1 PARTIAL** - `T389` = `close`, NR 6, low12 `0xC10` (multi-boot; count discrepancy).
- **B2-B4 UNVERIFIED** - stub offsets and `stub(N) = T389 + (N-6)*16` are inference only.
- **B5 CONTESTED** - syscall instruction at `T389+0x08` vs `+0x09`.
- **B6 PARTIAL** - `T374` = `setcontext` (behavioral).
- **B7 PROVEN (write/readback)** - frame values written and read back; kernel acceptance UNVERIFIED.
- **B8 CONTESTED** - frame base `SA+0x10` vs `SA+0x40`; neither proven.
- **B9/B10 UNVERIFIED** - frame consumption; register install.
- **B11 PARTIAL** - single-shot SROP reaches kernel with one syscall (entry evidence only).
- **B12 DEAD** - poll timeout as frame-consumption oracle.
- **B13 BLOCKED** - crash RIP readback; no console crash log.

### C. Standing constraints

- **C1 PARTIAL** - C32: one sigreturn per thread.
- **C2 PARTIAL** - C33: no return-to-JS / errno oracle (scope contested).
- **C3 PARTIAL** - C36: ~2 s post-syscall crash with heap RSP.
- **C4 PROVEN (denied)** - `mprotect(PROT_EXEC)` denied.
- **C5 PROVEN (blocked)** - renderer sockets blocked; NetworkProcess owns sockets.
- **C6 DEAD** - JIT / W^X / RWX shellcode.
- **C7 DEAD** - 17+ kernel-pointer leak routes (AF_ROUTE remains the working one).
- **C8 PARTIAL** - base via fault-code oracle: estimate only.

### D. Kernel / jailbreak gates

- **D1/D2/D3 NOT PROVEN** - supervisor R/W, sandbox escape, full jailbreak.
- **D4 NONE KNOWN** - reachable 14.10 kernel defect.
- **D5 BLOCKED** - plaintext 14.10 kernel image. PUP is encrypted SLB2/SELF; extracted `kernel.bin` opaque (~8.0 bits/byte); only the 13.60 proxy dump is plaintext.
- **D6 PARTIAL** - AF_ROUTE RTM_GET leaked kernel text, stack/direct-map pointers, canary and stack guard on our unit; absolute base needs 14.10 RVAs.
- **D7 BLOCKED** - independent K4 validator.
- **D8 UNVERIFIED** - K2 syscall matrix.

### E. Quarantined leads

- **E1** `mmap477` QUARANTINED (user VA, not kernel pointer).
- **E2** `thr_create(430)` QUARANTINED (loader context; panics).
- **E3** `galberik` QUARANTINED (community bench only; our unit untested).
- **E4** `RTM_GET` PROVEN read-only info leak - **NOT kernel R/W**.
- **E5** AIO QUARANTINED/DEAD. **E6** Prolapse BLOCKED. **E7** Canvas UAF LEAD. **E8** Relapse DEAD.

### F. Overclaim traps (never cite as results)

- **F1** timing ~32 s. **F2** fast restart. **F3** FIRE/no-NOPE. **F4** matching RB readbacks. **F5** `-1`/`EFAULT`/`EPERM`/`ENOSYS`.

Oracle A is the only accepted success signal: a categorical external sink (pre-opened fd, host-visible file,
server-side readback) with a paired control run, benign negative control, known-dead-call control and
no-trigger control.

Source of truth for every row: `P0_CLAIM_REGISTRY.md`.
