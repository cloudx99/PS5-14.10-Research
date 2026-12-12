# PS5 14.10 WebKit FontFace UAF — Session Handoff (Q198e)
## 2026-12-02 01:30

### SITUATION (UPDATED — Q198E_CONSENSUS.md rewrites everything)

**Q198-Q198d all used the WRONG ucontext layout.** A 7-agent panel found that the kernel docs
(`MCONTEXT_INSTALL_14_10.md`, `UCONTEXT_FAMILY_14_10.md`) already had the correct layout —
measured on this console with a positive control (probe 1228c created a live thread).

The mcontext starts at **user_ctx + 0x40**, not +0x10. Every field was at the wrong GO offset.
The magic must be **0x480** (not 0x320). RIP is at **GO+0xE0** (not +0xB0). rax is at **GO+0x88**
(not +0x48). Q198d's readbacks proved writes, not consumption — the kernel never got past gate 1.

**Q198e is deployed with the corrected 156c layout.** Oracle: ~17.5s = accepted, ~2.4s = rejected.

### WHAT WE TESTED AND ELIMINATED

| Probe | Syscall | mc_fpformat | mc_len | Result |
|-------|---------|-------------|--------|--------|
| Q198  | poll(209) | 0x10000 | 0x320 | 2.169s, no delay |
| Q198b | poll(209) | 0x10002 | 0x320 | CRASHED DURING WRITE (zeroed too many GO fields) |
| Q198c | poll(209) | 0x10002 | 0x320 | 2.452s / 2.127s, no delay |
| Q198d | nanosleep(240) | 0x10002 | 0x320 | 2.378s, no delay |

**Eliminated variables:**
- mc_fpformat: 0x10000 and 0x10002 both fail
- Syscall NR: poll(209) and nanosleep(240) both fail
- Syscall args: NULL fds vs valid timespec pointer — same result
- Garbage uc_sigmask: zeroing it crashes the renderer (Q198b), leaving it doesn't help (Q198/c/d)

### WHAT WE KNOW FOR CERTAIN

1. **RDI = GO (0x10004f8d68) during dispatch** — JSC NativeFunction ABI: first arg is JSGlobalObject*
2. **T374 is non-returning** — no POST beacon ever fires after `za2.push(1)`. Pre-Q198 tests (no GO clobber) also crashed in ~2.5s. T374 doesn't return.
3. **T374 is in libkernel** — same address range as T389 (close). Offset T374-T389 = -0x380 consistently.
4. **T415 is NOT in libkernel** — values 0x8059ef350 / 0x8164c3350 are in a completely different module. The old "GOT[415]=sigreturn" note is WRONG for this GOT layout.
5. **Readback always perfect** — rax, rip, rdi, fpformat all verify. The w6 writes to GO work.
6. **Page survives ~1.4s after GO clobber** — WRITTEN/RB/OK beacon at tick 3, crash at tick 5 (FIRING). The 13 fields we touch don't immediately kill JS, but the push dispatch does.
7. **GO+0xB0 (mc_rip) = 0x0 naturally** — from Q198 recon. If T374=setcontext, the natural GO always jumps to NULL.
8. **13 safe fields** — GO offsets 0x18, 0x20, 0x28, 0x48, 0xA0, 0xB0, 0xB8, 0xC0, 0xC8, 0xD0, 0xD8, 0xE0, 0x2F0 can be clobbered without killing the renderer before firing. Zeroing GO+0x00/0x08 (uc_sigmask area) KILLS the renderer immediately (Q198b).

### THE QUESTION: WHY DOES THE KERNEL REJECT?

FreeBSD's set_mcontext validates (in order):
1. **mc_len == sizeof(mcontext_t)** — FIRST CHECK. If wrong → EINVAL.
2. **mc_cs is a valid user code selector** (_ucodesel or _ucode32sel)
3. **mc_rflags passes EFL_SECURE** (privileged bits not set)
4. **mc_fpformat is valid** (NODEV or XMM)

We pass checks 3-4. The remaining suspects:

**Hypothesis A: mc_len ≠ 0x320 (MOST LIKELY)**
Sony's modified FreeBSD kernel may have a larger mcontext_t. Standard FreeBSD amd64 = 0x320 (800 bytes). Sony could have added fields for:
- Extended XSAVE state metadata
- Security context (sandbox state, capability mode info)
- Thread-local metadata
- Padding for cache alignment

If sizeof(mcontext_t) = 0x340, 0x380, 0x400, etc., our mc_len=0x320 fails the first check.

**Hypothesis B: mc_cs ≠ 0x43**
FreeBSD amd64 standard user CS = 0x43 = (8<<3)|3. Sony may have a different GDT layout. We have no way to read the CPU's CS register from JS. We could try common alternatives: 0x2B (another common value), 0x33 (Linux x86-64 user CS).

**Hypothesis C: Sony's kernel SIGKILLs instead of returning EINVAL**
As a security measure, Sony might kill the process on an invalid setcontext instead of returning an error. This would be indistinguishable from a successful setcontext that crashes at the restored RIP.

**Hypothesis D: T374 is NOT setcontext**
Despite being non-returning and in libkernel, T374 could be something like `thr_exit`, `_exit`, or another non-returning function. If it's `_exit(GO)`, the process terminates regardless of our frame.

### RECOMMENDED NEXT STEPS (priority order)

**1. mc_len sweep (Q198e series)**
Try mc_len values: 0x340, 0x380, 0x400, 0x440, 0x480, 0x500. Each needs a separate trigger. At 41% trigger rate, ~2–3 boots per value. Use nanosleep(15s) as the syscall.

If mc_len WORKS at some value N:
- sizeof(mcontext_t) = N on PS5
- Recalculate: if N > 0x320, fields between 0xE8 and 0x2F0 may be shifted
- mc_fsbase might be at offset 0x2F0 + (N - 0x320) instead of 0x2F0

**2. Dispatch return test (Q199)**
Verify the dispatch mechanism by using T389 (close) instead of T374:
```
w6(ne+0x28, t389);  // close, not setcontext
var za_test = [];
za_test.push(1);    // dispatch → close(GO) → EBADF → returns
bs('POST_T389');     // should this fire?
```
If POST_T389 fires: dispatch works, close returns. Then fire T374 — if no POST, T374 is confirmed non-returning.
RISK: close returns -1 to JSC as EncodedJSValue, JSC might crash interpreting it.

**3. GOT scan for other libkernel entries (Q200)**
Scan GOT[345-420] and beacon all values in the 0x8xxxxxxxx range (libkernel). Map the full set of imported libkernel functions. The number of entries and their spacing reveals the stub layout.

**4. mc_cs alternatives (Q201)**
Try mc_cs = 0x2B, mc_ss = 0x23. Then 0x33/0x2B (Linux-style).

**5. Identify T374 definitively**
If mc_len sweep fails, we need to know WHAT T374 is. Options:
- Scan for the syscall NR embedded in the stub: T374+0x01..+0x04 should be the 32-bit NR (little-endian). But .text is XOM.
- Find a leaked .text page: some JIT code might have a copy of libkernel stub bytes in a readable page.
- Use T374's return behavior as a fingerprint: setcontext with valid args = non-returning. exit = non-returning. thr_exit = non-returning. All look the same.

### KEY ADDRESSES (stable across boots)

```
GO          = 0x10004f8d68   GlobalObject — frame target
es          = 0x10003069F0   ExecState
RFSP        = 0x1000306ad8   Register frame stack pointer
jR          = 0x10001c8230   Interpreter
gBase       = vt + 0x106000  GOT base (vt ASLR'd)
ne          = found via butterfly scan (~0x100072c4a0)
RegFile     = 0x1000300000..0x1000620000 (1MB+)
```

### ASLR'd ADDRESSES (per-boot, from most recent trigger)

```
vt          = 0x8249cdb28
T389        = 0x830b82c10    close(6) stub
T374        = 0x830b82890    setcontext? stub (T389 - 0x380)
gate        = 0x830b82c18    T389+8 = syscall;jb;ret
gad         = 0x830b82c1b    T389+0xB = pop rdi;ret
T415        = 0x8164c3350    NOT libkernel — different module
fsb         = read from es+0x2F0 (renderer's thread fsbase)
```

### CHAIN MECHANICS

```
w6(ne+0x28, t374)     — redirect dispatch to T374
za2.push(1)           — trigger butterfly growth → dispatch
dispatch RDI = GO     — JSC NativeFunction ABI
T374(GO)              — setcontext reads ucontext from GO
                        IF kernel accepts:
                          restores regs from GO → jumps to mc_rip=gate
                          gate = syscall with rax=NR → kernel runs NR
                        IF kernel rejects:
                          returns EINVAL → cerror → returns -1
                          OR: SIGKILL (Sony security)
```

### FRAME LAYOUT AT GO (13 safe fields)

```
GO+0x18  mc_rdi      = syscall arg1 (fds ptr / timespec ptr)
GO+0x20  mc_rsi      = syscall arg2 (nfds / NULL)
GO+0x28  mc_rdx      = syscall arg3 (timeout)
GO+0x48  mc_rax      = syscall NR (209=poll, 240=nanosleep)
GO+0xA0  mc_flags    = 0
GO+0xB0  mc_rip      = gate (syscall;jb;ret)
GO+0xB8  mc_cs       = 0x43 (FreeBSD user CS — UNVERIFIED on PS5)
GO+0xC0  mc_rflags   = 0x202 (IF + reserved bit 1)
GO+0xC8  mc_rsp      = 0 (crashes after syscall returns)
GO+0xD0  mc_ss       = 0x3B (FreeBSD user SS — UNVERIFIED on PS5)
GO+0xD8  mc_len      = 0x320 (sizeof mcontext_t — SUSPECT)
GO+0xE0  mc_fpformat = 0x10002 (XMM)
GO+0x2F0 mc_fsbase   = renderer's thread fsbase
```

**UNSAFE fields (DO NOT ZERO):**
- GO+0x00, GO+0x08: uc_sigmask — zeroing kills prototype chain (Q198b proved)
- GO+0x30..0x98: register fields overlap live JSC GlobalObject pointers

### DEAD ENDS (updated from Q197B deliberation)

1-4. Socket types — garbage args (RDI=GO)
5. nanosleep — EFAULT (RDI=GO, pre-reframe) / doesn't delay (Q198d, post-reframe with valid timespec)
6. Web Workers — non-functional on PS5
7. Return-to-JS — es+0x08 = data, not code
8. Sigreturn self-loop — dies ~2s
9. File writes to /tmp/ — unverifiable
10. mprotect — garbage args
11. write(1..5) — write(GO,...) → EBADF
12. close(3) — close(GO) → EBADF
13. .text is XOM
14. ELF scan backward — crashes
15. fetch POST — CORS/TLS
16. XHR POST — CORS/TLS
17. Following ASLR'd heap pointers — crashes
18. mc_fpformat=0x10000 (NODEV) — Q198c eliminated
19. mc_fpformat=0x10002 (XMM) — Q198c/d, still no delay
20. poll(NULL,0,timeout) — Q198/c, doesn't delay (nfds=0 may short-circuit, OR kernel rejects frame)
21. nanosleep(valid_timespec) — Q198d, doesn't delay → kernel rejects ucontext, not the syscall
22. Zeroing uc_sigmask at GO+0x00/0x08 — kills renderer (Q198b)

### PROBE FILE

`D:\ps5-14.10-research\probes\phase13_webkit\walk0.html`
- Current: Q198d at lines ~1217-1275
- R/W primitives: lines 357-385, 452
- Helper frm/lnk: lines ~1208-1216
- Key vars: gBase, ne, t389, t374, go, gate, gad, fsb, es, jR

### BEACON SERVER

`D:\ps5-14.10-research\tools\browser_runner\serve.py` on port 443
Active log: `D:\ps5-14.10-research\tools\browser_runner\beacon_logs\beacons_3006c7a0-ba2c-463a-9b45-8833adb3ecc9.log`

### OPERATIONAL NOTES

- PS5 at 10.99.99.73, PC at 10.99.99.78
- PS5 is NOT jailbroken — ps5upload tools DO NOT WORK on 14.10
- PS5 reboot = user action (they do it, we don't trigger it)
- No BigInt on PS5 browser
- Trigger rate ~41% per boot
- Batch 8 entries per sendBeacon body
- Progress block at end of every reply
- NEVER follow ASLR'd heap pointers without readability check
- LOGBOOK.md has a massive backlog (Q154-Q198d unrecorded)
