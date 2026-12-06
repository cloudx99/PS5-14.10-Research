# Stage 3: Syscall

**Status: IN PROGRESS (v230+ — GOT cluster scan to find the real sigreturn)**

Find the real sigreturn GOT entry. GOT[374] was WRONG — it crashes on dispatch (not a standard syscall stub). Scanning the libkernel GOT cluster (GOT[?..389]) to identify entries by address pattern.

## Inputs

- Stage 2 output: overwrite InternalFunction+0x10 (dispatch) + +0x28 (m_globalObject → frame address)
- Known addresses: T389 (close, low12=0xC10), gBase = VT + 0x106000
- GOT[374] = T389 - 0x380 (low12=0x890) — NOT sigreturn, crashes on dispatch
- Libkernel cluster: GOT[?..389] (ends at 389, start TBD). GOT[390+] = different library (-757M offset)
- `../_shared/addresses.md`, `../_shared/constraints.md`

## Process

1. Write fake `ucontext_t` at a known GC heap address (0x10002c5900, Array's ExecutableBase)
2. Overwrite Array's +0x28 (m_globalObject) → frame address (so LLInt passes it in RDI)
3. Overwrite Array's +0x10 (dispatch) → G374 (sigreturn)
4. Call Array() → LLInt calls sigreturn(frame_addr) → kernel restores registers → execution at mc_rip

## FreeBSD amd64 ucontext_t / mcontext_t layout

ucontext_t: uc_sigmask (16 bytes) then uc_mcontext at uctx+0x10.

```
mctx off  uctx off  Field         Write value (v200)
+0x00     +0x10     mc_onstack    (leave)
+0x08     +0x18     mc_rdi        (leave — close gets garbage fd)
+0x10     +0x20     mc_rsi        (leave)
+0x18     +0x28     mc_rdx        (leave)
+0x20     +0x30     mc_rcx        (leave)
+0x28     +0x38     mc_r8         (leave)
+0x30     +0x40     mc_r9         (leave)
+0x38     +0x48     mc_rax        (leave)
+0x40     +0x50     mc_rbx        (leave)
+0x48     +0x58     mc_rbp        (leave)
+0x50     +0x60     mc_r10        (leave)
+0x58     +0x68     mc_r11        (leave)
+0x60     +0x70     mc_r12        (leave)
+0x68     +0x78     mc_r13        (leave)
+0x70     +0x80     mc_r14        (leave)
+0x78     +0x88     mc_r15        (leave)
+0x80     +0x90     mc_trapno+fs+gs (leave)
+0x88     +0x98     mc_addr       (leave)
+0x90     +0xA0     mc_flags      0 (no segment restore)
+0x98     +0xA8     mc_err        (leave)
+0xA0     +0xB0     mc_rip        v200: T389 (close); v201: T389+9 (raw syscall)
+0xA8     +0xB8     mc_cs         0x33 (FreeBSD user CS)
+0xB0     +0xC0     mc_rflags     0x202 (IF)
+0xB8     +0xC8     mc_rsp        F+0x200 (crash zone)
+0xC0     +0xD0     mc_ss         0x2B (FreeBSD user SS)
+0xC8     +0xD8     mc_len        0x320 (sizeof mcontext_t)
+0xD0     +0xE0     mc_fpformat   0x10000 (_MC_FPFMT_NODEV)
```

(Offsets based on standard FreeBSD 11/12 amd64 — PS5 Orbis may differ)

## Probe log

### v200 — SROP attempt (close via sigreturn)
- Frame at F=0x10002c5900, mc_rip=T389 (close entry), mc_rdi left at 0
- **Result**: SROP → crash (no DONE, no EINVAL)
- **AR changed**: 0x1000331e68 (was 0x100022de68 — GC heap layout varies between boots)
- **XR=0x0:0x0:0x0**: Frame memory zeroed before our writes (accessible but unused)
- **Analysis**: sigreturn did NOT return EINVAL → mc_len=0x320 passed the kernel check. Crash is consistent with sigreturn succeeding (close(0) ran, ret to 0 → segfault) or hard rejection (SIGSYS). Cannot distinguish from beacons alone.
- T389 corpus: 0x80bb8ac10 (low12=0xC10 ✓, obs #90)

### v217 — Dispatch proof (close via redirected InternalFunction)
- Write T389 to Array's +0x10 (dispatch), leave m_globalObject original
- close(huge_fd) → EBADF → returns -1 → exception check passes → **DONE ✓**
- **KEY**: proves dispatch redirection works; v214 "OOM" was LLInt exception check dereferencing m_globalObject=2

### v219-v220 — Full SROP attempt
- v219: frame at F, rdr(F,232) — SROP beacon fired, no DONE, page reload
- v220: split frame (2 windows ≤192) — identical result, TypedArray cap NOT the issue
- Conclusion: either sigreturn succeeded with garbage frame, or G374 is not sigreturn

### v221-v224 — GOT[374] callability investigation
- v221: dispatch=G374, m_globalObject=original → crash (no DONE)
- v222: read GOT[389] and GOT[374] → D=896 (0x380), address IS correct
- v223: mc_len at JSGlobalObject+0xD8 = 68721761576 ≠ 0x320 → sigreturn would return EINVAL, not crash
- v224: retest with try/catch → still crashes. **GOT[374] is NOT sigreturn.**
- GOT[374] low12=0x890, below stub_base 0xBB0 → likely a wrapper function, not a raw syscall stub

### v225b-v229 — GOT structure investigation
- v225b: GOT[0] at gBase = code pointer (0x813954E10 range). NOT .dynamic.
- v226c: reading FROM GOT[0]'s value → OOM (XOM fault). Confirms code address.
- v227: GOT[-3..-1,0] all at 0x813xxxxxxx — different library from close (0x808xxxxxxx)
- v229: GOT[390..392] = T389 - 757M — different library. **Cluster ends at GOT[389].**
- v230: scanning GOT[370,373,376,379] relative to T389 to find cluster start

## Outputs

- Controlled register state after sigreturn
- Proof: data from write() syscall arriving at beacon server
- Reusable SROP template for arbitrary syscalls

## Check

- Beacon server log shows "SROP" arriving as raw data on a TCP connection
- Or: execution continues (no crash) at the controlled rip
- Can chain multiple syscalls via repeated sigreturn
