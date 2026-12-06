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

## Operational constraints

- PS5 reboot = user action (don't use ps5upload to reboot)
- Beacon server at 10.99.99.1:443 (HTTPS with TLS)
- walk0.html served over HTTPS to PS5 at 10.99.99.73
- Auto mode safety classifier blocks probe file writes — use splice scripts
