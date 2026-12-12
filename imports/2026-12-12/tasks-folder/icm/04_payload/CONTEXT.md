# Stage 4: Payload

**Status: BLOCKED on Stage 3**

Use SROP to execute a useful payload: mmap RWX, write shellcode, run it.

## Inputs

- Stage 3 output: reusable SROP template for arbitrary syscalls
- `../_shared/addresses.md`
- Payload goals (defined by research objectives)

## Process

1. Use SROP to call `mmap(NULL, size, PROT_RWX, MAP_ANON|MAP_PRIVATE, -1, 0)` → get RWX page
2. Write shellcode to RWX page via arbitrary write primitive
3. Use SROP to set rip to RWX page → execute shellcode
4. Shellcode does: open socket, connect back, exec shell (or: load ELF, patch kernel, etc.)

## Alternative payloads (no mmap)

If mmap with PROT_EXEC is blocked (like mprotect):
- Chain multiple syscalls via repeated sigreturn
- Use existing RX gadgets (ROP chain built from GOT stubs)
- Pivot to kernel exploit via syscall vulnerability

## Outputs

- Arbitrary code execution in the WebProcess
- Or: kernel R/W via syscall chain
- Or: ELF loader execution

## Check

- Reverse shell connects back to PC
- Or: beacon confirms payload completed all stages
- Or: kernel memory read/write demonstrated
