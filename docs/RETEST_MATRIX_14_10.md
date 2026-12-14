# 14.10 retest matrix (RT-01 - RT-46)

**Date:** 2026-12-14
**Source:** the K50 retest matrix. The P0 claim registry (private research workspace) is the
authority for every row's status; this file is the public distillation.
**Evidence snapshot:** `05196491` (2026-12-13).
**Status:** the matrix is a promotion control, not a result. It binds every recorded claim to the
artifact that supports it and fixes the admissibility test a "LIVE" verdict has to survive.

> **Truth gate:** no kernel R/W is claimed here. Grades: [M] measured, [R] reported result in
> the repo, [I] inferred, [S] source/pinned, [X] speculative. A row can PASS at L0 (userland)
> and still promote nothing; only the ladder decides what a witness promotes.

## How to read a row

- **Decision rule** starts with the row's disposition (`RETEST`, `RETAIN`, `BLOCKED`, `GATE`,
  `CLOSED`, ...) and then states the PASS witness and what does not count. A row advances only
  when its PASS witness exists in full.
- **Offline** is `yes` when the row can be decided without a console boot: a 0-boot budget, a
  closed row, or a userland-only retain. `no` means a console run is needed. Boots are a
  budget, not a requirement.
- Of the 46 rows, 24 are decidable offline (14 of them with a strict 0-boot budget); nothing in
  this file was re-run to write it.

## Evidence rules (R1-R10)

| Rule | Text | Anchor |
|---|---|---|
| R1 | Every claim carries a grade ([M]/[R]/[I]/[S]/[X]) and an artifact path + run id. No artifact means [I] or [X], never [R]. | P0 header |
| R2 | A run record is admissible only with: probe source path + SHA-256, full unedited log + SHA-256 + byte count, 14.10 firmware banner, timestamp, watchdog console event (none / loader_down / rebooting), per-boot mapping beacons (SA, VT, T/T389, R3, D2P, D2E, frame base when known), completion marker, last BEFORE marker if output stopped. | RETEST_PLAN_53; P0 mapping |
| R3 | A truncated log is INCOMPLETE. It is not a crash, a kill, or a sandbox denial. A reboot is a kernel event but is not attributable to a specific bug without replay. | RETEST_PLAN_53; PANIC_ORACLE |
| R4 | Not results, ever: nonnegative return, `-1`/errno, `FIRE`/no `NOPE`, matching `RB-*` readbacks, timing only, a survivable crash, a userland write. | P0 F1-F5; C2 |
| R5 | Independent validation means a second mechanism, not the same getter echoing back: a second read path, or a behavioral change caused by the write (counter moves, lock state changes). | P0 Section I (Oracle A) |
| R6 | No doc-only promotion. A status change needs a new raw log; a document may only restate one. | EVIDENCE_AUDIT_2026-10-17 |
| R7 | Cross-firmware: 13.60 bytes or 14.22 results may support 14.10 [I] at most, never [M]. | P0; STATUS |
| R8 | Quarantined leads (E1-E8) can be cited only as leads. Reopening requires new reopen evidence recorded in the row. | P0 E section |
| R9 | RED is ambiguous and counts toward a stop rule only 3 times with 3 distinct mappings; repeats on one mapping count once. | P0 Section I |
| R10 | One artifact, one claim. A single log cannot promote two independent claims (e.g. both a write and a crash oracle). | P0 Section I |

## Promotion ladder

| Level | Claim | Minimum witness | Explicitly not enough |
|---|---|---|---|
| L0 | Userland R/W or heap overlap | Same-process read/write, beacons, readbacks (A1, A3, A4, canvas alias) | Anything at L0 is never kernel |
| L1 | Kernel entry | A syscall reaches a handler and changes kernel-side state no userland stub could produce | Return code, timing, FIRE/no NOPE, a reboot |
| L2 | Kernel read | A value predicted before the run from a supervisor address is read and matches; repeated at a second address in a different page | One read, an address-shaped number, a stale getter echo |
| L3 | Kernel write | Read a designated scratch symbol, write a known distinct value, independent readback, restore, verify restore | A crash after a write; a matching readback of the same field |
| L4 | P4 supervisor R/W | L2+L3 on two chosen supervisor addresses in different pages, negative controls (wrong value, unmapped kernel VA), per-attempt re-exploit, recorded recovery | Any missing step; a KASLR slide without a write |

No level is inferred from a lower one. A run promotes at most one level.

## Retest matrix

### A. Offline rows (0 boots)

| Row | Claim | Decision rule | Offline |
|---|---|---|---|
| RT-01 | B1 T389 identity (PARTIAL) | **RETEST.** PASS iff every saved boot log shows close / NR6 / low12 0xC10 with a boot id and the final count N is recorded; one disagreeing log reopens G1. | yes |
| RT-02 | B4 stub predictions (UNVERIFIED) | **RETEST.** PASS iff a signed per-arm pre-registration (arm -> return / fault / no-return) for T+0x110 / +0x120 / +0x210 against the returning control T389 exists before RT-10 runs; post-hoc "it fits" fails. | yes |
| RT-03 | D5 14.10 kernel.bin (BLOCKED) | **RETAIN.** PASS iff the documented offsets in the extracted kernel.bin are checked (entropy, ELF/FreeBSD magic at 0 / 0x40 / end, printable strings); still opaque = BLOCKED with a clean negative. Magic found reopens Track C. | yes |
| RT-04 | E-leads quarantine (mixed) | **RETAIN.** PASS iff every E row has an artifact path or an explicit "none", plus a status; any E row cited as a chain link rejects that K file. | yes |
| RT-05 | G4 C33 scope (CONTESTED) | **RETEST.** PASS iff one scope statement is supported by both v327z-d-f and the Q7B `-1` counterexample, counterexample included; otherwise C33 stays non-universal. | yes |
| RT-06 | G12 K2 drift (OPEN) | **RETEST.** PASS iff `tableOff=0x33a0` and the dash +1 are recomputed from the logs and a written disposition exists with drift patches reverted; reapplying a patch without layout proof fails. | yes |
| RT-07 | Artifact hashes | **RETEST.** PASS iff every log/source hash cited by the matrix matches its stored value; any mismatch quarantines that row. | yes |
| RT-08 | Cross-firmware grades | **RETEST.** PASS iff every citation of 13.60 bytes or 14.22 results is graded [I] or lower; any [M] citing them rejects the K file. | yes |
| RT-09 | K-push coverage | **RETEST.** PASS iff every K file's LIVE verdict maps to an RT row; an unrowed LIVE is not LIVE. | yes |
| RT-10 | 13.60 name map (PROVISIONAL) | **RETEST.** PASS iff the index is rebuilt from raw sysent, entries 677-678 are validated, and trailing entries are excluded; keeping aggregate counts as-is fails. | yes |

### B. Console rows (1-2 boots)

| Row | Claim | Decision rule | Offline |
|---|---|---|---|
| RT-11 | B4 stub oracle arms (UNVERIFIED) | **RETEST.** PASS iff each arm's outcome matches the RT-02 pre-registration; all no-return = INCOMPLETE, not a crash. | no |
| RT-12 | B7 kernel acceptance of mc_len/mc_fpformat (PROVEN write/readback) | **RETEST.** PASS iff the differential (valid frame `mc_len=0x480` vs invalid `0x123`, everything else identical) gives the valid frame a categorical artifact the invalid one lacks; identical outcome = acceptance stays UNPROVEN. | no |
| RT-13 | B9/B10 frame consumption, register install (UNVERIFIED) | **BLOCKED (B13).** PASS iff the A5 register-install oracle (frame sets `[RSP]=0xDEAD0001`, `rax=6`, `rdi=999`) produces a console crash report faulting at `0xDEAD0001` with the expected register/RSP set; a reboot alone is RED, not PASS. | no |
| RT-14 | B11 single-shot SROP (PARTIAL) | **BLOCKED (B13).** Same as RT-13 on the v327q frame; entry evidence only fails. | no |
| RT-15 | UMTX orphaned waiter (PARTIAL) | **RETEST.** PASS iff 20/20 rounds return ETIMEDOUT with canary OK after forced repropagate against a churned thread slab (leak/hang only); a panic/KASSERT right after the timeout wake is a stale-owner signal (still DoS), not kernel R/W. | no |
| RT-16 | AIO P9-2 race (QUARANTINED, E5) | **REOPEN + RETEST.** PASS iff the 65l double-free log reopen evidence is recorded first, then the overlap oracle (spray class X, read a stale AIO id, compare bytes) reads back byte-exact overlap through 663/666/667; a crash under spray is not overlap, and no anomaly across classes = no signal. | no |
| RT-17 | IPMI H5 double-free (candidate) | **RETEST.** PASS iff the RT-16 overlap oracle returns byte-exact overlap; a crash without readback fails. | no |
| RT-18 | namedobj 557/558 (design) | **RETEST.** PASS iff controlled bytes from family B are read through family A's getter after free A / allocate B; a crash without readback fails. | no |
| RT-19 | sysctl OID kind-flip (design) | **RETEST.** PASS iff a value written through node A is read back through node B; a same-node echo fails. | no |
| RT-20 | copyout TOCTOU (design) | **RETEST.** PASS iff the pre-registered host-visible sink shows a differential only in the racing arm; a timeout or no crash fails. | no |
| RT-21 | SO_SNDBUF (design) | **RETEST.** PASS iff getsockopt reflects the setsockopt size change through the kernel buffer; a size echo alone fails. | no |
| RT-22 | semctl OOB / semop (reach) | **RETEST.** PASS iff the valid-args call returns non-stub with no immediate kill; ENOSYS/absent = DEAD, not BLOCKED. | no |
| RT-23 | execve overflow (reach) | **RETEST.** PASS iff the kernel parse is reached; if the exec permission check comes first, DEAD. | no |
| RT-24 | sound(4) CVE (reach) | **RETEST.** PASS iff the /dev node opens from WebProcess and returns an fd; EPERM/ENOENT = DEAD. | no |
| RT-25 | kqueue fork race (reach) | **RETEST.** PASS iff an alternate trigger without fork produces a race anomaly with a categorical signal; no alternate trigger = DEAD. | no |
| RT-26 | evf/osem families (design) | **RETEST.** PASS iff a controlled field is read through the wrong family (as RT-18); crash only fails. | no |
| RT-27 | jitshm (handler) | **RETEST.** PASS iff allocate + map + read back through a second handle; shared-mapping echo only fails. | no |
| RT-28 | mk=0 packed self-read (design) | **RETEST.** PASS iff a chosen known address is read, then a second address, through an alternative getter past the mk=0 marker; one read is not arbitrary R/W. | no |
| RT-29 | GOT/stub/native dispatch (hardening) | **RETEST.** PASS iff identity is supported by both 13.60 bytes and a behavior match; behavior alone fails. | yes |
| RT-30 | Kernel pointer leak K38-K41 (reach) | **RETEST.** PASS iff one path per family, with the pointer-shape filter, yields a kernel pointer that passes the shape test; one pointer is not a base. | no |
| RT-31 | Sandbox matrix K42-K44 (reach) | **RETEST.** PASS iff the per-syscall inventory table is backed by raw returns/logs; a docs-only table fails. | no |

### C. Gated / final rows

| Row | Claim | Decision rule | Offline |
|---|---|---|---|
| RT-32 | B8/G2 frame base (CONTESTED) | **NEW ORACLE NEEDED.** PASS iff a pre-registered discriminating design (distinct values at both candidate bases; the consumed base identified by the crash register set) is run and discriminates; another non-discriminating run fails. | yes |
| RT-33 | B5/G3 syscall instruction +0x08 vs +0x09 (CONTESTED) | **BLOCKED (D5).** PASS iff offline disassembly of the build-matched libkernel resolves the offset; any console boot burned on this fails. | yes |
| RT-34 | D6 absolute kernel base (PARTIAL) | **BLOCKED (D5).** PASS iff two resolved addresses with a known relative offset come from 14.10 RVAs derived offline (do not re-leak); a single leaked pointer fails. | yes |
| RT-35 | D7 independent K4 validator (BLOCKED) | **BLOCKED.** PASS iff the independent validator rejects a planted fake record and accepts the real one; the primitive validating itself fails. | yes |
| RT-36 | KASLR slide stability K48 (reach) | **RETEST (after RT-34).** PASS iff two boots give a per-boot mapping table and, if any, a stable RVA; a single pointer fails. | no |
| RT-37 | Canvas alias K45-K47 (PROVEN userland) | **RETAIN (userland).** Not a kernel row: the alias itself has no kernel consumer; retest only if an aliased object later reaches a kernel interface. Userland overlap stays userland. | yes |
| RT-38 | P4 K4 supervisor R/W (NOT PROVEN) | **GATE.** PASS iff a validated record covers every step: read the scratch symbol, write a known distinct value, independent readback, restore, verify restore; controls wrong value and unmapped kernel VA; per-attempt re-exploit; recovery path. Any missing step fails. | no |

### D. Closed rows (do not retest without reopen evidence)

| Row | Claim | Decision rule | Offline |
|---|---|---|---|
| RT-39 | B12 poll timeout as frame oracle | **CLOSED (DEAD).** Do not retest without reopen evidence: R104-R107 all arms ~0.8-1.1 s, no timeout tracking (P0 B12). | yes |
| RT-40 | v330k ~32 s as SROP proof | **CLOSED (DEAD).** Timing only, no external sink, no controls (P0 F1). | yes |
| RT-41 | Stub-byte readback from userland | **CLOSED (DEAD).** Text is XOM; all attempts faulted (P0 A6/A7). | yes |
| RT-42 | mprotect(PROT_EXEC) / JIT / RWX | **CLOSED (DEAD).** EPERM and repeated failures (P0 C4/C6). | yes |
| RT-43 | The 17+ specific KASLR leak routes | **CLOSED (DEAD for those routes).** P0 C7; RT-30 covers a new family only. | yes |
| RT-44 | mmap477, thr_create(430) as primitives | **CLOSED (QUARANTINED).** User VA not a kernel pointer; loader-context only (P0 E1/E2). | yes |
| RT-45 | galberik cross-bench result | **CLOSED (QUARANTINED).** Community report on a second unit, not ours (P0 E3). | yes |
| RT-46 | Prolapse, Relapse 14.10 scope leak | **CLOSED (BLOCKED/DEAD).** P0 E6/E8. | yes |

## Run-record validator

`tools/check_run_record.py` enforces R1-R5 on one JSON record:

```
python tools/check_run_record.py results/<probe>.record.json   # ACCEPT or REJECT: <reason>
python tools/check_run_record.py --self-check                  # fixture: good accepted, 3 bad rejected
```

Required fields: `claim`, `probe`, `source_sha256`, `firmware`, `captured_at`, `log`,
`log_sha256`, `completion_marker`, `console_event`, `boot_mapping`, `witness`,
`witness_detail`, `grade`, `level` (plus `controls` for Oracle A / L4). A record with a missing
field, a non-14.10 banner, a log hash mismatch, an absent completion marker, a non-kernel
witness, or a level/controls mismatch is rejected with reasons.

Counting rule: a rubric point needs a validated record (validator exit 0). A document alone
earns nothing; a rejected record is the matrix doing its job, not a failed run.

## What this does not prove

The matrix does not prove that any retest was run, that a log is genuine, that a candidate is
exploitable, or any kernel R/W. It proves only that a claim's evidence is admissible under the
P0 rules - and no row here is a new result.
