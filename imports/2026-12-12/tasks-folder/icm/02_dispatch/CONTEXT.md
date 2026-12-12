# Stage 2: Dispatch

**Status: ✅ DONE (v199, 2026-12-06)**

Find a way to redirect code execution to a controlled address (GOT entry).

## Solution

Overwrite InternalFunction+0x10 (m_nativeFunctionForCall). The LLInt reads this field for dispatch on every fn() call. Confirmed by writing NULL → crash (v199). Butterfly identity: [-2]=Object, [-3]=Function, [-4]=Array.

**Why v191–v196 showed NOHIT**: close() returns `int -1` → RAX=0x00000000FFFFFFFF (cell pointer type in JSValue), NOT 0xFFFF0000FFFFFFFF (integer -1). The `r === -1` check failed on type tag mismatch. Dispatch WAS working the entire time.

## Inputs

- Stage 1 outputs: arbitrary R/W, known addresses (VT, gBase, wkB, T389, G374)
- `../_shared/addresses.md`
- `../_shared/constraints.md`
- `../_shared/primitives.md`

## Process

Find a writable function pointer or dispatch mechanism that, when overwritten, causes the CPU to jump to a GOT entry (T389 or G374) with controlled arguments.

## Approaches tried

| Approach | Probes | Result | Why it failed |
|----------|--------|--------|---------------|
| NE dispatch (overwrite ne+0x28) | v155–v180 | ❌ DEAD END | Objects are ProgramExecutable (JSType=8), not NativeExecutable. Push ignores ne+0x28. |
| GOT overwrite | v181–v182 | ❌ DEAD END | Full RELRO hardware-enforced. Write to GOT page faults. |
| Data section scan | v183 | ❌ DEAD END | GOT ends at ~[400-500]. Everything past GOT is zero — no function pointers in .data |
| JSType=7 (NativeExec) scan | v184 | ⏳ PENDING | Dense scan of 24 addresses across 7 blocks + C2 pointer targets |

## Open approaches (not yet tried)

1. ~~Writable .data function pointers~~ — ELIMINATED (v183: .data is all zeros)
2. **Vtable redirect through FontFace** — modify h0[0..7] to fake vtable, redirect CSS oracle dispatch
3. **JIT entry point redirect** — overwrite JIT code ptr in heap object to RX GOT address
4. **JSFunction → NativeExecutable traversal** — follow object graph to find actual NativeExecutable for a callable function
5. **WebAssembly RWX pages** — if Wasm creates executable pages, write shellcode there
6. **Stack smash** — find thread stack, overwrite return address

## Outputs (when done)

- A reproducible way to call T389 or G374 from JavaScript
- Knowledge of rdi (first argument) at the call site
- Proof: beacon showing non-normal return value or controlled side effect

## Check

- Safety dispatch (T389/close): call returns EBADF (-1), not normal function result
- Sigreturn dispatch (G374): controlled crash or register state change
- Must survive restore (X() after dispatch) — no corruption of exploit state

## Key constraint

Target must start with ENDBR64 (IBT enforced). All GOT entries (syscall stubs) qualify.
