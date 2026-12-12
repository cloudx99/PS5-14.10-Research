# Q195d GOT Dump — 2026-12-01

## Boot context
- vt = 0x841ce9b28
- gBase = vt + 0x106000
- T389 = 0x83a43ac10, T374 = 0x83a43a890

## Breakthroughs
- **sendBeacon body WORKS** — server received "Q195D_BODY_PAYLOAD" via `navigator.sendBeacon(url, body)`
- XHR POST fired but server didn't receive it (same CORS/TLS issue as fetch)
- **Data exfil channel confirmed**: sendBeacon(url, body) = arbitrary data out

## GOT[0..44] values

| Index | Value | Notes |
|-------|-------|-------|
| G0 | 0x80c6a8e10 | Module A |
| G1 | 0x80c6b8710 | Module A |
| G2 | 0x80c69e640 | Module A |
| G3 | 0x80c6c7dd0 | Module A |
| G4 | 0x80c699740 | Module A |
| G5 | 0x80c6c1d60 | Module A |
| G6 | 0x80c6c2040 | Module A |
| G7 | 0x80c6c21c0 | Module A |
| G8 | 0x80c6c20f0 | Module A |
| G9 | 0x80c6b8ee0 | Module A |
| G10 | 0x80c6b8e50 | Module A |
| G11 | 0x80c6c16b0 | Module A |
| G12 | 0x80c71aba0 | Module A — outlier, +0x50000 from cluster |
| G13 | 0x80c6ccb60 | Module A |
| G14 | 0x80c6b9260 | Module A |
| G15 | 0x80c6c2010 | Module A |
| G16 | 0x80c6c21a0 | Module A |
| G17 | 0x80c6c20c0 | Module A |
| G18 | 0x80c69e820 | Module A |
| G19 | 0x80c6a4270 | Module A |
| G20 | 0x80c6999e0 | Module A |
| G21 | 0x80c69d420 | Module A |
| G22 | 0x80c6c0150 | Module A |
| G23 | 0x80c6c1eb0 | Module A |
| G24 | 0x80c6b7a80 | **0x10-spaced run start** |
| G25 | 0x80c6b7a90 | +0x10 |
| G26 | 0x80c6b7aa0 | +0x10 |
| G27 | 0x80c6b7ab0 | +0x10 |
| G28 | 0x80c6b7ac0 | +0x10 — probable PLT/stub table |
| G29 | 0x80c6b1650 | Module A |
| G30 | 0x80c6b1a70 | Module A |
| G31 | 0x80c6b1110 | Module A |
| G32 | 0x80c6b1250 | Module A |
| G33 | 0x80c6b1340 | Module A |
| G34 | 0x80c69e700 | Module A |
| G35 | 0x80c6982e0 | Module A |
| G36 | 0x80c69fa80 | Module A |
| G37 | 0x80c683fb0 | +0x10 pair |
| G38 | 0x80c683fc0 | +0x10 pair |
| G39 | 0x80c6b15c0 | Module A — LAST before boundary |
| G40 | 0x821b60ce0 | **Module B** — +0x150EF720 jump |
| G41 | 0x821b5b8f0 | Module B |
| G42 | 0x821b680e0 | Module B |
| G43 | 0x821b67590 | Module B |
| G44 | 0x821b64a50 | Module B |

## Module mapping
- **Module A** (G0-G39): 0x80c68xxxx – 0x80c71xxxx — likely libSceWebKit2 or libc
- **Module B** (G40-G44): 0x821b5xxxx – 0x821b6xxxx — different library
- **Syscall stubs** (T374, T389): 0x83a43xxxxx — yet another module (libkernel)

## Patterns
- G24-G28: sequential 0x10-byte spacing — PLT stub table or thunk array
- G37-G38: 0x10 pair
- G12: outlier at 0x80c71aba0 — maybe a different section of Module A
