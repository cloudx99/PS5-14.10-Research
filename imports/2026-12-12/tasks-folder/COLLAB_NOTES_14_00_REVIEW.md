# Collab Notes 14.00 — 7-Agent Audit

**Reviewed:** `C:\Users\Next Level\Downloads\collab-notes-14.00.md`
**Date:** 2026-12-04
**Scope:** Research-only audit against the 14.10 corpus, kernel docs, capability docs, and public-scene status.
**Console tests:** None.
**Verdict summary:** **5 AMEND, 2 REJECT, 0 CONFIRM.**

The notes are partially credible: they contain several facts that independently match our corpus, but the document is written for a **14.00 kernel-R/W project that does not exist in our 14.10 corpus**. Its central premise — “your two R/W bugs” — is not our project. It supplies no artifact, dump, beacon log, or console capture.

The correct use is as a **checklist of claims to verify**, not as evidence and not as a 14.10 plan.

---

## 1. Final votes

| Agent | Model | Domain | Vote |
|---|---|---|---|
| A1 | `opencode/seaglass-alpha-free` | Pipebuf KREAD/KWRITE bootstrap | **AMEND** |
| A2 | `opencode/hy4-flash-free` | IPv6/pktopts write half | **REJECT** |
| A3 | `opencode/iceman-free` | Capability bit 62 / cred escalation | **AMEND** |
| A4 | `opencode/flint-40b-free` | RTM_GET / AF_ROUTE KASLR leak | **AMEND** |
| A5 | `opencode/deepseek-v4.1-flash-free` | CFI / UMA / SMAP mitigations | **AMEND** |
| A6 | `opencode/nemotron-3.5-super-vl-free` | 14.00 → 14.10 transferability | **REJECT** |
| A7 | `opencode/mimo-v2.6-flash-free` | Overall credibility / truth gate | **AMEND** |

A2’s REJECT is specifically the **pktopts write-mirror claim**. A6’s REJECT is specifically **14.10 transferability**. A7 treats the document as partially credible but unusable as evidence.

---

## 2. What independently matches the corpus

These are worth keeping:

1. **Bit 62 of `cred+0x60` is a real capability gate.**
   - `CAPABILITY_CONTEXT_14_10.md`: sys 636 reads `[ctx+0x60]`, shifts right `0x3e`, tests bit 62.
   - `BIT61_AND_PRIV_MAP_14_10.md`: helper takes `ucred*` and reads `cr+0x60`.
   - `ATTACK_SURFACE.md`: “record +0x08 (cred+0x60, the word whose bit 62 gates 618, 646 and 671).”
   - Our own probe 587/55e observed bit 62 clear.

2. **`KERNEL_BASE = 0xffffffff80210000 + slide` is consistent with our corpus.**
   - `CONSTANT_DRAIN_HYPOTHESIS_14_10.md:82` lists this as “Likely correct.”
   - This is a corroborated constant, not a proven leak.

3. **A fixed-set forward-edge CFI table exists.**
   - `CFI_CENSUS_13_60.md`: compiler-generated whitelist, `ror rax,3; cmp rax,0x3a5`, 934-entry table at `[0x2652E0,0x267008]`.
   - The table is real. The document’s “Clang forward-edge CFI is on” is an overstatement (see §3.6).

4. **Basic pipe direction is correct.**
   - `pipe()` returns `fds[0]` read and `fds[1]` write.
   - KREAD should use the read fd; KWRITE should use the write fd.
   - The notes’ “store both fds” advice is directionally right but incomplete.

5. **The documents are internally coherent exploit-dev talk, not gibberish.**
   - The pipe/bootstrap-ordering discussion reads like real work on a different target.
   - That does not make the constants or the 14.00 claims verified.

---

## 3. What is wrong, unsupported, or contradicted

### 3.1 “Your two R/W bugs” is a fabricated premise about our project

Exact issue:

> `BUG 1 — stale pipe reads / missing read fd`
> `BUG 2 — kernel_pipe_upgrade circular dependency`

The names `krw_mode`, `kernel_pipe_upgrade`, and `KWRITE_NEEDS_PIPE` appear **nowhere** in the 14.10 corpus. The master truth gate states:

- kernel R/W: **not achieved**;
- no supervisor-range value has ever been produced by a live path;
- no 14.10 kernel-R/W primitive exists.

These notes are advice for a different project’s post-R/W bootstrap. They do not describe our bugs because we do not have that stage.

### 3.2 BUG 1’s reset advice is mechanically wrong

The notes say:

> Reset the pipebuf state before every op: rewrite `cnt=0`, `in=0`, `out=0` and re-set the data pointer.

This is not sufficient. FreeBSD pipe semantics require different states:

- **KREAD** needs `cnt = len`, `in = 0`, `out = 0`, `size >= len`, `buffer = kaddr`.
  - If `cnt=0`, `pipe_read` has nothing to copy and returns/blocks.
- **KWRITE** needs `cnt = 0`, `in = 0`, `out = 0`, `size >= len`, `buffer = kaddr`.
  - The write side advances `in` and increments `cnt`.

Also required:

- clear/restore `pipe_map` / `pipe_pages`;
- clear `PIPE_DIRECTW`, `PIPE_EOF`;
- hold `PIPE_LOCK`;
- exclude concurrent I/O;
- verify `pipe_present`;
- handle `FNONBLOCK` and partial I/O;
- avoid `PIPE_MINDIRECT` direct-write;
- use the exact PS5 `PIPEBUF_SIZE` and layout.

Storing both fds is necessary but not sufficient. The correct read fd, `pipe_peer`, `FNONBLOCK`, `PIPE_EOF`, and `pipe_present` must also be correct.

### 3.3 The pktopts write-mirror claim is rejected on 14.10

The notes say:

> You have the IPv6/pktopts read half but never implemented the write half.

Problems:

1. **The read half is not established on 14.10.**
   - `GETSOCKOPT(IPV6_2292PKTOPTIONS=25)` returned `len=0`; probe verdict: “IPv6 pktoptions readback BLOCKED.”
   - Probe 1015a: `len=0x4`, hits=0.
   - Probe 1019a: `set=-1`.
   - Probe 1339a: “NO RECLAIM: pktopts was NULL.”
   - No pktopts-overlap probe produced a kernel pointer.

2. **The write mechanism is wrong for this kernel.**
   - `KERNEL_RACE_OFFLINE_ASSESSMENT_2026-11-10.md`: in FreeBSD 11 r230171, `pktopt->ip6po_pktinfo = *pktinfo` is a **struct copy into an embedded field**, not a pointer assignment.
   - Racing PKTINFO/TCLASS yields a torn write of our own data, not a UAF pointer.
   - The pointer-allocating options are blocked: RTHDR len>0 → `-1`; HOPOPTS/DSTOPTS blocked; `2292PKTOPTIONS` blocked.

3. **Required preconditions are unsatisfiable on 14.10.**
   - Extension headers are refused behind `PRIV_NETINET_SETHDROPTS`.
   - `IPV6_2292PKTOPTIONS(6)` is blocked entirely.
   - CVE-2020-7457 lock is held on 14.10.

Verdict: **REJECT** for this section. It is not a usable 14.10 write primitive.

### 3.4 The RTM_GET / AF_ROUTE leak is 14.00-only and already dead on 14.10

The notes claim:

> Second independent KASLR + canary leak — unprivileged, non-destructive, validated on a 14.00 console.

What the corpus says:

- `DEAD_ENDS.md:37`: 14.10 AF_ROUTE retest delivered a valid 136-byte response but **all payload was zeroed sockaddr structures — zero kernel pointers**.
- `2026-10-19-loader-reset.md:130`: a valid 200-byte RTM_GET reply contained “zero kernel pointer-shaped qwords.”
- `DEAD_ENDS.md:132-133`: `NET_RT_DUMP` and `sa_len=127` overflow both produce no kernel pointers and no panic.
- The kernel sanitizes route messages on 14.10.

Additional correction:

- Our `FreeBSD-SA-26:05.route` note describes `rtsock_msg_buffer()` as a **write overflow** (CVE-2026-3038), probed by 165a/165b and 56e → dead on 14.10.
- The collab notes use the same subsystem as an **over-read** KASLR leak. That is a different bug class. Do not conflate them.

The 14.00 claim may be true on the author’s console. It is **not** validated for 14.10, and the same family is already dead here.

### 3.5 Capability bit 62 is real, but the escalation description is incomplete

Correct:

- Offset is `cred+0x60`, not `cred+0x68`.
- Bit 62 gates the `0x608f90` capability predicate.
- 508 call sites use that predicate.
- Sys 636 returned EPERM before the bound check, proving our caller lacks bit 62.

Wrong or overstated:

- **“Unlocks the whole privileged device + syscall surface”** is too broad.
- Independent gates remain: `priv_check` privilege numbers, authid/tag checks at `cr+0x58`, process-state/debugger gates, and others.
- **“Plus the usual uid/authid forging”** is underspecified. UID/authid changes alone do not grant the full set; tag/authid checks and debug-unit gates stay closed.
- On 14.10 the capability context is installed at process creation and is **immutable from userland**: no instruction stores to `ctx+0x58`/`ctx+0x60`, and foreign-PID writes to bit-62 fields are blocked.

So the bit is a real escalation target, but the note describes an escalation we cannot currently perform. It presupposes kernel write.

### 3.6 The mitigation claims need three corrections

#### CFI

Notes say:

> Clang forward-edge CFI is on — any indirect-call/fptr hijack must land in the CFI jump-table or it panics.

Corrected:

> A compiler-generated function-pointer whitelist guards about 29% of indirect-call sites (4,794 / 16,396; 11,602 unguarded). Guarded sites admit only the 934 stubs in `[0x2652E0, 0x267008]`, so a hijack is limited to legitimate handlers, not a ROP/userland jump. “Clang” and “forward-edge” are not established by the corpus, and at least one slow path logs and still calls the target.

Exploit impact: on 14.10 a kernel control-flow hijack collapses to calling a legitimate stub. ROP cannot rely on a userland stack because SMAP is enforced.

#### UMA magazine

Notes say:

> The per-CPU UMA magazine is randomized (per-boot SHA-1-keyed CSPRNG, random-index pop).

Corrected:

> The per-CPU UMA magazine is LIFO with bounded depth and flush to the shared zone list. Reclaim is CPU-sensitive and probabilistic when free and alloc threads differ. No SHA-1/CSPRNG/random-index randomization is evidenced.

Exploit impact: grooming must account for CPU affinity and LIFO behavior, not a per-boot CSPRNG.

#### SMAP

Notes say:

> SMAP is off in the kernel-exec/ROP context.

Corrected:

> SMAP is on/enforced on 14.10 (inferred from `stac`/`clac`; the prior “SMAP OFF” result was retracted). A raw kernel dereference of a user pointer is expected to fault. The only SMAP-off possibility is an unmeasured one-instruction AC window on the `0x252300` restore path.

Exploit impact: data-only kernel R/W with gadgets confined to kernel text; no user-page ROP stack.

### 3.7 Missing artifacts and unverifiable constants

The notes assert, without a dump, capture, beacon log, or artifact ID:

- `__stack_chk_guard = 0xffffffff83b5c310`
- `rtsock_msg_buffer = 0xffffffff80d09dd0` (14.22)
- reply padding `~0x1e0`
- “64 KiB-aligned slide” self-validation
- “confirmed on-console” for bit 62

None of these has a cited artifact. The 14.00 kernel dump is a **future trade**, not evidence.

### 3.8 “Once your write is stable” presupposes a stage we do not have

The notes are post-kernel-R/W instructions. Our truth gate:

- kernel R/W: **not achieved**;
- no supervisor-range value from a live path;
- no 14.10 kernel dump;
- no 14.10 sandbox escape;
- no 14.10 hypervisor bypass;
- no persistence.

There is no primitive to attach BUG 1 or BUG 2 to.

---

## 4. 14.00 → 14.10 transferability

| Section | Content | 14.10 status | Transfers? |
|---|---|---|---|
| BUG 1 | Pipebuf stale reads / missing read fd | Premised on kernel R/W; no primitive | **No** |
| BUG 2 | `kernel_pipe_upgrade`; pktopts write half | pktopts blocked; ext headers refused | **No — dead** |
| Cap bit 62 | Flip `cred+0x60` bit 62 | Bit immutable from userland; 636 EPERM; no writer | **No — not as described** |
| RTM_GET / AF_ROUTE | KASLR + canary leak | Confirmed dead on 14.10; zeroed payloads | **No — dead on 14.10** |
| Mitigations | CFI / UMA random / SMAP off | 14.00-specific; 14.10 enforces SMAP, W^X, XOM | **No** |
| Kernel dump trade | 14.00 RVA swap | No 14.10 kernel R/W → no dump | **No** |

**Bottom line:** nothing in the notes transfers as a validated 14.10 path. The only useful carry-over is the independently corroborated fact that bit 62 of `cred+0x60` is the capability gate — and that bit is not writable from userland on 14.10.

---

## 5. Does this change the full-JB path?

**No.**

Truth gate remains:

| Gate | Status |
|---|---|
| Userland arbitrary R/W | **PROVEN** |
| Register install | **UNPROVEN** |
| Kernel R/W | **NOT PROVEN** |
| Sandbox escape | **NOT PROVEN** |
| Hypervisor bypass | **NOT PROVEN** |
| Persistence / full JB | **NOT PROVEN** |
| 100% claim | **REJECTED** |

Public ceiling remains 13.60. No public 14.10 userland or kernel exploit. These notes are not a 14.10 chain.

---

## 6. Best next action

**Do a 0-boot constant check first.**

1. Validate `0xffffffff83b5c310` and `0xffffffff80d09dd0` against any 14.00/14.22 kernel image available in the fork.
2. If no image exists, request the author’s capture/beacon before spending any 14.10 boot.
3. If both constants hold, treat the RTM_GET leak as a falsifiable **14.00-only** hypothesis, not a 14.10 plan.
4. If either fails, discard the note.
5. Do **not** spend a 14.10 console boot on AF_ROUTE/RTM_GET; that family is already confirmed dead on 14.10.
6. Log the note’s bit-62 and KBASE rows as independently corroborated; mark SMAP-off, UMA randomization, “two R/W bugs,” and the pktopts write half as unverified/contradicted.

The active 14.10 plan remains unchanged: implement `walk0.html` A2/A3, validate `GOT[0] -> &_DYNAMIC`, then run the gated 156c register-install oracle with categorical markers.

---

## 7. One-line answer

**Partially credible trade letter, not evidence, not a 14.10 path.** Keep the bit-62 and KBASE corroborations; reject the pktopts write half; treat RTM_GET as 14.00-only and dead on 14.10; correct the CFI/UMA/SMAP claims; and do not attach these post-R/W pipe bugs to a kernel-R/W primitive we do not have.

```text
┌─────────────────────────────────────────────────┐
│ COLLAB NOTES 14.00 AUDIT                        │
│ Agents: 7 distinct models                       │
│ Votes: 5 AMEND / 2 REJECT / 0 CONFIRM           │
│ Target: 14.00, not 14.10                        │
│ pktopts write half: REJECTED                    │
│ RTM_GET 14.10: DEAD                             │
│ Cap bit 62: REAL BUT UNWRITABLE HERE            │
│ SMAP/UMA/CFI: CORRECTED                         │
│ Kernel R/W: NOT PROVEN                          │
│ Full JB: NOT PROVEN                             │
│ Best next step: 0-boot constant check           │
└─────────────────────────────────────────────────┘
```
