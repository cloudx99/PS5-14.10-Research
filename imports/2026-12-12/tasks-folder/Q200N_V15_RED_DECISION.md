# Q200N v15 — RED: frame fire did not sleep

**Date:** 2026-12-02 06:26  
**Result:** RED — FIRING→BOOT = 2.49s (expected 17.5s for GREEN)

---

## What happened

v15 wrote the full 156c mcontext at GO+0x40, fired `za2.push(1)` through T374 (T389-0x380). The process crashed in ~2.5s. No `T4:ALIVE` beacon — the push dispatch never returned.

### Beacon timeline

```
06:26:45.285  Q200N:PRE,t389=0x8063fec10
06:26:46.001  Q200N:T1=OK,gB=0x837f43b28,go=0x10004fe868
06:26:46.703  Q200N:T2:m108=0x1000739140,r6=0x0,r7=0x0      ← canary OK
06:26:47.400  Q200N:T3:FIRING,t374=0x8063fe890,rip=0x8063fec18
06:26:49.892  BOOT                                            ← 2.49s = RED
```

### What the canary tells us

- `GO+0x108` readable, contained 0x1000739140 (a live JSC heap pointer — the slot we overwrite with 0x480)
- `RFSP+0x600` readable, was 0x0 — mapped writable memory (zero-filled)
- `RFSP+0x700` readable, was 0x0 — mapped writable memory (zero-filled)

All three addresses are live. The frame write should have succeeded.

---

## Why RED? Three hypotheses

### H1: T374 is NOT sigreturn (most likely, ~70%)

T374 was classified as "exit-like" in prior probes. If it's `_exit(NR 1)` or `thr_exit(NR 431)` or `abort()`, it kills the process without ever reading the mcontext at GO+0x40. The 2.49s is the standard crash→reboot time.

**Evidence for:** All 11 K-stubs tested; none was positively identified as sigreturn. T374's "exit-like" behavior is exactly what _exit does. The process crashed the same way as the prior control tests with T374.

**Evidence against:** 1228c probe in a prior session reportedly created a live thread (TID 0x18E3D) using this exact layout and trigger. If T374 were just _exit, that couldn't have happened.

### H2: sigreturn worked but nanosleep(240) returned immediately (~15%)

NR240 has the Q8L "blocked" caveat. If the PS5 kernel blocks nanosleep in Capsicum sandbox mode, the syscall returns ENOSYS or ECAPMODE immediately. Then:
- `jb cerror` jumps to cerror (carry set on error)
- cerror returns -1 to `ret`
- `ret` pops [rsp] = [RFSP+0x600] = 0x0
- CPU jumps to address 0x0 → crash

Total time: ~0ms for the syscall, then immediate crash. Indistinguishable from H1 on timing alone.

**Test:** Use NR 209 (poll) with `rdx=10000` (10s timeout) instead. Or NR 20 (getpid) which should always succeed — zero delay, but the return falls to the same rsp=RFSP+0x600 crash. So this test can only distinguish "frame loaded" from "frame not loaded" if we put a valid return address at [RFSP+0x600].

### H3: mcontext gate failed (~15%)

The kernel rejected the frame because a gate field was wrong. Possible issues:
- GO+0x40 is NOT where the kernel expects the mcontext (maybe the ucontext_t layout differs from our assumption)
- The magic/flags/type values are at wrong offsets within the mcontext
- Some unwritten field (above GO+0x120) contains garbage that fails a check we don't know about

**Test:** Try thr_new (NR 455) which takes a `thr_param` struct (different layout from ucontext_t). Or try writing to a wider range.

---

## What to do next — your call

| Option | What it does | Boots | What it proves |
|--------|-------------|-------|----------------|
| **A. Identify T374** | Read GOT[374] value, subtract from T389, compare offset to known libkernel stub table. Or: set rax=NR in the mcontext and rip=T374+0x05 (hit the syscall inside T374) to see if T374 IS a syscall stub at all. | 1 | Whether T374 is a syscall stub and which NR it uses |
| **B. Try T422 (setcontext)** | Compute T422 = T389 + (422-6)*0x10 if stubs are 16-byte-aligned. Fire through it instead of T374. | 1 | Whether the computed address is a valid setcontext entry |
| **C. Direct syscall via rip=T389+5** | Don't use T374 at all. Set rax=417 (sigreturn) in a CPU register BEFORE the push dispatch, then rip=T389+5 (the `syscall` instruction). Problem: we can't control rax before the dispatch. | — | Requires a ROP chain or gadget — multi-boot |
| **D. Stack-pivot sigreturn** | Write a ROP chain at RFSP+0x600: `[pop_rax_ret] [417] [T389+5]`. Set rsp=RFSP+0x600 somewhere. Need to find `pop rax; ret` gadget. | 2+ | Full sigreturn without needing T374's identity |
| **E. Use thr_new (NR 455)** | thr_new takes `struct thr_param` (different from ucontext_t). Write a thr_param at a known address with the new thread's entry point and stack. The new thread runs our code. | 1-2 | Thread creation without sigreturn |
| **F. GOT brute-force for sigreturn** | The GOT has 2843 entries. Scan for a stub at T389 + (417-6)*0x10 by checking if that address appears in any GOT slot. If not, sigreturn isn't imported. | 1 | Whether sigreturn is in the GOT at all |
| **G. Abandon T374, use T389 directly** | close(NR 6) is the only positively identified stub. The push dispatch calls close() with rdi=GO. close(GO) closes file descriptor GO (a huge number, probably EBADF). After close returns, the process crashes from corrupted GO. This tells us nothing new. | — | Dead end |

### My recommendation

**Option A first** (1 boot): send T374's raw offset from T389 as a beacon and check if `0x380 / 0x10 = 56` stubs before close. If stubs ARE 16-byte-aligned, NR for T374 = 6 - 56 = negative — that means T374 is BEFORE the syscall table (a wrapper or thunk, not a raw stub).

**Then option B** (1 boot): compute the sigreturn stub address as `T389 + (417-6) * 0x10 = T389 + 0x1990`. Write this as the dispatch target instead of T374. If the stubs are really 16-byte-aligned, this hits sigreturn directly.

If B gives GREEN, we have register control. If RED, fall back to **D** (ROP chain).

---

## Standing data for next probe

```
RFSP        = 0x1000306ad8
RFSP+0x600  = 0x10003070d8  (readable, was 0x0)
RFSP+0x700  = 0x10003071d8  (readable, was 0x0)
T389        = varies (0x8063fec10 this boot)
T374        = T389 - 0x380
GO          = varies (0x10004fe868 this boot)
ne          = 0x10007344a0 (fixed)
Trigger     = ~41% (PL / boot)
```

```
┌──────────────────────────────────────────────────────┐
│  R200N v15 — RED                                     │
│  FIRING→BOOT = 2.49s, no T4:ALIVE                    │
│  Canary OK: GO+0x108, RFSP+0x600, RFSP+0x700 live    │
│  T374 identity UNKNOWN — likely not sigreturn         │
│  Waiting for direction: A/B/C/D/E/F/G                 │
└──────────────────────────────────────────────────────┘
```
