# Notes for 14.00 R/W chain — bug fixes + useful kernel info

Target firmware: 14.00.

## Your two R/W bugs — both bootstrap-ordering issues, standard fixes

### BUG 1 — stale pipe reads / missing read fd
The pipe-R/W reads/writes through a corrupted `pipebuf`, but each op advances the pipe's internal indices (`cnt`/`in`/`out`), so the next op reads the wrong offset — that's the "second kread == first kread" symptom.

- **Reset the pipebuf state before every op**: rewrite `cnt=0`, `in=0`, `out=0` and re-set the data pointer via your arbitrary write, instead of assuming the pipe is drained.
- **Store both fds from `pipe()`**: read goes through `fds[0]`, write through `fds[1]`. `kread` needs the read fd that's currently being dropped.

### BUG 2 — `kernel_pipe_upgrade` circular dependency
The upgrade installs the pipebuf *using* `kwrite64`, but pre-upgrade the only write is the pipe itself → `KWRITE_NEEDS_PIPE`, so `krw_mode='pipe'` can never be set.

- You have the IPv6/pktopts **read** half but never implemented the **write** half.
- Implement an IPv6/pktopts-based `kwrite` (point a controlled `ip6po_*` option pointer at the target and let `setsockopt` write it — the write mirror of your pktopts kread overlap) and use that to install the pipebuf during the upgrade.
- The dependency is backwards: the upgrade must write with the **ipv6** backend, not the pipe backend.

## Useful info from my 14.22/14.00 kernel audit

### 1. Post-R/W escalation — flip cap bit 62
The PS5 system-capability gate is **bit 62 of `cred+0x60`** (the bit the capability-check function reads off the ucred). The WebKit/app cred has it clear — confirmed on-console. Once your write is stable, setting that bit on your process cred (plus the usual uid/authid forging) unlocks the whole privileged device + syscall surface that's EPERM-gated to unprivileged processes. Reliable target the moment `kwrite` works.

### 2. Second independent KASLR + canary leak — unprivileged, non-destructive, validated on a 14.00 console
`RTM_GET` on a `PF_ROUTE` socket over-reads the kernel stack (missing FreeBSD SA-26:05 fix). `route_output` loads `r15 = &__stack_chk_guard` (unslid `0xffffffff83b5c310`) right before the leaky out-copy, so:

- `slide = leaked_r15 − 0xffffffff83b5c310`
- `KERNEL_BASE = 0xffffffff80210000 + slide`
- the frame also exposes `__stack_chk_guard` itself (stable across boots)
- the guard RVA is firmware-stable 14.00↔14.22 — my per-boot slide came out exactly 64 KiB-aligned, which self-validates the anchor.

**Repro notes:**
- `socket(PF_ROUTE, SOCK_RAW, 0)`, set **`SO_USELOOPBACK`** (else `route_output` frees the reply instead of delivering it).
- Send `RTM_GET` with an oversized AF_INET6 sockaddr.
- The small-message reply is built in place, so the GATEWAY write clobbers an AUTHOR sockaddr placed right after DST — pad AUTHOR past the reply's write extent (~`0x1e0`) with a large `RTA_GENMASK` sockaddr so slot 6's `sa_len=0xff` survives to the copy.
- Leak target `rtsock_msg_buffer` (`0xffffffff80d09dd0` in 14.22); the canary sits in that frame's own guard slot, cross-checkable against the duplicate at `+0x20`.

Handy as a clean bootstrap or a sanity check if the pktopts leak is fiddly to stabilize.

### 3. Three 14.00 mitigation facts worth knowing
- **Clang forward-edge CFI is on** — any indirect-call/fptr hijack must land in the CFI jump-table or it panics. Plain vtable overwrite won't fly.
- **The per-CPU UMA magazine is randomized** (per-boot SHA-1-keyed CSPRNG, random-index pop) — deterministic heap reclaim is probabilistic by design. pktopts double-free usually sidesteps this, but watch any pipe/other grooming that assumes LIFO.
- **SMAP is off in the kernel-exec/ROP context** — kernel gadgets can touch userland buffers directly, which simplifies chaining.

## The trade worth making
You're on 14.00 with (soon) a working arbitrary R/W — which is exactly what I lack. I only have 13.60 and 14.22 kernels on disk, no 14.00. **A 14.00 kernel dump from your R/W would unblock a bunch of my findings** that need real 14.00 RVAs (two /dev/dce lifetime bugs, a /dev/hid OOB r/w, and more). If you can dump text + data once you're stable, that's the single highest-leverage thing we could swap.
