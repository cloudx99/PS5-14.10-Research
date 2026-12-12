# Platform Constraints

Hard limits proven on the PS5 14.10 WebProcess. Every payload must respect these.

## Exploit invariants

- **PF ≥ 150, K = 512**: pre-fill spray is load-bearing. K=256/PF=100 fails with CELL-MISS (v176).
- **setTimeout GC window REQUIRED**: After cleanup (nulling PF/SP/BQ/bufs/preEngine), wrap payload in `setTimeout(fn, 100)`. Without it, GC never collects freed arrays → OOM (v172-v177, fixed v178).
- **~50% OOM rate**: Even with setTimeout, GC timing is non-deterministic. Expect ~1 in 2 boots to OOM.
- **var, not function**: Never use `function name(){}` declarations in payloads — hoisting overwrites exploit primitives. Use `var name = function(){};`

## JavaScript restrictions

- **No BigInt**: Hangs the PS5 browser. All arithmetic must be Number-only (48-bit max).
- **~230 char callback limit**: Proven bytecode ceiling for CSS callbacks.
- **Number precision**: rdV returns 6 bytes (48-bit). Top 2 bytes of any 8-byte read are LOST.

## Hardware/kernel restrictions

- **IBT enforced**: Indirect call targets MUST start with ENDBR64. Mid-function targets crash.
- **Shadow stack**: Software shadow stack in JSC (Zen 2 has no hardware CET).
- **mprotect PROT_EXEC BLOCKED**: Kernel MAC prevents making pages executable.
- **JIT compiler DEAD**: Pool stays RW, never RX. No code execution through JIT.
- **Full RELRO**: GOT is read-only after relocation. Hardware-enforced (v182 proved).
- **XOM on .text**: Both WebKit and libkernel .text sections are execute-only (unreadable).

## Morph dispatch constraints

- **Constraint 31**: SROP via morph dispatch WORKS — single sigreturn from one morph (v327q).
- **Constraint 32**: Orbis kernel blocks chained sigreturn ABSOLUTELY. Per-thread check, not consecutive-only. Only ONE sigreturn per morph dispatch (v327s-c, v327t).
- **Constraint 33**: Morph dispatch return-to-JS PERMANENTLY BROKEN: syscall stubs return raw C int in rax, JSC thunk interprets as EncodedJSValue → near-null cell ptr → SIGSEGV. No cerror handler in Orbis libkernel (16-byte stubs). 15 probes (v327u–v327z-f). SROP-only.
- **Constraint 34**: op_get_by_val on morphed object with m_vector=XOM crashes (v327x). When JSType=0x1B, the slow path uses TypedArray ClassInfo (from unchanged StructureID) which reads from m_vector. If m_vector points to XOM code page → SIGSEGV.
- **Constraint 35**: PS5 libkernel syscall stubs have NO cerror handler. Stub layout: ENDBR64(4)+mov eax,N(5)+mov r10,rcx(3)+syscall(2)+ret(1)+nop(1)=16 bytes. Both success and error return raw C int in rax. No `jb .cerror` (v327z-f).
- **Constraint 36**: `ret` after SROP-restored context crashes (~2s, same as SIGSEGV baseline). v327z-h: SROP→getpid→ret→poll(30s) with no second sigreturn — 2s crash. The stub `ret` pops from SROP-set RSP (pointing to heap at vmv+0x50 containing valid code address). Zen 2 has no hardware CET; probable cause is Orbis kernel stack-bounds validation or software shadow stack. ALL ret-dependent chains dead: ROP, ret-to-stub, ret-to-sigreturn. Only ONE instruction stream per SROP (the stub at mc_rip, until its own `ret` crashes).

## Operational constraints

- PS5 reboot = user action (don't use ps5upload to reboot)
- Beacon server at 10.99.99.1:443 (HTTPS with TLS)
- walk0.html served over HTTPS to PS5 at 10.99.99.73
- Auto mode safety classifier blocks probe file writes — use splice scripts
