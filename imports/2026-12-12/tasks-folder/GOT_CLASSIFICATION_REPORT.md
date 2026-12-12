# PS5 14.10 — GOT Entry Classification: Decision Tree & Matrix

**Research only — no test execution.** Target: PS5 14.10 (Zen 2), WebKit FontFace UAF → arbitrary R/W (rdr/w6) → SROP via `setcontext` (GOT[374]) → controlled `rdi/rsi/rdx` + `rax` at `syscall` stub `T389+0x08` (kernel validates `rax`). `pop rdi; ret` at `T389+0xB`. ~2033 callable GOT entries; libkernel cluster `[203-204,291-292,345-347,375-384,390-426]`. XOM everywhere; no BigInt; `w6` = 6 bytes + 2 zero bytes. Beacon `10.99.99.78:443`; PS5 `10.99.99.73`; trigger ~41%; ~2 min/reboot (each trigger is precious).

**Base observations (logbook):** only `done` (crash/exit) or `stall` (hang). This report refines those into five buckets and maps them to hypotheses about the called GOT entry.

**Confirmed FreeBSD x86-64 syscall numbers** (sys/sys/syscall.h, syscalls.master): `_exit`=1, `read`=3, `write`=4, `close`=6, `mprotect`=74, `munmap`=73, `poll`=209, `nanosleep`=240, `clock_nanosleep`=244, `socket`=97, `connect`=98, `mmap`=477. Args passed in `rdi/rsi/rdx` (4th arg → `r10`). Libkernel stub: `mov eax,NR` (5 B) + `syscall` at `+0x05`; no `mov r10,rcx` for ≤3-arg calls.

---

## 0. Observation model (the five buckets)

| Bucket | Meaning (FIRE→BOOT / beacon) | Typical cause |
|--------|------------------------------|---------------|
| `done` fast | Crash/exit in ~2 s | Instant syscall blocked (SIGSYS), fatal/abort, or function returned → popped NULL → crash@0x0 |
| `done` slow | Crash/exit after >~5 s | Timed wait completed (short nanosleep/poll) then crash |
| `stall` short | Hang < watchdog, then crash/reboot | Brief blocking I/O or short connect timeout |
| `stall` long | Hang until watchdog reboot | Indefinite block: long nanosleep, connect to dead address, read with no timeout |
| `delay` at beacon | Beacon arrives late / carries data | Network side effect: `write()`/`connect()` to our beacon reached the server |

**Crash-address tell (decisive, record every time):**
- `crash@NULL (0x0)` → function **returned**, popped NULL return addr → **ALLOWED** instant syscall or **NO-OP**.
- `crash@fault/SIGSYS` → kernel killed mid-syscall → **BLOCKED** syscall or **FATAL/ABORT**.
- `crash@controlled/marker` → SROP chain continued past the call.

**Core ambiguity (logbook Q8I/Q8L):** `done` fast is shared by *allowed-then-return* and *blocked-kill* — timing alone cannot distinguish. Must use crash address + differential args + observability upgrades.

---

## 1. Classification matrix: category × outcome bucket

Category | Syscall (NR) | Distinguishing arg pattern | done fast | done slow | stall short | stall long | delay@beacon | Crash tell
---|---|---|---|---|---|---|---|---
**sleep** | `nanosleep` 240, `poll` 209 (timed), `clock_nanosleep` 244, `usleep`→240 | `rdi` = valid `timespec*` `{tv_sec,0}` to stall; `rdi`=0/NULL → `EFAULT` fast; `poll(fds=NULL,nfds=0,timeout=0)` returns 0 fast | ✅ invalid ptr / poll(0) → `EFAULT`, crash@NULL | ✅ short sleep completed then crash | ⚪ short timeout | ✅ long nanosleep → watchdog | ❌ none | crash@NULL (returned -1 or after sleep)
**read / blocking IO** | `read` 3 | `rdi` = fd. Valid socket fd, no data → stall; `rdi`=0 (stdin, no tty) or 5e6 → `EBADF` fast | ✅ invalid fd → `EBADF`, crash@NULL | ❌ | ✅ valid fd, brief block | ✅ valid fd, no timeout / read forever | ❌ | crash@NULL (returned -1 or bytes)
**socket / connect** | `socket` 97, `connect` 98 | `socket(2,1,0)` always returns fd fast → done fast. `connect` to live port → fast; to dead/blackhole → stall long (timeout) | ✅ `socket()` any args; `connect` to live port | ❌ | ⚪ short connect timeout | ✅ `connect` to unreachable address | ✅ `connect`+`write` to beacon | crash@NULL (returned fd/0)
**mprotect / memory** | `mprotect` 74, `munmap` 73, `mmap` 477 | `rdi` = addr. Allowed → returns 0 fast, crash@NULL. Blocked → SIGSYS fast, crash@fault. **TIMING IDENTICAL** → must read crash addr | ✅ both allowed-return & blocked-kill (AMBIGUOUS) | ❌ | ❌ | ❌ | ❌ | crash@NULL=ALLOWED; crash@fault/SIGSYS=BLOCKED
**fatal / abort** | `_exit` 1, `abort`, `kill`, `exit` | Arg-insensitive: dies fast regardless of `rdi`; never returns | ✅ always ~2 s, ignores args | ❌ | ❌ | ❌ | ❌ | crash@fault (killed), never crash@NULL
**no-op** | returns immediately, harmless | Any args → returns fast, pops NULL → crash@NULL. Truly indistinguishable from allowed instant syscall by timing/args alone | ✅ any args → crash@NULL | ❌ | ❌ | ❌ | ❌ | crash@NULL (same as allowed syscall) — needs side effect

**Key:** ✅ = expected for this category | ⚪ = possible | ❌ = not expected | AMBIGUOUS = needs observability upgrade.

**Most confusable pairs:**
- `done` fast + crash@NULL: no-op vs allowed-instant-syscall (`socket()`, `mprotect`-allowed) → **indistinguishable** without side effect (upgrade A/F/G).
- `done` fast + crash@fault: blocked syscall vs fatal/abort → distinguished by arg-sensitivity (fatal ignores args; blocked syscall may return errno for some args).
- `stall` long: sleep (long `nanosleep`) vs connect-to-dead vs read-no-timeout → distinguished by whether network delay@beacon appears (connect+write) and by arg type (timespec ptr vs fd vs sockaddr).

---

## 2. Flowchart: next test for ONE unknown entry, ONE reboot

```
┌─────────────────────────────────────────────────────────────────────┐
│  START: single unknown GOT entry E  |  ONE reboot (one trigger ~41%) │
└─────────────────────────────────────────────────────────────────────┘
                              │
                              ▼
        ┌──────────────────────────────────────────────────────┐
        │  SINGLE SHOT — dispatch E via SROP/setcontext        │
        │  rax=NR(E)   rdi=0   rsi=0   rdx=0                   │
        │  write crash-marker (0xDEAD0001) at return slot      │   ← F
        │  record: T0=FIRE, FIRE→BOOT gap, crash RIP, beacon   │
        └──────────────────────────────────────────────────────┘
                              │
                              ▼
              ┌───────────────┴───────────────┐
              │     Observe outcome bucket    │
              └───────────────┴───────────────┘
           ┌─────────┐ ┌─────────┐ ┌──────────┐ ┌──────────┐ ┌────────────┐
           │done fast│ │done slow│ │stall short│ │stall long│ │delay@beacon│
           └────┬────┘ └────┬────┘ └─────┬────┘ └─────┬────┘ └──────┬─────┘
                │           │           │           │           │
          crash RIP?   gap≈dur?   <watchdog   watchdog   data@beacon?
                │           │   reboot?     reboot?     arrived?
                ▼           ▼           │           │           ▼
        ┌─────────┐   ┌──────┐          │           │   ┌───────────┐
        │@NULL?   │   │ SLEEP│          │           │   │ SOCKET/   │
        │@fault?  │   │ done │          │           │   │ connect+  │
        └────┬────┘   │ slow │          │           │   │ write     │
             │        └──────┘          │           │   └──────┬────┘
             │        short sleep       ▼           ▼           │
             │        completed          BLOCKING IO   SLEEP/   │
             │        nanosleep        (read valid fd)  CONNECT │
             │                           stall short          stall│
             │                           │                       long│
             └──────────┬───────────────┘                       │
                        │                                        │
                        ▼                                        ▼
              AMBIGUOUS ZONE: done fast + crash@NULL              Conclude:
              {no-op  vs  allowed-instant-syscall}                 SOCKET category confirmed
              {done fast + crash@fault} {blocked-syscall vs fatal} (write() to beacon works)
                        │                                        │
          ┌─────────────┴─────────────┐                           │
          ▼                           ▼                           ▼
  Spend NEXT reboot on            Record hypothesis. Apply    Apply upgrade A
  differential triple             observability upgrade B/F/G   (beacon data =
  (rdi = 0 / 5e6 / ptr)           to split allowed vs blocked.  write() allowed)
  → Section 3                     (crash@NULL=allowed, @fault=blocked)
```

**One-shot design note:** Baseline `rdi=0` is the cheapest single discriminator — fd-taking calls return `EBADF` fast, pointer-taking calls fault fast, sleep with NULL ptr faults fast. Almost everything lands in `done fast`, so the **crash RIP** and **beacon delay** are the real information carriers from this single shot. If the bucket is ambiguous after one reboot, burn the next (expensive, ~2 min, 41% trigger) on the differential triple in Section 3 rather than guessing.

---

## 3. Differential testing: rdi = 0 vs 5000000 vs pointer — 2–3 triggers

Same unknown entry `E`, three triggers (one per reboot if needed; combine on one reboot only if you can chain setcontext calls — currently unproven beyond single-link, so assume one trigger per reboot):

- **T1** `rdi = 0`            (NULL fd / NULL pointer)
- **T2** `rdi = 5000000`      (clearly invalid fd, clearly invalid address, not NULL)
- **T3** `rdi = valid pointer` (valid `timespec*` for sleep, valid fd for read, valid `sockaddr*` for connect)

Read **(outcome bucket, crash RIP)** per trigger:

| T1 (rdi=0) | T2 (rdi=5e6) | T3 (rdi=ptr) | Classification | Confidence | Notes |
|---|---|---|---|---|---|
| fast@NULL | fast@NULL | fast@NULL | **no-op** or **allowed instant syscall** (returns regardless of arg) | Low | Truly indistinguishable by timing/args — needs upgrade A/F/G |
| fast@NULL | fast@NULL | fast@fault | **blocked syscall** (SIGSYS on bad/valid addr) | Medium | Arg-dependent kill; mprotect/munmap with bad addr |
| fast@fault | fast@fault | fast@fault | **fatal / abort** (arg-insensitive kill) | High | Never returns; never crash@NULL |
| fast@NULL | fast@NULL | **stall** | **blocking IO** (read valid fd) or **sleep** (valid timespec) | High | Distinguish: ptr=timespec→sleep; ptr=fd→read |
| fast@NULL | fast@NULL | **delay@beacon** | **write()** to socket (ptr=msg buffer) | High | Network side effect = confirmed write category |
| fast@NULL | fast@NULL | fast@NULL, but T3 crash@NULL vs T3 crash@fault differs | **mprotect allowed vs blocked** (valid addr) | Medium | crash@NULL=allowed, crash@fault=blocked (upgrade B) |
| stall | stall | stall | **arg-insensitive indefinite block** (unusual; stub hangs pre-syscall) | Low | Investigate stub, not syscall |

**How to classify in 2–3 triggers (decision path):**

```
Start: fire T1 (rdi=0)
│
├─ T1 = stall or delay@beacon  → category already strongly indicated (blocking IO / write).
│                                 Fire T3 (ptr) to confirm sleep vs read vs write. Done in 2 triggers.
│
└─ T1 = done fast
    ├─ Fire T2 (rdi=5e6)
    │   ├─ T2 = stall/delay → ptr-dependent block; fire T3 to pin sleep vs read vs connect.
    │   └─ T2 = done fast
    │       ├─ Fire T3 (ptr)
    │       │   ├─ T3 = stall/delay → blocking IO / sleep / write (by ptr type & beacon)
    │       │   ├─ T3 = fast@fault  → blocked syscall (e.g. mprotect bad addr) — fire once more with valid addr to confirm allowed vs blocked via crash RIP
    │       │   └─ T3 = fast@NULL   → no-op or allowed instant syscall → AMBIGUOUS; apply upgrade A/F/G
    │
    Crash RIP is the tiebreaker throughout: @NULL = returned (allowed), @fault/SIGSYS = killed (blocked/fatal).
```

**Per-category expected differential signature:**

- **sleep:** T1/T2 fast@NULL (NULL/5e6 as timespec→EFAULT), T3 **stall** matching `tv_sec` (valid timespec). → sleep confirmed.
- **read:** T1/T2 fast@NULL (EBADF on fd 0/5e6), T3 **stall** if `ptr` is a live socket fd with no data → read confirmed. T3 fast@NULL if fd invalid/closed.
- **connect:** T1 (rdi=0=AF_UNSPEC or fd=0) fast@NULL; T2 fast@NULL; T3 (`sockaddr*` to live port) fast@NULL, to dead addr **stall long** → connect confirmed. `socket()` alone is fast@NULL in all three (returns fd).
- **mprotect:** T1 fast@NULL (EFAULT addr 0), T2 fast@NULL (ENOMEM addr 5e6), T3 fast@NULL (**allowed**, returns 0) OR fast@fault (**blocked**, SIGSYS). Crash RIP on T3 is the decider.
- **fatal/abort:** all three fast@fault, arg-insensitive.
- **no-op:** all three fast@NULL, crash@NULL, identical to allowed-instant-syscall — needs side effect.

---

## 4. Observability upgrade map A–G

Each approach converts an **unobservable** outcome into an **observable** one. Apply to the ambiguous cells in the matrix (chiefly `done` fast).

| Approach | What it makes observable | Converts (unobservable → observable) | Best for |
|---|---|---|---|
| **A** TCP beacon side effect (`write()`/`socket`+`connect` to `10.99.99.78:443` or `9999`) | Data arrives at beacon server → `delay`@beacon with payload | `done` fast (ambiguous write/connect) → **confirmed network syscall**; proves `write`/`connect`/`socket` allowed | socket/connect/write category |
| **B** Crash-address fingerprinting (record exact crash RIP per trigger) | `crash@NULL` vs `crash@fault/SIGSYS` vs `crash@marker` | `done` fast timing-ambiguous → **allowed(crash@NULL) vs blocked/fatal(crash@fault)** | mprotect/memory, blocked-syscall vs fatal |
| **C** Differential argument sweep (`rdi=0 / 5e6 / ptr`, 2–3 triggers) | Outcome varies by arg type (fd vs pointer vs NULL) | Category ambiguity → **sleep vs read vs mprotect vs fatal vs no-op** | initial category ID (Section 3) |
| **D** fd sweep via localStorage (cycle fds 3–20 before/after call) | Which fd is a connected socket | "unknown fd" → **known socket fd** target for `write()`/`read()` | finding a writable fd for upgrade A |
| **E** Precise timing bucketing (FIRE→BOOT gap ±100 ms) | `done` fast (~2 s) vs `done` slow (sleep completed) vs `stall` short/long | coarse done/stall → **duration buckets** matching `tv_sec`/timeout | sleep vs blocking-IO duration |
| **F** Crash marker / sentinel (write `0xDEAD0001` at return slot pre-dispatch) | Marker intact after call = syscall **returned** (survived); clobbered/missing = killed mid-syscall | `done` fast (returned vs killed) → **survived syscall** | mprotect-allowed vs blocked, any instant syscall |
| **G** Controlled syscall-number dispatch via setcontext (`rax = target NR` directly, bypassing GOT-stub identity) | Specific NR testable independent of which GOT entry it is | GOT-entry-identity ambiguity → **per-NR verdict** (socket=97, connect=98, write=4, close=6, nanosleep=240, mprotect=74) | testing a syscall whose GOT slot is unknown |

**Recommended upgrade sequence (one reboot at a time):**
1. First unknown entry → single shot (Section 2) + always record crash RIP (**B**) + crash marker (**F**). These cost nothing extra.
2. If `done fast` + crash@NULL (no-op vs allowed) → next reboot: **A** (beacon write) if socket/write suspected; else **G** to test specific NRs.
3. If category still unclear → **C** differential triple over 2–3 reboots.
4. If you need a target fd for write/read → **D** fd sweep.
5. Use **E** to bucket every result so `done slow` maps to a sleep duration.

---

## 5. Recommended first test (one reboot)

Given one unknown entry `E` and one reboot:

1. Dispatch `E` via SROP: `rax=NR(E)` (or direct GOT if not a syscall stub), `rdi=0`, `rsi=0`, `rdx=0`.
2. Pre-write crash marker `0xDEAD0001` at the return slot; record FIRE timestamp, FIRE→BOOT gap, crash RIP, beacon arrival/delay.
3. Classify by bucket + crash RIP using Sections 1–2.
4. If bucket = `done fast` + crash@NULL → **ambiguous (no-op vs allowed)**; do NOT guess — spend the next reboot on Section 3 differential (start with T3 = valid pointer) and/or upgrade **A**/`G`.
5. If bucket = `done fast` + crash@fault → **blocked syscall or fatal**; use **B** crash-addr and **C** differential to split (fatal is arg-insensitive; blocked may return errno for some args).
6. If bucket = `stall`/`done slow` → **sleep or blocking IO**; use **E** timing + **C** T3 (ptr type) to split sleep(timespec) vs read(fd).
7. If bucket = `delay@beacon` → **socket/connect+write confirmed**; mark entry as network-capable and prioritize for the write() beacon chain.

**Logbook context to preserve:** `setcontext`[374] and `sigreturn`[415] are proven; `close`[389] NR=6 allowed; `mprotect` 74, `nanosleep` 240, `poll` 209 all previously swept over 2033 entries with no allowed hit (failed sweeps), `sceKernelUsleep` partial. Any "allowed" hit for those three would overturn prior results — verify crash RIP, not just timing.