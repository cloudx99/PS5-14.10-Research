# PS5 14.10 WebKit FontFace UAF — Session Handoff (Q197b)
## 2026-12-01 ~00:00

### WHAT WE HAVE
- **Arbitrary R/W** in the renderer (rdr/rdV/RX for read, w6 for write)
- **Data exfil** via `navigator.sendBeacon(url, body)` — batched 8 entries per beacon to avoid GC crash
- **30+ second stable JS window** when NO SROP chain is triggered (Q195 breakthrough)
- **Single-syscall-per-boot**: fire SROP chain at end of session, page crashes ~2.5s later
- **~41% trigger rate** per boot

### WHAT WE MAPPED
- Full GOT: G0-G436 (~437 populated). Module A (0x80c6x), Module B (0x821bx), libkernel (0x83xxx)
- Libkernel stubs: G374=sigreturn(417), G389=close(6), G386-G388=unknown
- ExecState graph: es→VM*, es→E1, es→E2, es→jR, es→R40, es→E6
- VM object: 256 bytes of heap pointers (JSC subsystems)
- R40 (0x1000306a40): register frame with es, jR, 0x1000308e60, 0x1000306b28
- R40X (0x1000308e60): another scope frame, back-refs to R40, 0x1000306aa8, 0x1000306b90
- E1 (0x1000300118): heap descriptor, E1+0x60=0x1009ffc000 (mmap region)
- E6 (0x100018c480): register file descriptor, base=0x1000300000

### KEY FIXED ADDRESSES (cross-boot stable)
```
es          = 0x10003069F0    ExecState (register file)
jR          = 0x10001c8230    Interpreter
RFSP        = 0x1000306ad8    Register frame stack pointer
R40         = 0x1000306a40    Shared root (scope chain)
R40X        = 0x1000308e60    Second scope frame
E1          = 0x1000300118    Heap/memory descriptor
E6          = 0x100018c480    Register file descriptor
GO          = 0x10004f8d68    GlobalObject
gBase       = vt + 0x106000   GOT base (vt is ASLR'd per boot)
RegFile base= 0x1000300000    Start of register file (1MB region)
```

### SROP CHAIN MECHANICS
- **Trigger**: `w6(ne+0x28, t374); var za2=[]; za2.push(1);`
- **gate** = t389+8 (syscall;jb cerror;ret)  
- **gad** = t389+0xB (pop rdi;ret — unaligned in jb cerror)
- **frm(base,rdi,rsi,rdx,rax,rip,rsp)** writes SROP frame at `base`
- **lnk(base,next)** writes chain linker at `base`: [gad, next_frame, T374]
- **Chain linker flow**: syscall → ret → gad(pop_rdi;ret) → RDI=next_frame → T374(sigreturn) → next frame
- **cerror survives** (fsbase mapped), chain continues after failed syscalls
- **Dispatch RDI = `go` (0x10004f8d68)**, NOT `es`
- **Frames MUST be in register file area** (RFSP+0x400, RFSP+0x500 etc). Writing frames at jR+0x4000 corrupted live heap objects → crash before FIRING (Q196d).
- **fsb** must be set in every frame: `w6(base+0x2F0, fsb)` — read from es+0x2F0 at exploit setup

### CHAIN TEST RESULTS (Q196c → Q197b)
| Probe | Chain config | FIRING beacon? | FIRING→BOOT delay |
|-------|-------------|----------------|-------------------|
| Q196c | 1-frame getpid, RSP=0 | YES | 2.794s |
| Q196d | 2-frame getpid+nanosleep, frames at jR+0x4000 | NO (crash before fire) | n/a |
| Q196e | 2-frame getpid+nanosleep, frames at RFSP+0x400/0x500 | YES | 2.290s |
| Q197b | 2-frame getpid+exit(42), frames at RFSP+0x400/0x500 | YES | 2.498s |

**Conclusion**: all delays are ~2.3-2.8s. We CANNOT distinguish single-frame crash from two-frame chain via timing. The crash handler dominates. The chain linker may or may not work — timing is not the right instrument.

### DEAD ENDS (17 items)
1-4. All socket types blocked (IPv4 TCP/UDP, IPv6 UDP, IPv4 RAW)
5. nanosleep — no-op (reconfirmed Q196e: no timing change)
6. Web Workers — non-functional
7. Return-to-JS — ES mc_rip=0x0
8. Sigreturn self-loop — still dies ~2s
9. File writes to /tmp/ — unverifiable
10. mprotect PROT_EXEC — W^X blocks
11. write(1..5) — no effect
12. close(3) — no effect
13. .text is XOM — can't read code bytes
14. ELF scan backward from .text — crashes (unmapped pages)
15. fetch POST — "Load failed" (CORS/TLS)
16. XHR POST — silently fails (CORS/TLS)
17. Following ASLR'd heap pointers blindly — uncommitted pages crash renderer (Q197)

### WHAT TO TRY NEXT (priority order)

**1. Prove chain linker with a SIDE EFFECT, not timing.**
Timing can't distinguish 1-frame from 2-frame. Need an observable difference:
- **Option A**: Frame 1 = getpid, Frame 2 = write(3, marker_addr, 8). If fd 3 is the IPC socket and the chain linker works, the browser process receives garbage → might crash the BROWSER (not just the tab). User would see the entire browser close. That's distinguishable.
- **Option B**: Frame 1 = write a MARKER to a known heap address via w6 BEFORE firing. Frame 2 = overwrite that marker via a write syscall to the SAME address. On the next boot, read that address: if the marker is overwritten, Frame 2 ran. PROBLEM: heap reinitializes on restart.
- **Option C**: Frame 2 = fork(NR=2). If fork works, TWO processes crash. The browser might show a double-restart or different behavior.
- **Option D**: Build a VERY LONG chain (10+ getpid frames). Even if each is ~1μs, the cumulative difference might be measurable. But at 10μs total, still not measurable against 2.5s crash handler.

**2. Find the IPC fd without the chain.**
Use the R/W primitive to scan WebKit structures for the IPC socket fd:
- The fd is stored in IPC::Connection::m_socketDescriptor (a C++ int member)
- Path: WebProcess::singleton() → m_connection → m_socketDescriptor
- WebProcess singleton is a BSS global → need to find it
- Alternative: scan the data segment near GOT for heap pointers → follow to find Connection objects → look for small int fd values
- Or: scan 0x1000300000-0x1000400000 (register file, 1MB) for small integers that look like fd values in known structure layouts

**3. Capsicum mode check.**
If we could verify cap_getmode (NR≈517), we'd know if the sandbox is Capsicum. If YES, fork/socket are blocked. If NO, the blocks come from elsewhere and fork might work.
- Can't observe return value with current primitives

**4. Try shm_open (NR=482).**
POSIX shared memory persists across process deaths. If shm_open works inside the sandbox:
- Boot 1: shm_open("test", O_CREAT|O_RDWR, 0666) → creates named shm, returns fd
- Boot 2: shm_open("test", O_RDONLY, 0) → open existing → ftruncate → mmap → persistent R/W channel
- Needs 3+ syscalls per boot (shm_open, ftruncate, mmap) → needs proven chain linker first

**5. Try write(fd, addr, len) for fd=6..15.**
Extend the fd scan beyond 1-5 (already tested). One fd per boot. If any write hits the IPC socket, the browser process receives data → potentially observable effect.

### PROBE FILE
`D:\ps5-14.10-research\probes\phase13_webkit\walk0.html`
- Currently has Q197b deployed (line ~1217)
- R/W primitives at lines 357-385, 452
- Helper functions frm/lnk at lines ~1208-1216
- Key vars: gBase(389), ne(391-396), t389(402), t374(403), gate=t389+8, gad=t389+0xB

### BEACON SERVER
`D:\ps5-14.10-research\tools\browser_runner\serve.py` — HTTPS on 443
- POST handler at line 942, MAX_BODY_BYTES=64KB
- Must be manually restarted: `cd D:\ps5-14.10-research\tools\browser_runner; python serve.py`
- Current log: `beacon_logs\beacons_3006c7a0-ba2c-463a-9b45-8833adb3ecc9.log`

### OPERATIONAL NOTES
- PS5 at 10.99.99.73, PC at 10.99.99.78
- PS5 is NOT jailbroken — ps5upload tools DO NOT WORK
- PS5 reboot = user action (they do it, we don't trigger it)
- No BigInt on PS5 browser
- Trigger rate ~41% per boot
- NEVER write frames to the heap at jR+0x4000 — use register file area (RFSP+offset)
- NEVER follow ASLR'd heap pointers without first verifying readability on the same boot
- Batch 8 entries per sendBeacon body — 49+ individual beacons crashes via GC
- Progress block at end of every reply (boxed R-style)
