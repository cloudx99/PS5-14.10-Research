# PS5 14.10 WebKit FontFace UAF — Session Handoff (Q198)
## 2026-12-02

### THE REFRAME (from Q197B_DELIBERATION.md — 7-agent consensus)

**All 17 "dead ends" executed with garbage arguments.**
Dispatch RDI = GO (0x10004f8d68). The syscall at T374 (sigreturn/setcontext) reads its ucontext from RDI = GO. Our frames at RFSP were never read.

- `write(1..5)` was actually `write(GO, ...)` → EBADF
- `nanosleep` → EFAULT (rdi=GO, not a valid timespec pointer)
- `socket(GO, ...)` → EAFNOSUPPORT
- `close(GO)` → EBADF
- `mprotect(GO, ...)` → garbage args

**The sandbox conclusion is unsupported.** Zero argument-taking syscalls were tested with valid arguments.

### WHAT Q198 DOES

**Phase 0 (ticks 2-9): Pure recon, no chain**
- Dumps GO+0x00..+0x78 (the ACTUAL ucontext the syscall reads — GlobalObject's internal fields interpreted as sigcontext)
- Dumps GO+0xA0..+0xE0 (mc_flags, mc_rip, mc_cs, mc_rflags, mc_rsp, mc_ss, mc_len, mc_fpformat)
- Dumps GO+0x2F0..+0x2F8 (mc_fsbase, mc_gsbase)
- Dumps es+0x00..+0x58 (JSC CallFrame — returnPC at es+0x08)
- Beacons T374-T389 offset, gate, go, fsb

**Phase 1 (tick 12): Write SROP frame at GO**
- Writes: mc_rdi=0, mc_rsi=0, mc_rdx=10000, mc_rax=209(poll), mc_flags=0, mc_rip=gate, mc_cs=0x43, mc_rflags=0x202, mc_rsp=0, mc_ss=0x3B, mc_len=0x320, mc_fpformat=0x10000, mc_fsbase=fsb
- Reads back mc_rax and mc_rip to verify write succeeded
- If readback fails → aborts (phase=9)

**Phase 2 (tick 14): Fire**
- `w6(ne+0x28, t374)` → set dispatch to T374
- `za2.push(1)` → trigger dispatch → T374 → setcontext(GO) → restores our frame → jumps to gate with rax=209 → `syscall` → poll(NULL, 0, 10000) sleeps 10s → `ret` from rsp=0 → crash

**Oracle: FIRING → BOOT delay**
- **~12.5s** → poll(10s) worked → THE REFRAME IS CONFIRMED → all dead ends were garbage args → multi-syscall plans unblock
- **~2.5s** → either GO clobber broke JS before dispatch, or T374 is not setcontext/sigreturn
- **POST_PUSH arrives** → dispatch didn't redirect (GO clobber broke prototype chain)
- **ALIVE16+** → chain didn't fire or poll blocked indefinitely

### RISK
Writing 13 fields at GO clobbers the JSC GlobalObject. `za2.push(1)` might crash from the corrupted prototype chain before reaching the dispatch at ne+0x28. If this happens, we'd see `Q198:EX14:TypeError` or a ~2.5s crash with no POST_PUSH.

Mitigation: za2 is created BEFORE the GO clobber. The push dispatch path through ne+0x28 may not need GO.

### KEY FIXED ADDRESSES
```
es          = 0x10003069F0    ExecState (register file)
jR          = 0x10001c8230    Interpreter
RFSP        = 0x1000306ad8    Register frame stack pointer
GO          = 0x10004f8d68    GlobalObject — THIS IS WHERE THE FRAME MUST BE
gBase       = vt + 0x106000   GOT base (vt ASLR'd per boot)
RegFile base= 0x1000300000    1MB region
```

### CHAIN MECHANICS (corrected understanding)
1. `w6(ne+0x28, t374)` — set dispatch to T374 (setcontext/sigreturn stub)
2. `za2.push(1)` — push dispatch calls through ne+0x28 → jumps to T374
3. T374 stub: `mov eax, NR; mov r10, rcx; syscall` — executes syscall with RDI = GO
4. Syscall (sigreturn/setcontext) restores registers from ucontext at GO
5. Restored state: RIP=mc_rip, RSP=mc_rsp, RAX=mc_rax, RDI=mc_rdi, etc.
6. Execution continues at mc_rip (=gate = t389+8 = `syscall;jb cerror;ret`)
7. The second syscall uses RAX from the restored frame (=209=poll) and RDI/RSI/RDX from the frame

**Previous frames at RFSP were never read.** The syscall always read from GO.

### WHAT COMES NEXT (contingent on Q198 results)

**If ~12.5s (poll works):**
- The reframe is confirmed. Build 2-frame chain at GO: frame1 at GO does poll, chain linker at mc_rsp points to frame2 at RFSP+0x400
- Try socket, sendto, write with VALID arguments
- thr_new(455) for multi-syscall from one boot

**If ~2.5s (same as before):**
- GO clobber broke JS: try writing fewer fields, or use a different trigger path
- OR T374 is not setcontext/sigreturn: analyze the recon data from Phase 0 to understand what GO naturally contains
- If GO's natural mc_rip is 0 or garbage: confirms the ~2.5s crash is from invalid register restore, not sandbox

**If POST_PUSH arrives:**
- GO clobber broke the push dispatch. Need a trigger that doesn't go through the global prototype chain. Try: setTimeout callback, or a pre-cached function reference.

### PROBE FILE
`D:\ps5-14.10-research\probes\phase13_webkit\walk0.html`
- Q198 at lines 1217-1290
- R/W primitives at lines 357-385, 452
- Helper functions frm/lnk at lines ~1208-1216
- Key vars: gBase(389), ne(391-396), t389(402), t374(403), go(439), gate=t389+8, gad=t389+0xB

### BEACON SERVER
`D:\ps5-14.10-research\tools\browser_runner\serve.py` — HTTPS on 443
- POST handler at line 942, MAX_BODY_BYTES=64KB
- Must be manually restarted: `cd D:\ps5-14.10-research\tools\browser_runner; python serve.py`

### OPERATIONAL NOTES
- PS5 at 10.99.99.73, PC at 10.99.99.78
- PS5 is NOT jailbroken — ps5upload tools DO NOT WORK
- PS5 reboot = user action
- No BigInt on PS5 browser
- Trigger rate ~41% per boot
- NEVER follow ASLR'd heap pointers without readability check
- Batch 8 entries per sendBeacon body
- Progress block at end of every reply
