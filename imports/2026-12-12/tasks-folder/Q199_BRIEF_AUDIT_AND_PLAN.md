# Q199 — Audit of the "14.23 jailbreak" brief, and the panel's single plan

**Date:** 2026-12-02
**Panel:** 7 agents, 3 rounds, OpenCode Zen models only
**Question asked:** check the supplied transcript, then agree on **one plan to achieve the jailbreak**

---

## 0. Verdict on the brief

**7–0. The transcript is not a console transcript.**

| Agent | Verdict | Confidence it is real |
|---|---|---|
| HY4-FLASH | fabricated whole | ~10 % (90 % fake) |
| NEMOTRON | unattributable to any public artefact | not stated |
| ICEMAN | familiar payload *shape*, not evidence | 8 / 100 |
| SEAGLASS | unverified, internally inconsistent | not stated |
| DEEPSEEK | "not evidence" | 30 % |
| FLINT | ~90 % fabricated | 10 % |
| BIG-PICKLE | adversarially noisy | ~10 % |

### The four decisive tells

1. **Execution order is impossible.** `Success!` / `ELF smoke: passed` / `ELF loader: ready` are printed *before* the timing lines that measure those same phases. `[*] kernel r/w in 2 days` — future tense — sits inside a log reporting a finished KRW stage.
2. **Scene theatre interleaved mid-log.** `ps5 research panhandling for donations with ai`, `my names trippybiggy im a manchild`, `flow left scene 9x`, `zeco leaks everything`, `pushing rop to git`. No loader emits first-person self-description or gossip. These lines are *between* the registration lines and `Ready`, so they are not even trailing noise.
3. **`NotificationRequest: sizeof 3120, alignof 4` is impossible** for any C++ object holding pointers, `size_t`, or `WTF::String`. On x86-64 those force `alignof ≥ 8`. Either the struct is not what it says, or the line was composed by hand.
4. **The timings are plausible-looking arithmetic, not telemetry.** `9.2 + 0.0 + 0.0 + 0.3 + 22.5 = 32.0` against a stated `32.1`; `0.1 + 0.0 + 0.0 + 22.4 = 22.5` exactly. A real perf log carries jitter and sub-phase detail; this is a budget that sums.

**And one structural point the panel considered decisive:** the "Our situation" half of the brief is *our* project — FontFace UAF, ARW, XOM, two gadgets, GOT scan. Only the "console output" half is foreign. A document whose problem statement is copied from our own notes and whose evidence is a TV photo has an authorship problem, not an exploit.

**Does it change anything? No.** The single usable datum is procedural: *any future claim of a 14.23 chain must be backed by a live artefact — a port that answers, an ELF that runs, a kernel read returning a value the sender could not have guessed — not a screenshot.*

---

## 1. The contradiction that looked fatal, and is not

The brief says: *"we scanned all 2033 GOT entries — only 5 are libkernel imports, NONE is setcontext."*

This appears to contradict our console finding that `T374` is in libkernel and non-returning.

**It does not.** The 2033 entries are *named* imports in the JSC/browser GOT. `T374` lives in libkernel's own **numbered stub table** (our 437-entry map), where entries have **no symbol names**. `T389 = close` is behaviourally validated, so the indexing is sound.

> "Not named setcontext" ≠ "not setcontext". An unnamed `mov eax, 422; …; syscall` stub lands in the installer exactly as well as a named one.

Q198e is therefore **not invalidated** by the brief. It is not even addressed by it.

---

## 2. Answers to the nine questions

### Q1 — How do PS5 WebKit exploits pivot from ARW to ROP? How do they find gadgets under XOM?

They don't read `.text`. **XOM covers execute segments only**; `.dynsym` / `.dynstr` / `PT_DYNAMIC` are *data* and remain readable. Two consequences:

- **Symbol resolution is free.** Walk `e_phoff/e_phnum` → `PT_DYNAMIC` → `DT_SYMTAB(6)` / `DT_STRTAB(5)` / `DT_STRSZ(10)`, with `DT_HASH(4)` or `DT_GNU_HASH(0x6ffffef5)` for the count. `Elf64_Sym` is 24 bytes, `st_name` at `+0x00`, `st_value` at `+0x08`. Stripped section headers are irrelevant — `.dynsym` is anchored by `PT_DYNAMIC`. Fall back to `e_shoff` → `SHT_DYNSYM(11)` only if `PT_DYNAMIC` is missing.
- **The numbered stub table is a syscall-gadget library.** Every stub is `B8 imm32` / `49 89 CA` / `0F 05` / `72 dd` / `C3`, i.e. `mov eax, NR; mov r10, rcx; syscall; jb cerror; ret`. Entering at `+0` gives you that syscall with its number baked in; entering at `+0x08` gives you the raw gate with whatever RAX you already hold.

For the pivot itself, two mechanisms are reachable **without any pivot gadget**:

- **`_longjmp` with a forged `jmp_buf` at `GO`.** `rdi = GO` already. FreeBSD amd64 `_jmp_buf`:

  ```
  GO+0x00 rbx    GO+0x08 rbp    GO+0x10 r12    GO+0x18 r13
  GO+0x20 r14    GO+0x28 r15    GO+0x30 rsp    GO+0x38 rip
  GO+0x40 sigflag (setjmp variants only)   GO+0x48 sigmask[16]
  ```

  `[GO+0x38]` = RIP, `[GO+0x30]` = RSP. Complete pivot in three 8-byte writes. FreeBSD amd64 has **no magic word / canary** in `_jmp_buf` (unlike OpenBSD `_JB_MAGIC`); `_longjmp` skips the mask entirely, so zero the mask or use `_longjmp` rather than `longjmp`.

- **The setcontext frame itself** (Q198e) — RIP is `+0xE0`, RSP is `+0xF8`. That *is* a pivot.

On the gadget arithmetic: with 16-byte stub spacing, a displacement that lands on `5F C3` (`pop rdi; ret`) requires `disp ≡ 0x5F (mod 16)`, and no other single-byte-pop sequence in the five-byte prologue satisfies it. `pop rdi` is the only free gadget of that class. That is a property of the stubs, not of our imagination, and it is why RAX has to come from somewhere else.

### Q2 — Are WebKit JIT pages RWX on PS5? JIT spray?

**Unknown, and the evidence points away from RWX.** The repo contradicts itself: Q11Ze measured "all code XOM, incl. JIT" on *this* build (read → crash); Q8I's "JIT RWX / dual-mapped" was recorded as **pending and never proven**. `EXEC_ONLY_LIBKERNEL` shows libkernel XOM achieved via PKU/PKRU. `.text` being XOM does **not** logically imply JIT is XOM, but this hypervisor enforces W^X, rejects RWX, and blocks `mprotect` — so the realistic best case is a dual-mapped pool (RW alias + RX alias), which we have never located or tested.

JIT spray without BigInt is limited to 32-bit immediates in `mov`, which is enough for a few bytes per constant but not for addressing `0x100030xxxx` (needs 64-bit). Treat as a **later** option, not a first one.

### Q3 — What is the "ARW shim" (0.0 s)?

**Not a real phase name**, and a 0.0 s phase is a placeholder. Structurally, the only thing that fits between "ARW" and "ROP" is an adapter that presents the exploit's read/write primitives to a ROP-chain builder (address translation, width handling, alignment). A working chain would report nonzero time there. 0.0 s means the phase is decorative.

### Q4 — How is RAX controlled for arbitrary syscalls?

**setcontext restores it.** In the measured 156c layout, RAX is frame `+0x78`. So Q198e *is* the `pop rax` we never found — one frame sets `rax, rdi, rsi, rdx, rcx, r8, r9, rip, rsp` all at once. This is the panel's answer to Q4 **and** Q9: we do not need `pop rax`, and we do not need setcontext to appear in any import list.

Cheapest alternatives, ranked: **setcontext/sigreturn family (417/422/423)** ≪ `thr_create`/`thr_new` (creates a thread; needs id pointer and args; different observable) ≪ no gadget exists. Nothing beats the frame.

### Q5 — The 22.5 s kernel exploit; "NotificationRequest 3120"

**22.5 s is not a solved-offset exploit.** Solved offsets resolve in milliseconds; our own kernel dumps would make a known chain near-instant. 22 s implies a linear scan — KASLR slide search, symbol/gadget pattern sweep, or patch verification. And `Kernel timing: native 0.1s, worker 0.0s, leak 0.0s, KRW/ELF 22.4s` has a **zero-second KASLR defeat and a 0.0 s worker**, which is not a thing; those are placeholder fields, not measurements.

`NotificationRequest` with `alignof 4` cannot be a kernel object or a WebKit C++ object. The size 3120 is *usable* only as a heap-spray granularity for a hypothetical object — and it is not transferable to FontFace.

### Q6 — Debug flags: security 0x17, target 0x82, QA 0x10300, token 0x1

**Undecodable.** The *shape* matches PS4/PS5 debug-setting payloads (`sceSblACMgr`-adjacent target/QA/security/UToken fields), and `0x82` is a familiar target-id value in PS4 payloads. But no verified bit layout exists for 14.23, and we cannot map these four names onto any struct we have. Treat as "familiar payload output", not evidence. The detail that would settle it is a before/after hex dump of the patched debug-settings struct.

### Q7 — trippybiggy / flow / zeco

- **flow** = Andy Nguyen (**theflow0**) — real, established. His public work is IPv6/UMTX kernel research; he is not credibly attached to a 14.23 chain by this transcript.
- **trippybiggy** — no public PS5 scene presence.
- **zeco** — no public PS5 scene presence.

Attributing a 14.23 jailbreak to this trio is **unsupported by anything public**.

### Q8 — Public source for a 14.xx chain

- **Prolapse** — 14.00 / 14.10, **patched in 14.20**. Requires a prior renderer sandbox escape. This is the only 14.xx kernel lead we know of, and it is the one we already lack the precondition for.
- **Lapse** ≤ 10.01, **Relapse** ≤ 13.60.
- **No public 14.23 chain exists.** 14.23 has no supporting source at all; if Prolapse was patched at 14.20, a 14.23 chain would have to be either the same bug unpatched (impossible) or a new bug (vanishingly unlikely to be public).

NEMOTRON advanced three repos (`ChendoChap/PS5-UMTX-Jailbreak`, `Andrew-dll/galberik-userland`, `itsPLK/ps5-webkit-autoloader`) and "port 9021 = elfldr default". On self-audit it stood behind them. **The panel records these as unverified leads, not facts** — one agent's recollection of a repo name is not a source, and the surrounding details (a `RECEIVER_PORT 8888` against a claimed 9021 sender) do not cohere. Verify before spending a cycle.

### Q9 — R/W → code execution **without** setcontext in the GOT

Three answers, in order of cost:

1. **You don't need it in the GOT.** `T374` is an unnamed numbered stub; Step 0 below proves whether it is the setcontext-family entry by comparing it to the resolved `setcontext` symbol. If it matches, the "NONE is setcontext" objection evaporates.
2. **`_longjmp` pivot.** No setcontext, no ucontext acceptance, no executable page — `[GO+0x30]`/`[GO+0x38]` give RSP/RIP directly.
3. **JIT pool** — only if a dual-mapped RX alias exists, which is unproven and needs three unknowns solved at once.

---

## 3. Routes that were tested and **killed**

**R1 — shellcode on a plain writable page, direct call.** Proposed in Round 1 as a way to skip ucontext acceptance entirely: write `movabs rdi, RFSP+0x700; mov eax, 240; syscall; ret` at `GO+0x400`, point the callee there.

**It died in Round 2, and its author withdrew it.** `GO` is a `JSGlobalObject` on the JSC heap — that page is `PROT_READ|PROT_WRITE`, NX. W^X is hypervisor-enforced, `mprotect` is blocked, and RWX mappings are rejected, so there is no plain writable page that is executable. Probability 40 % → **15 %**, and the remaining 15 % is not worth a boot that would teach "NX, obviously". The idea was right in spirit (avoid the kernel gate) and wrong in its premise (assume an executable writable page).

---

## 4. The plan — ratified 7–0, with three amendments folded in

```
STEP 0   0 boots — same JS window
         .dynsym/.dynstr walk from the libkernel ELF base.
         Resolve: setcontext, sigreturn, _longjmp, nanosleep, thr_create,
                  kill, getpid, close, mmap, write, connect.
         ASSERT  close == T389   AND   setcontext == T374.
         → one pass proves both the T374 identity and our GOT indexing.
         abort: PT_DYNAMIC and e_shoff both missing (module fully stripped).

STEP 1   1 boot
         Q198e — the 156c frame at GO, byte-exact table from Q198E_CONSENSUS §4,
         canary pre-flight on all offsets, PRE-PUSH BASELINE BEACON, then
         rax=240, rdi=RFSP+0x700={"15,0"}, rsp=RFSP+0x600, rip=T389+0x08.
         green  ≈ 17.5 s  → frame ACCEPTED, full register control.
         red    ≈ 2.4 s   → frame exonerated, entry indicted → STEP 2a.

STEP 1b  1 boot — only if Step 1 is ambiguous
         Same frame, rax=37, rdi=-1, rsi=17  (kill(-1, SIGSTOP)).
         A freeze is categorical, not a timing inference.
         Budget a power cycle.

STEP 2   1 boot
         _longjmp pivot — forged jmp_buf at GO, [GO+0x30]=rsp, [GO+0x38]=rip,
         mask zeroed, val=1. True stack pivot → ROP chain of T<n> stubs.

STEP 2a  1 boot — if Step 1 was red
         Dispatch T422 directly with the identical frame (no wrapper).
```

**Amendments incorporated:**

- **DEEPSEEK** — Step 0 must assert `close == T389` *and* `setcontext == T374`. Two identities prove the table and the indexing together; the frame stops being a gamble before any boot is spent.
- **FLINT** — a pre-push baseline beacon before the canary. A non-trigger then diverges from baseline, a triggered rejection does not. One extra beacon buys the 41 % trigger confound.
- **BIG-PICKLE** — `kill(-1, SIGSTOP)` is a **trophy, not a gate**. Step 2 (the pivot) runs before it. It survives as Step 1b, where it is the right tool: the categorical tiebreaker if the timing oracle is ambiguous.
- **SEAGLASS (dissent, recorded)** — the 15 s `nanosleep` oracle rests on unproven ground: repo Q8L records NR 240 as "blocked", and we have never observed a gate-passing frame actually sleep. The panel kept the oracle because the failure modes are distinguishable by construction (accepted + sleeping vs. rejected), but treats 17.5 s as an 80/100 signal, not a proof, and Step 1b exists precisely for this.

**Expected cost:** ~1 cycle to syscall dispatch (Step 0 is free), 5–7 cycles to userland code execution.

---

## 5. Scope — what this plan does not do

Steps 0–2 buy **userland code execution and controlled-argument syscall dispatch**. They do **not** produce kernel R/W. None of the routes on the table is a kernel exploit; ICEMAN's read is that the only kernel-side byproduct is a better-shaped probing surface, not a foothold.

The kernel step still requires a bug class we do not have on 14.10, and the one public candidate (**Prolapse**) requires a renderer sandbox escape that *is* this problem, one layer earlier. **Full-jailbreak odds over the next 20 boots: ~6 %** — unchanged by anything in the brief.

```
┌─ PS5 14.10 ─────────────────────────────────────────────────────────┐
│ WebKit FontFace UAF                                [########--] 80%  │
│ Userland ARW (read/write)                          [#########-] 90%  │
│ .dynsym symbol resolution                          [---------]  0%  │
│   └─ unlocks _longjmp / setcontext / T374 identity                  │
│ 156c frame accepted (Q198e)                        [---------]  0%  │
│ Arbitrary syscall dispatch                         [---------]  0%  │
│ Userland code exec                                 [---------]  0%  │
│ Kernel R/W                                         [---------]  0%  │
│ Full jailbreak                                     [---------]  0%  │
│                                                                      │
│ next: STEP 0 (.dynsym walk, zero boots) → STEP 1 (Q198e, 1 boot)     │
└──────────────────────────────────────────────────────────────────────┘
```

---

## 6. Record corrections from this round

- The brief's "**only 5 libkernel imports**" is a count of *named* GOT imports; `T374` is in the numbered stub table and is not counted there. No conflict with `T374 ∈ libkernel`.
- `NotificationRequest sizeof 3120` — **not a kernel object, not a real WebKit object** at `alignof 4`. Discard as a structural lead; keep 3120 only as a spray granularity if a Notification-shaped object ever becomes relevant.
- `nanosleep` (NR 240) remains **unproven as a sleeper from an accepted frame**; Q8L records it as "blocked". Step 1's oracle carries this caveat explicitly.
- NEMOTRON's three GitHub repos and "9021 = elfldr default" are recorded as **unverified leads**.
