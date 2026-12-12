# PS5 14.10 Research - Class Session 2026-12-12

Four lab members on SubQ Savant 1.4 (max effort) studied the master Dossier, then discussed it in two rounds.
Members: **A** WebKit/userland+dispatch · **B** kernel/sandbox+gates · **C** methodology+claims · **D** community+context.

Truth gate, unchanged all session: kernel R/W **NOT PROVEN** · sandbox escape **NOT PROVEN** · full 14.10 jailbreak **NOT PROVEN**. The AF_ROUTE RTM_GET leak is read-only.

---

## Phase 1 - Study reports

### A - WebKit / userland primitives and dispatch

#### Domain summary
The userland half of this chain is solid: FontFace UAF -> arbitrary renderer R/W, JSType morph dispatch, and GOT388 `m_function` overwrite with proven dispatch-to-target control. The kernel-facing half is not: stub identity at `T389+0x19B0` is unconfirmed, mcontext layout is contested, no frame consumption or register install has been observed, and every post-FIRE outcome is OOM-confounded. Only `T389` (close) and `GOT388` (returns `-1`) have ever returned through the returning path; the morph path never returns even with a benign target. No kernel R/W; the only kernel artifact with content is the read-only RTM_GET leak.

#### Established facts
- FontFace UAF -> userland R/W (48-bit `readQ`, 6-byte `w6`): PROVEN, userland only (P0 A1).
- JSType morph dispatches native functions (v312 close): PROVEN as dispatch (P0 A3), but the morph path is not a returning oracle - R110/R111 with GOT388 target and R119-R123 all crash (MORPH-RET).
- `m_function` overwrite is the dispatch target actually used: arm B dead target faults, arm C original returns, arm A GOT388 returns. PROVEN userland (P0 A4).
- Returning oracle exists only for `T389` and `GOT388`; predicted stubs `T+0xE0/+0x110/+0x120/+0x210` crash. Stub formula `T389+(N-6)*16` UNVERIFIED (P0 B4).
- libkernel `.text` is XOM: no stub-byte readback. PROVEN constraint (P0 A6).
- Frame write/readback works, including canary `mc_rip=0xdead0001`. PROVEN as write only (P0 B7); kernel acceptance UNVERIFIED (F4 trap).
- No frame-consumption or register-install artifact; post-FIRE restarts show only the console Out of Memory dialog (P0 B9/B10/G11).
- RTM_GET AF_ROUTE leak on our unit: 0x1c8 bytes, 2/2 chain runs. PROVEN read-only info leak (P0 E4/D6) - not kernel R/W, not a write.
- 156c installer frame created a live loader thread: loader-context only, not renderer (Q198E).

#### Open questions, ranked
1. Is `T389+0x19B0` sigreturn, and does it consume a frame from rdi? (B2/B5/B9) Artifact: crash RIP (blocked) or a persistent kernel-side marker.
2. Which mcontext base is real (`GO+0x10/+0x40`, `SA+0x10/+0x40`)? (B8/G2) Artifact: one discriminating canary/hang run.
3. Why does the morph path crash even with GOT388? Artifact: bisection below.
4. What is GOT388? (A5) Artifact: offline symbol map or controlled-rdi differential.
5. Can any returning path give controlled rdi/arguments? Scope redirect closed, implementation not preserved.
6. Trigger statistics (~36-41%/boot) to power repeated oracles (A2).

#### Contradictions / weak points
- G1: `T389` "16/16 boots" vs 21-observation corpus.
- B5 three-way offset: syscall at `+0x05` (GOT_CLASSIFICATION_REPORT) vs `+0x08` vs `+0x09`.
- G2: four mcontext bases circulate; all readbacks matched, none discriminating.
- E3 vs E4: galberik "our unit not tested" vs RTM_GET proof used the galberik chain on our unit.
- R14: timeline marks "PROVEN", yet R862-R868 all crash; implementation not in the vault.
- C33 universal "no return-to-JS" vs GOT388 returning `-1` (G4).
- v315/v316 SROP "entry proof" is two crashes on a path now known to never return.
- XOM doc "setcontext is NOT in WebKit's GOT" vs its own correction and B6.

#### Next experiment
3-arm bisection on the returning path, one boot per arm: Arm 0 `varr.pi` + `m_function=GOT388`, no morph, no frame; Arm 1 morph to InternalFunction + fake ExecBase `m_function=GOT388`, no frame writes; Arm 2 Arm 1 plus the usual frame writes with `mc_rip=GOT388`. Pre-registered pass/fail: `CALL-RETURNED`/`POST` beacons per arm.

### B - Kernel, sandbox and the jailbreak gates

#### Domain summary
The kernel domain rests on exactly one real kernel artifact: a read-only AF_ROUTE `RTM_GET` leak on our 14.10 unit (kernel text pointers, lock class, canary, `&__stack_chk_guard`, map/stack pointers; 0x1c8 bytes; 2/2 chain runs). Everything else is userland dispatch/SROP plumbing, with register install unproven. Zero supervisor R/W artifacts; sandbox escape and full jailbreak unproven. The 14.10 kernel image is blocked (D5), so the leak cannot become an absolute base without RVAs.

#### Established facts
- RTM_GET leak, read-only (E4 PROVEN-as-leak, D6 PARTIAL): +0x110/+0x180 kernel text, +0x138 lock class, +0x148 canary, +0x170 `&__stack_chk_guard`, plus kernel map/stack pointers. Per-boot, constant across WebProcess restarts within a boot.
- Slide is real: all four text pointers moved by exactly +0x3d490000 between two cold boots. Granularity ">=0x10000" is inferred from one delta, not measured.
- Cross-unit hint: PR #350's unit leaked `0xffffffffd3643db7`, ours `0xffffffff83ae3db7` - same low 12 bits. Corroboration, provenance unverified.
- Userland: A1 PROVEN; A4 PROVEN; A5 PARTIAL; B7 write PROVEN, acceptance UNVERIFIED (R108: `mc_len=0x123` also crashes).
- Constraints: XOM (A6); `mprotect` PROT_EXEC EPERM (C4); AF_INET blocked, AF_ROUTE reachable (C5); chained sigreturn blocked (C1 PARTIAL); no crash-RIP channel (B13).
- D5 BLOCKED: local PUP encrypted SLB2/SELF; extracted `kernel.bin` opaque (7.999994 bits/byte, no ELF/FreeBSD magic).
- Gates: D1/D2/D3 NOT PROVEN; D4 NONE KNOWN; D7 BLOCKED; D8 UNVERIFIED.

#### Open questions, ranked
1. RVA of any leaked pointer -> absolute base (P3B).
2. Is the leak structured kernel data or uninitialized stack?
3. Does sigreturn consume the 156c frame?
4. mcontext base `SA+0x10` vs `SA+0x40` (G2).
5. Is `T389+0x19B0` actually sigreturn? (R19)
6. Is any reachable 14.10 kernel defect known? (D4)
7. Can `RTM_GET` be made address-selective, or is it a fixed-layout leak only?

#### Contradictions / weak points
- Roadmap lists "Single-shot SROP via morph (v327q): one syscall reaches the kernel" as proven; registry B11 is PARTIAL.
- Roadmap line 45 quarantines RTM_GET as unverified; registry E4 is PROVEN on our unit (roadmap predates the leak).
- Roadmap says galberik completes on 14.00 only; E3 says a second retail 14.10 unit; LOGBOOK says our unit (VERDICT 13529/13533).
- Frame RIP: +0x08 vs +0x09 vs registry B5 CONTESTED (G3).
- T389 boot count 16/16 vs 21 observations (G1).
- Plan says "the kernel image base is known"; C8 is PARTIAL, G5 address estimate.
- E4 sits under "Quarantined leads" while graded PROVEN.
- `mc_len=0x480` "frame valid" vs R108 BADLEN crash.
- Dossier kernel tab lists scope redirect rdi=SA as proven; R866/R868 closed it.
- OOM confound: every post-FIRE fast restart is consistent with an OOM kill.

#### Next experiment: D5 inner-layer attempt (offline)
Parse the inner SELF of the extracted `kernel.bin`; test whether the kernel payload decrypts with the scheme that yielded the 13.60 plaintext dump; measure per-4KB entropy, x86-64 prologue density, string anchors. **Pass:** entropy ~6.4-6.6, anchor, valid prologues, symbol table -> resolve the +0x110 RVA and check `base = leaked - RVA` is identical for all four text pointers. **Fail:** entropy stays 7.999 -> D5 stays BLOCKED; do not manufacture RVAs from 13.60.

### C - Methodology and claims discipline

#### Domain summary
This project grades claims by artifact, not by argument: the registry (2026-12-10) is the authority, the dossier (2026-12-12) renders it, and the logbook is the narrative record. The standard has ratcheted over time - Q199's plan still accepted an ~17.5 s sleep timing oracle, while the registry now bans timing-only evidence. The truth gate is repeated verbatim across documents and is genuinely respected. The weakness is not the endpoint gate; it is everything between it and the artifacts.

#### Evidence standards as implemented (with gaps)
- **PROVEN** = "reproduced artifact(s), scope stated". No minimum N, no control requirement, no cross-boot requirement: A1 ("many beacon logs") and E4 (2/2 chain runs) share the label.
- **Oracle A** is well specified (pre-registered sink, paired run, benign negative, dead-call and no-trigger controls). Two gaps: "a paired run differing only in the syscall" is unattainable when one fire per boot is allowed; and "pre-registered" is prose, not a committed prediction artifact - the runner and reader are the same party.
- **RED** is honestly labeled ambiguous, but the stop rule (3x RED with 3 distinct mappings) treats ambiguity as decision input: 3 mappings vary addresses, not cause.
- **Mapping** is defined by a beacon list but not operationalized (partial beacons? how distinct?).
- Only Oracle A has a locked definition. No equivalent grade for kernel leaks, dispatch, or stub identity.
- The gate is endpoint-only; no gate covers intermediate links (stub identity, register install, frame base).
- The JB gate differs: dossier requires 3 components, MASTER requires 4.

#### Overloaded labels / silent-upgrade risks
- **done** covers "route closed", panel ratification, ops moves, and "sigreturn callable" while B2 is UNVERIFIED; the progress rail is computed from these.
- **PARTIAL** spans B11 (crash, no oracle) to D6 (fully parsed leak) - not ordinal.
- **answered/resolved**: SQ23/SQ24 keep green pills after a 7-agent recheck says "only PARTIALLY SUPPORTED" / "WEAKLY".
- **CONFIRMED** in LOGBOOK is never downgraded (GOT[415]=sigreturn; "Arbitrary syscall execution confirmed"; setcontext PoC).
- **RESOLVED** task descriptions contradict the registry (stub layout; BigInt).
- The "SYS CALL OFFSET RESOLVED" card resolves only the 16-byte stride and silently drops G3.
- "kernel read" has three meanings; only arbitrary kernel read counts for the gate.
- The legend defines six statuses; rows use CONTESTED, NOT PROVEN, NONE KNOWN, LEAD and compounds.

#### Unresolved contradictions
G2, G3, G4 are "accepted open blockers" but ticked [x] in the checklist. G11 (OOM vs canary fault) is load-bearing: every frame-consumption claim is suspended on it. G12 is OPEN in the registry, yet the dossier says the registry disposition should be withdrawn.

#### The one methodological fix
Collapse every grade into one machine-readable claim ledger - one row per claim with scope, grade, evidence IDs, date last verified, supersedes/superseded-by - and make the dossier, task board and logbook render labels from it. Six grades only; artifact-only progress metric.

### D - Community intelligence, archive and prior questions

#### Domain summary
Community intelligence = 4 public repos surveyed 2026-12-09 (ZigZagBoi1, pastawithpesto, kuzibelit, ftrevino) plus the `intel/` docs. Claims are labelled INTEL/LEAD/COMMUNITY and none is promoted to kernel R/W. Our own reproducible artifacts in this domain: the galberik-userland chain completed on our unit (LOGBOOK 2026-12-10 ab, VERDICT 13529/13533), and the AF_ROUTE RTM_GET read-only leak (P0 E4, 2/2 runs, 0x1c8 bytes). The board holds 20 questions / 39 replies: 17 answered, 1 pending (SQ40), 1 contested (SQ22), 1 superseded.

#### External claims inventory
- **galberik-userland** (Andrew-dll `f453bcf`, 14.00, 11+ boots by sanechkin79; PR #350 completes stock on a second retail 14.10, VERDICT 79/214/215/217) -> COMMUNITY/QUARANTINED (E3) -> our unit: completed (VERDICT 13529/13533), no kernel primitive.
- **ZigZag `payload.js` mmap RWX + SGDT** -> PROVEN on 14.00 only -> ours: mapping PARTIAL, X unproven; SGDT 0 hits. Cross-build transfer rejected.
- **`krecon.js` AF_ROUTE KASLR** -> unread COMMUNITY claim -> ours: independent RTM_GET read-only leak reproduced; krecon adds nothing.
- **`kernel.js` 142.7K / `kprobe.js` 5.6K** -> unread; "likely kernel R/W" is STATUS speculation -> no artifact, no offsets cited.
- **GPU mmap(477) fixed hint / thr_create** -> external -> loader-proven only; mmap returns a user VA.
- **FontFace UAF** (pastawithpesto #72) -> confirmed on a second 14.10 unit; ours proven too.
- **Canvas/stateStack** -> community: reclaim blocked, dead on 14.10/14.23 -> consistent with our E7.
- **AIO double-free** (kuzibelit) -> 14.00 only; closed on 14.10 by execution.
- **KRECON** (`intel/KRECON-14.10-RESULTS.md`) -> third-party live-console run, not on our unit, not in P0; supplies the only exact 14.10 build string in our corpus (`r230171 ... Sep 28 2026 02:18:33`) and a zero-kernel-pointer sysctl map; currently used as dump-verification law despite being ungraded testimony.

#### Where community claims are stronger/weaker than our artifacts
**Stronger:** KRECON's build string; pastawithpesto's second-unit FontFace; PR #350's 3/3 restarts vs our 2/2; galberik 11+ boots on 14.00.
**Weaker:** kernel.js/kprobe.js have no artifact; mmap RWX/SGDT are 14.00-bound; krecon duplicates a leak we own; mmap477 is a user VA misread as a kernel lead; AIO is 14.00-only and closed on 14.10.

#### Neural-map / board inconsistencies
- **K2 collision:** neural node `k2` and P0 D8 say "not started/blocked", while the dossier says "K2 syscall matrix (PARTIAL: batches 1-4 ran)". "K2" names two different things.
- **galberik row stale:** P0 E3 says "our unit not tested" while dossier/LOGBOOK say the chain completed on our unit.
- **`rtmget` node graded `lead`** although E4 is a PROVEN read-only leak.
- **Edge `mmap477 -> c36` typed "mitigates"** though the fixed-hint claim is unverified.
- **Board over-counts "answered":** SR23 partial; SR32 partial; SR34 blocked; SR35 unresolved; SR38 lead. "Answered" means a consensus reply exists, not that the question is resolved.
- **Stub identity graded three ways:** Q198E/SR25 states sigreturn = T389+0x19B0; R19 stays open; the address map calls it a formula candidate; P0 B2 keeps it UNVERIFIED.

#### The one next step
Open one issue to ZigZagBoi1/hex0x42424242 asking for the exact commit hashes, console build string and unit provenance behind `kernel.js`, `kprobe.js`, `krecon.js` and PR #350 sec 16.1; then perform the offline static-only read and diff krecon's AF_ROUTE handling against our 0x1f0/0x41 / 0x1c8-byte reply.

---

## Phase 2 - Class discussion, round 1

### A
Seminar turn, Member A. I agree with Member C that the **PROVEN** label hides a huge range: "A1 ('many beacon logs') and E4 (2/2) share the label." In my domain, A4 is a real control - dead target faults, original returns, GOT388 returns - while A1 is many logs without a control. C's point that "PARTIAL spans B11 (crash) to D6 (parsed leak)" describes my B-rows exactly: a frame write-readback and a stub-identity guess wear the same grade. I agree with Member B that "Is T389+0x19B0 actually sigreturn? (R19)" is the weakest link in my domain. I'd add that the morph path crashes even when the fake ExecBase entry is GOT388, so the v315/v316 SROP entry evidence is not independent of that breakage. Nothing here is kernel R/W; the only kernel artifact with content remains the read-only RTM_GET leak. Member C, one question: since "only Oracle A has a locked definition", what would a locked stub-identity definition require - a symbol-name resolution, a write-to-[rdi] readback, or a crash-RIP differential - and which of those would you accept as PROVEN? After reading the reports I will change my position in two ways: demote morph-path SROP entries from "entry-level evidence" to "confounded", and cite A1 and A4 with their scope stated separately instead of leaning on one PROVEN label.

### B
Two points to engage. A, you write "morph is not a returning oracle" - I agree, and I'd put it more strongly: registry B11 grades v327q PARTIAL, so even "SROP entry" is entry evidence, not consumption. R110/R111 crashed with GOT388 as the target, which means the morph path is not a trustworthy oracle at all until your bisection separates dispatch setup from h0 OOB writes. C, your line "PARTIAL spans B11 to D6 - not ordinal" is exactly my problem: E4 is a proven read-only leak while B11 is a crash with no artifact, and both wear the same word. My domain also owns G2/G3, and I agree they are "accepted but ticked [x]" rather than closed - the frame RIP is still three-way contested (+0x05/+0x08/+0x09). Question for A: in your 3-arm bisection, if Arm 1 (morph + GOT388, no frame writes) also crashes, which beacon distinguishes "morph setup is the OOM source" from "the h0 writes that Arm 0 also performs"? After reading you all I'll strengthen my D6 statement: the leak is reliable but slide-only - what it lacks is an RVA, not credibility - and I'll carry D's "galberik row stale" as a live contradiction, not a footnote.

### C
I'm Member C. What strikes me across these reports is how the same word keeps doing different work. Member A's three-arm bisection is the right shape of experiment, but "Pre-registered beacons" is still a promise rather than an artifact - in this corpus the oracle lives in prose and the person running the boot also reads the result, so "pre-registered" currently means "written down somewhere before I interpret it." The same disease shows up in Member D's finding that the board "over-counts answered": a green pill outlives the recheck that downgraded it, because the status field is never rewritten. Member B's note that the roadmap "predates" the RTM_GET proof is the stale-row problem exactly - a document isn't wrong, it's old, and nothing on the row says so. What I'll strengthen in my own position: my ledger fix should not merely stamp dates; it should require each experiment to commit its predicted beacon signature before the boot, so a null arm cannot be reinterpreted afterward. Question for Member A: in the 3-arm bisection, what beacon pattern would falsify "the stub is sigreturn and consumes the frame," written down before Arm 2 fires? None of this moves the truth gate: kernel R/W, sandbox escape and full 14.10 jailbreak remain NOT PROVEN.

### D
I'm D. Two points from the other reports change how I weigh community evidence. C is right that PROVEN means "reproduced artifact(s), scope stated" with "no minimum N, no control requirement: A1 and E4 share the label." That indicts my own comparison: I called PR #350's 3/3 leak "stronger" than our 2/2. Repetition count isn't a grade, and a run on someone else's console is testimony, not an artifact. I withdraw "stronger" and keep only "cross-unit corroboration, provenance unverified." B's note that the cross-unit leak shares our low 12 bits is exactly what community intel should do: corroborate a layout without promoting it. It also reinforces my stale-row finding, alongside B's contradiction "Roadmap galberik 14.00 only vs E3 second unit vs our unit." I'd resolve E3 as stale against LOGBOOK 2026-12-10 ab, not against the community claim. What I'll change: I'll stop ranking community claims by N, push for commit hashes and console provenance on KRECON and the ZigZag files before either is cited, and demote the KRECON build string from "dump-verification law" to a hypothesis any claimed 14.10 dump must confirm. The truth gate is unchanged. C, how would your six-grade ledger label KRECON's build string, which is third-party testimony currently used to validate dumps?

---

## Phase 3 - Closing statements

### A
Both questions land on the same soft spot, and I'll concede it first: my Arm 0 description was sloppy. The morph byte and the fake ExecBase overwrite are themselves h0 writes, so "no frame writes" never meant "no h0 writes."

To B: Arm 1 emits `E1-BIS-MORPH-WR` right after `d2+0x05=0x1B`, `E1-BIS-EXEC-WR` right after the ExecBase `m_function` write, then `E1-BIS-PRE` before the call. Crash before `EXEC-WR` -> the morph byte is the source; `EXEC-WR` present but no `PRE` -> the ExecBase write; `PRE` but no `CALL-RETURNED` -> the call path itself. If Arm 0 emits `CALL-RETURNED/POST` and Arm 1 emits none of the post-write beacons, morph setup is the OOM source regardless of frame writes.

To C, committed before Arm 2 fires: if Arm 2 (`mc_rip=GOT388`, never sigreturn) emits `E1-PRE -> CALL-RETURNED -> PV-TYPE-number -> PV=-1 -> POST -> DONE`, exactly like Arm 0, then the stub did not consume the frame and "sigreturn consumes the frame" is falsified. FIRE with no `POST` is consumption-consistent, not proof - OOM still explains it.

Final position: userland R/W and dispatch-to-target are real; stub identity and frame consumption are not. The class should run this bisection before any more stub-identity boots, and keep kernel R/W, sandbox escape and full 14.10 jailbreak NOT PROVEN.

### B
Two quick responses. A, your addition that the morph path crashes even with GOT388 as the fake entry is the right correction to my registry reading: v315/v316 "SROP entry" is not independent evidence, and I'd grade it confounded rather than entry-level. D, I agree E3 should be resolved stale against LOGBOOK 2026-12-10 ab - but I'd keep the community PR #350 claim separate from our unit's leak; they corroborate a layout, they don't validate each other.

What I concede in my own report: I called the matching low 12 bits a "cross-unit hint" for a fixed RVA. D is right that a second console is testimony, and C is right that repetition isn't a grade - so that hint is corroboration with unverified provenance, nothing stronger. I also gave D6 a bare "PARTIAL"; I should have written "reliable leak, no RVA".

Final position: nothing in this seminar moves the gate - zero supervisor R/W artifacts, no sandbox escape, no full jailbreak, and the RTM_GET leak is read-only. The class's next move is not another console probe; it's the offline image (D5), because every kernel path - base from the leak, a K3 candidate, the K4 validator - is blocked on one RVA. Until an image or live dump yields one, I'd stop grading new kernel claims PROVEN at all.

### C
Member C, final turn. One concession: I earlier called "no minimum N" the flaw in PROVEN; D's withdrawal of "stronger" and A's A1-vs-A4 contrast convince me the deeper flaw is that PROVEN never names its evidence form - repetition count alone never raises a grade, and a controlled arm outranks many uncontrolled logs. I'd write grades as PROVEN (scope, evidence form).

On A's question: stub identity should be a conjunction, not a pick. Symbol-name resolution identifies the function but doesn't prove the renderer consumes a frame; write-to-[rdi] proves the stub writes, but can't distinguish sigreturn from any other writing syscall; a crash-RIP differential (`mc_rip=0xdead0001`, observed RIP) proves consumption but not identity. I'd accept as PROVEN only the pair - build-matched offline disassembly showing SYS 417 at T389+0x19B0, plus a crash-RIP differential from the renderer. Any single arm stays PARTIAL.

On D's: KRECON's build string is UNVERIFIED third-party testimony - no artifact in this project - so it may constrain dump parsing as a hypothesis, never serve as verification law, until a local artifact (PUP metadata or console log) reproduces r230171; even then it is PROVEN (build identity only) and validates no dump.

Final position: the corpus's real gap is that critical claims lack conjunctive evidence forms. The class should lock one per claim - stub identity, frame base, OOM-vs-canary - before spending more boots. Kernel R/W, sandbox escape and full 14.10 jailbreak remain NOT PROVEN.

### D
I'm D, closing. B, I accept "the leak is reliable but slide-only - what it lacks is an RVA, not credibility"; that phrasing is better than my stronger/weaker table, and I'll drop the table's comparative ranking entirely. C, your "green pill outlives the recheck" is right but incomplete: those pills were never backed by the replies - SQ23 is "answered" while SR23 says "only PARTIALLY SUPPORTED", SQ34 "answered" while SR34 says "blocked". It isn't just stale status; the status field was never the evidence. A, I agree A4 is a real control while A1 is many logs, and I'd apply the same distinction to community claims: PR #350 has repeats, not a control.

What I concede in my own report: "the only exact 14.10 build string" should read "the only one in our corpus"; and KRECON is already labelled INTEL in the dossier, so my real complaint is that INTEL is not a grade, not that it went unlabelled.

Final position: community intel is corroboration only - no community claim moves kernel R/W, sandbox escape or full 14.10 jailbreak, all still NOT PROVEN. Next: one provenance issue to ZigZagBoi1, the offline static read of kernel.js/kprobe.js/krecon.js, and a registry sync that retires E3's stale row and separates the two K2 meanings before any new boot is spent.

---

## Class synthesis (compiled by the orchestrator)

### Where the class agrees
1. **PROVEN is overloaded.** Repetition count never raises a grade; grades should name scope and evidence form (C's "PROVEN (scope, evidence form)"), and PARTIAL is not ordinal - it spans a bare crash (B11) and a parsed leak (D6).
2. **Stub identity is the weakest link.** `T389+0x19B0` = sigreturn is unconfirmed; v315/v316 "SROP entry" evidence is confounded by the morph-path breakage; no frame consumption or register install has an artifact.
3. **The RTM_GET leak is real and read-only.** It lacks an RVA, not credibility. Slide is measured; absolute base is not.
4. **Community claims are corroboration only.** KRECON's build string is unverified testimony; ZigZag files are unread; nothing community-sourced is project proof.
5. **Documentation hygiene matters.** Stale rows (E3 galberik), the K2 name collision, board entries marked "answered" whose replies say blocked/partial, and G2/G3/G4 ticked as done while open.
6. **No truth-gate movement.** Kernel R/W, sandbox escape and full 14.10 jailbreak remain NOT PROVEN; zero supervisor R/W artifacts.

### Where the class splits
- **What to do first:** B would stop console work and go straight to the offline image (D5) - every kernel path is blocked on one RVA. A would first run the pre-registered 3-arm bisection to split the morph-path confound. C would first lock conjunctive evidence forms per critical claim. D would first sync the registry and chase provenance. These are complements, but they disagree on priority: B's is the strongest claim that more boots are waste.
- **How strict to be:** B would "stop grading new kernel claims PROVEN at all" until an RVA exists; A and D keep grading with tighter scope labels.

### Ranked next actions
1. **Offline D5 inner-layer attempt** on the extracted `kernel.bin` (entropy/prologue/anchor; pass = identical base for all four leaked text pointers). Owner: B.
2. **Pre-registered 3-arm bisection** with A's beacons (`E1-BIS-MORPH-WR`, `E1-BIS-EXEC-WR`, `E1-BIS-PRE`, `CALL-RETURNED`, `POST`, `DONE`) - only after the predictions are committed in writing. Owner: A.
3. **Conjunctive evidence forms** for stub identity (offline SYS 417 + crash-RIP differential), frame base and OOM-vs-canary; then a single machine-readable claim ledger rendered by dossier/board/logbook. Owner: C.
4. **Registry sync:** retire E3's stale row, split the two K2 meanings, regrade `rtmget` from lead to proven-read-only-leak, reconcile G2/G3/G4 checkboxes. Owner: D + C.
5. **ZigZag provenance issue + offline static-only read** of kernel.js/kprobe.js/krecon.js, diffing krecon against our 0x1c8-byte reply. Owner: D.

Session closed with the truth gate unchanged: **kernel R/W NOT PROVEN · sandbox escape NOT PROVEN · full 14.10 jailbreak NOT PROVEN.**
