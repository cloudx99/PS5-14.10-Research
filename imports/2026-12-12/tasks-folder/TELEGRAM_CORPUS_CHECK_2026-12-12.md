# Telegram community corpus check - 2026-12-12

Folder: `Downloads\Telegram Desktop\testing and findings` - ~230 files, checked read-only by
five parallel agents (SubQ Savant 1.4 max effort). Nothing was executed; PEM/key files were
never opened; the xlsx was skipped at the owner's request.

Truth gate, unchanged: kernel R/W **NOT PROVEN** · sandbox escape **NOT PROVEN** ·
full 14.10 jailbreak **NOT PROVEN**. Community files are not proof; a leak is not a write;
14.22/13.60 evidence is not 14.10 evidence without a bridge.

## Headline

The corpus is **14.00 / 14.22 / 13.60 community material**. Exactly one file names 14.10:
`kstuff.elf`'s firmware-identity table (`14.10` @ offset 0x187b13) - a version string, not
offsets, symbols or a working exploit. No file provides a plaintext 14.10 kernel image,
14.10 symbols, or a kernel primitive.

## Consolidated top signals

| # | Signal | Source file(s) | Registry |
|---|---|---|---|
| 1 | Firmware table names 14.10 (with 3.21 … 14.00) | kstuff.elf | D5 lead only |
| 2 | A53 SDBGP command map: GET_MSGBUF `0x01190201`, GET_SYSHUB_TLB `0x01200111`, ADDRESS_TRANSLATION `0x01200011`, read `0x02010001`, SRAM window `0xC0000`; write gated, no proven encoding | a53_kernel_lib.h | new A53/P3 row (E1-adjacent) |
| 3 | PH[3] anchor `0x1a9500 -> 0xffffffff81c95000`; binaries J03950001 vs J04018345; KD_14.22.elf 47,651,880 B | kernel_diff_1360_1422_aktuell.md | D5 (13.60 proxy only) |
| 4 | 206 valid sysent handlers with table offsets (NR0 @0x2686f8 … NR281 @0x279c98, NR284 @0xecc890), 16-byte JMP-stub pattern; FW unlabeled | syscall_scan.txt | D8 / Track C |
| 5 | AES S-box @0x1a29de0 (13.60) vs @0x1a51940 (14.22); XTS/KMS offsets shifted | crypto_hunt_log.txt | D5 baseline |
| 6 | 14.22 SELF/auth hardening: `sceSblAuthMgrReserveMemory`, `PinExecutableMemory`, `IsPS5Title`, `GetXOFallbackList`, NPTXO selfpager, `Legacy PD Migration … verification failed` | ish_14.22_* logs | D4/D5 context |
| 7 | Hypervisor API rename 13.60->14.22: `hv_iommu_restore/unmap_pt_tmr`, `hv_iommu_dfspm_start/stop`, `hv_managed_tlb_flush`, `hv_iommu_nptxo_load_area_map/unmap` | ish_broad_security_*.log | D6/C8 context |
| 8 | APNG frame-width mismatch -> **2044 B OOB read** via drawImage/getImageData, 32-bit pointer scan | p572.html (+dup p572 (2).html) | new A-series lead |
| 9 | feGaussianBlur tempBuffer landed on a freed 768 B Canvas2D ctx -> vtable pointer leak attempt | gauss_vtbl.html | E7 |
| 10 | Bidirectional alias oracle (sentinel write -> readback -> alias idx -> reverse write) | payload.html | E7 methodology |
| 11 | `createImageData(46341,46341)` integer overflow (46341^2 > 2^31, x4 > 2^32) | payload (3).html | D4 candidate |
| 12 | 2 GB ArrayBuffer + IndexedDB put -> posix_fallocate theory | posix_fallocate.html | D4 candidate |
| 13 | KerLapse offsets block (identical V90-V103): KERNEL_BASE `0xffffffff80210000`, SYSENT `0xffffffff81093780`, POP_RAX `…804a8da9`, POP_RBX `…80475641`, ARB_WRITE `…8049703f`, SWAPGS_SYSRETQ `…8046fd14`, V103 POP_RDI `…804c0511` | V90 … V103 | D6/D4 as **unverified community claims** |
| 14 | Canvas UAF trigger family: V.55 bitmaprenderer re-entry, V56/V57 `lineWidth=1337` canary, V97.1 768 B "exactly the canvas context" | V.55, V56, V57, V97.1, canvas_uaf_1423 (V573), CVE-2026-43720 | E7 |
| 15 | 14.22 research repo: jb1422 chain (13 stages), 14.22 offsets, 5 kernel probe ELFs; its README: no working 14.22 JB, stages 9-11 BLOCKED, HV bypass closed since 14.10 | ps5-1422-research-master.zip | context |
| 16 | Embedded peer-review email: "We do not have Kernel R/W… stuck in userland with a read oracle and no write"; retracts offset 348 | Testkit Update .zip/canvas_lifecycle_testkit.html | supports C/D |
| 17 | Live log exfiltration: `/log?msg=` GET with CORS (KerLapse v69) | Kerlapse_proxy1.py | tooling |
| 18 | 14.22 kernel corpus real: release `r230580/releases/14.22 Oct 27 2026`, build J04018345, base_va `0xffffffff80200000` | vulns_1422.md, PDF, diff logs | context |
| 19 | 14.22 hypervisor ABI map: VMMCALL stubs `0xffffffff80e42a30`-`…2c00` -> HC ids 0x4,0x1f,0x5,0x6-0x9,0xa-b-c-f; magic `0xdecafe1cedc0ffee` | PS5_FW_14.22 overview PDF | future HV-diff track |
| 20 | Demo device outputs: Canvas UAF overlap reads `lineWidth = 11.12`; VTable hijack NOT achieved ("SURVIVED: VTable Hijack failed"); runs end `Status: running` | output_Test_V99/V101/V102 | E7 context |

## Contradictions caught

- KerLapse "VERIFIZIERTE OFFSETS" are internally inconsistent (`…804a8da9` vs `…80498da9`; `…80475641` vs `…80465641`) and unversioned - never enter the dossier as real addresses.
- KerLapse v1 log claims `Kernel Base 0xffffffff80210000`, 17-QWORD ROP, `[SUCCESS]` - later better-instrumented runs stop at Stage 3/9 with `hasKernelPipe is not a function`, `kernel-hook.js not loaded`, no leak.
- kdump scans produced **no verified allproc<->prologue pair**: kdump6 9 AP + 10,321 PRO hits -> 0 pairs; kdump7 pairs=0; kdump4 no VA anchor. No kernel-read claim may rest on them (D6 stays PARTIAL).
- DNS contradiction: README_TESTER says "DNS spoofing is dead"; the Foolproof guide (`dns.py`) and the Pi lab (`dnsmasq -> manuals.playstation.net`) both rely on DNS answering.
- Many files self-identify as a different version than their filename (V91 says v92; 64.1fix says v64.2; 64.1.1 and 64.3 both claim v64.3).

## Safety notes

- `DOC-20260629-WA0002.pdf` (parent folder) lists `OVRD-…` license keys tied to email addresses - credential material; not opened, not reproduced, do not circulate.
- KerLapse pages exfiltrate to `http://<proxy>:8080/log?msg=` when opened with `?proxy=` - do not open them in a browser on a networked machine.

## File inventory by group

### 1) V-series HTML exploits (43 files)

| file | verdict | note |
|---|---|---|
| V.29.0.html | NOISE | FontFace/CSSStyleRule UAF probe |
| V.55.html | SUPPORTS | earliest canvas desync re-entry; BigUint64Array 96/104 elem; length @0x10 claim |
| V25UAF.html | NOISE | FontFace UAF probe |
| v27.0 Universal.html | NOISE | FontFace UAF probe |
| v28.html | NOISE | IsoHeap probe |
| V31.html | NOISE | exact-type spray |
| V32.html | NOISE | ImageBitmap close probe |
| V32-revised.html | DUP | diagnostic revision |
| V34.0.html | NOISE | width-as-double confusion |
| v37.0.html | NOISE | ImageBitmap reclaim |
| v40.0 Code (JSC ArrayBuffer Corruption).html | NOISE | length corruption probe |
| v46.0.html | NOISE | JIT type-confusion probe (cannot fire) |
| v47.0.html | NOISE | sort() fake length |
| v48.0.html | NOISE | TypedArray.set overflow |
| v49.0.html | NOISE | ArrayBuffer length corruption |
| v50.0.html | NOISE | RegExp lastIndex race |
| v51.0.html | NOISE | JIT spray + UAF |
| V52.0.html | NOISE | WebGL buffer double-use |
| v53.0 (CSS_SVG Parser Overflow.html | NOISE | parser depth crash-only |
| V56.html | SUPPORTS | same-type canvas reclaim, lineWidth canary |
| V57.html | DUP | V56 reduced spray |
| v61 Multi-Trigger.html | NOISE | old CVEs: CSSFontSelector UAF (580f62d), CVE-2023-28205 |
| V64.1.html | NOISE | canvas UAF addrof ancestor |
| V90.html | NEW | origin of offsets block |
| V91.html | DUP | self-labels v92 |
| V91leaner.html | DUP | lean variant |
| V94.html | DUP | micro-spray |
| v95 - Density Spray.html | DUP | density spray |
| v96 - Type Confusion OOB.html | DUP | length corruption check |
| v97 - Read-Only OOB.html | DUP | read-only overlap |
| V97.1.html | DUP | 768 B victim sizing |
| V98.html | DUP | minimal read |
| V99.html | DUP | same-type spray |
| V100.html | NEW | ROP chain assembly (5 constants) |
| 100.1.html | DUP | V100, 20 ctx |
| V102.html | NEW | vtable brute-force plan |
| V103.html | NEW | new gadget `…804c0511`; 2000x768 B spray |
| 45.0.html | NOISE | precision spray |
| 64.1fix.html | DUP | self-labels v64.2 |
| 64.1.1.html | DUP | self-labels v64.3 |
| 64.3.html | DUP | second v64.3 |
| 64.5.html | DUP | self-labels v64.4 |
| Fix64.5a.html | DUP | self-labels v64.5 |

### 2) Named HTML primitives, leakers and payloads (58 files)

| file | verdict | note |
|---|---|---|
| 100.1.html | DEAD | KerLapse v100 ROP plan |
| 45.0.html | NOISE | ImageBitmap spray |
| 64.1.1.html | DUP | canvas addrof |
| 64.1fix.html | DUP | canvas addrof |
| 64.3.html | DUP | canvas addrof |
| 64.5.html | DUP | canvas addrof |
| Adress_leak.html | NOISE | skeleton, broken (undefined addLog) |
| API_FUZZING.html | NOISE | API surface fuzz |
| Arw.html | DEAD | 768 B spray, write @0x10 |
| canvas_uaf_1423.html | NEW | V573 harness; ctx ~744 -> 768 B; State+112 getTransform |
| CVE-2026-43720.html | SUPPORTS | canvas UAF + canary 7.0/1337.0 |
| DOM-to-DOM_ AudioBuffer.html | NOISE | AudioBuffer spray |
| Fix64.5a.html | DUP | canvas addrof |
| Fixed String Confusion.html | DUP | string spray |
| gauss_vtbl.html | NEW | blur tempBuffer -> freed ctx vtable leak |
| index (2).html | DUP | save()x11 vs BigUint64Array |
| Index.html | DEAD | KerLapse v86 offsets |
| Isoheap.html | SUPPORTS | FontFace UAF + CSSStyleRule spray |
| JSC OOB Primitive.html | NOISE | vague butterfly corruption |
| leak_payload.html | DUP | dummy addrof |
| leak_payload_fixed.html | DUP | same |
| leak_payload1.html | NOISE | ROP template |
| Leaker.html | DUP | FontFace UAF + B64 spray |
| LOL.html | DUP | KerLapse v88 |
| memory_probe.html | NOISE | OOM ceiling probe |
| multi_vector.html | NOISE | FW 14.22 label; 3 vectors |
| New.html | DUP | FontFace UAF |
| Newleaker.html | DUP | KerLapse v86 final |
| NewTest.html | DUP | FontFace UAF |
| NOOOM.html | DUP | KerLapse v87 |
| Ogscriptkid.html | NOISE | ImageData spray |
| Out-of-Bounds Read.html | NOISE | drawImage stale read |
| p572.html | NEW | APNG 2044 B OOB read + ptr scan |
| p572 (2).html | DUP | identical bytes |
| payload.html | NEW | bidirectional alias oracle |
| payload (2).html | NOISE | fake type confusion |
| payload (3).html | NEW | createImageData int overflow |
| Payload (4).html | DEAD | KerLapse v87 ROP |
| payload_v3_length_corruption.html | DUP | save()x11 length invariant |
| payload_v3_oracle.html | DUP | 728 B oracle |
| Pointerleaker.html | DUP | FontFace OOB read |
| posix_fallocate.html | NEW | 2 GB AB + IndexedDB theory |
| Pre-Allocation Grooming.html | DUP | KerLapse v93 |
| Precision Spray.html | DUP | Float64 spray |
| Pure JSC Shapebreak.html | NOISE | shape break attempt |
| Pure JSC Shapebreak2.html | DUP | v42 revision |
| Pure JSC String Confusion.html | DUP | rope vs Float64Array |
| Realadressleaker.html | UNREADABLE | JB1422 deps missing |
| Realadressleaknodmmys.html | UNREADABLE | JB1422 deps missing |
| RIP-Control.html | DEAD | vtable hijack, crash = claimed RIP |
| ROP-Chain.html | DUP | KerLapse v101 |
| RW.html | UNREADABLE | sysent read test, deps missing |
| Targeted Length Corruption.html | NOISE | length invariant |
| Test.html | NOISE | capability probe |
| TheLeaker.html | DUP | butterfly spray |
| VTable-Pointer.html | DEAD | v102 crash test |
| Wasm OOB Attempt.html | NOISE | wasm metadata |
| WebKit Trigger Harness.html | NOISE | 4 UAF vectors |

### 3) Kernel logs, ELFs and diffs (45 files)

| file | verdict | note |
|---|---|---|
| 1360_a53.elf | NEW | A53 firmware 13.60, 1,564,824 B, EL3/EL2/EL1 loaders, no symtab |
| a53_kdump8-1360.elf | NEW | kdump8 payload 13.60, symtab, dmap/allproc anchors |
| hypervisor_14.22.elf | NEW | 475,136 B, 1 PT_LOAD, no sections; 14.22 filename-only |
| kstuff.elf | NEW | 2,020,776 B FPKG payload; FW table includes 14.10 @0x187b13 |
| ish_13.60_aes_xts.log | NEW | AES/XTS/SBL-KMS strings, J03950001 |
| ish_14.22_aes_xts.log | NEW | parity, J04018345 |
| ish_13.60_ekpfs.log | DUP | 2 lines |
| ish_14.22_ekpfs.log | DUP | identical |
| ish_13.60_ekpfs_context.log | DUP | near-dup |
| ish_14.22_ekpfs_context.log | DUP | near-dup |
| ish_13.60_self_pfs_rif.log | NEW | 1,824 lines SELF/PFS/RIF/DPFS2 |
| ish_14.22_self_pfs_rif.log | NEW | 1,862 lines; 93 new auth/pager strings |
| ish_aes_xts_14.22.log | DUP | subset |
| ish_broad_security_13.60.log | NEW | 1,036 lines |
| ish_broad_security_14.22.log | NEW | HV IOMMU API changes |
| ish_critical_aes_xts.log | NEW | 54 lines critical path |
| ish_mailbox_hunt.log | DUP | 25 lines |
| ish_mailbox_hunt_14.22.log | DUP | identical |
| ish_mmu_search.log | NEW | A53MM/IOMMU + G6 metadata block |
| ish_nand_kernel.log | NEW | sflash/NAND/MMC strings |
| ish_sbl_kms_13.60.log | NEW | SBL/KMS/auth strings |
| ish_sbl_kms_14.22.log | NEW | +16 new, -4 |
| mmu_strings.log | DUP | subset |
| xref_1360.log | DEAD | no LEA refs |
| xref_1422.log | DEAD | no LEA refs |
| lab2_kerlapse_e95e_...log | DEAD | stops at Stage 3 |
| lab2_kerlapse_v66_...log | DEAD | stops at Stage 3 |
| lab2-kerlapse-20261209T231345Z.log | DEAD | Stage 9 no leak, kernel-hook missing |
| lab2-kerlapse-263afcc-...log | DEAD | p.ready=false |
| lab2-kerlapse-v1-...log | CONTRADICTS | claims kernel base + SUCCESS |
| a53_ioctl_log.txt | NEW | devpfs ioctl symbols + offsets |
| crypto_hunt_log.txt | NEW | S-box + XTS/KMS offsets both FWs |
| full_dump_search.txt | NEW | verify/NPDRM/PFS strings + offsets |
| hv_bypass_log.txt | NEW | TMR/HV strings + offsets |
| log_3_kdump4.txt | DEAD | no VA anchor |
| log_3_kdump6.txt | DEAD | 0 verified pairs |
| log_3_kdump7.txt | DEAD | 0 pairs |
| log_fpkgfix.txt | DEAD | nothing written |
| syscall_scan.txt | NEW | 206 sysent handlers |
| verkill.txt | DEAD | 0 patched, no PPSA01547 record |
| KernelKatio_DevLog.txt | NOISE | Unicorn simulation |
| kernel_diff_1360_1422.md | DUP | superseded |
| kernel_diff_1360_1422_aktuell.md | NEW | PH[3] anchor; mostly log noise |
| KERNELKATIO_iSH_Dokumentation...md | NOISE | simulation workflow |
| a53_kernel_lib.h | NEW | SDBGP command map |

### 4) Testkits, tooling and certs (49 files)

| file | verdict | note |
|---|---|---|
| KernelKatio-Local-v22.13.zip | DUPLICATE | host.py :8080 |
| KernelKatio-Official-StarterKit.zip | SUPPORTS | DNS 53 + proxy 8080 |
| kernelkatio-re-testkits-md-v6.zip | SUPPORTS | 4 scenario kits; TLS SAN 192.168.2.60 |
| KernelKatio-v22.15.zip | DUPLICATE | newer payload |
| KERNELKATIO_Testkit_v3 2.zip | SUPPORTS | Oracle payload + sysent scanner (KD_14.22.elf) |
| KERNELKATIO_Testkit_v4_GitHub.zip | UNREADABLE | empty |
| luka-ps5-webkitt-1422-log-streamer.zip | NEW | log_stream.py POST :8765 |
| ps5-1422-research-master.zip | research archive | full 14.22 repo; no working 14.22 JB |
| ps5-tester-1422.zip (+4 copies) | DUPLICATE | DNS 53 + proxy 8080 |
| ps5-tester-1422-en.zip (+1 copy) | DUPLICATE | EN guide |
| ps5_webkitt_1422_tester_pack.zip | SUPPORTS | DNS-only redirect (DE) |
| ps5_webkitt_1422_tester_pack-v3.zip | SUPPORTS | DNS-only (EN) |
| Testkit Update .zip | CONTRADICTS | contains peer-review email: no kernel R/W |
| Testkit-Update-v22.12.zip | NOISE | placeholder dashboard |
| Testkit_DNS_Akash.zip | SUPPORTS | DNS-only capture-all |
| Testkit_Final.zip | SUPPORTS | DNS + HTTPS 443 |
| Testkit_Final_SAN.zip | DUPLICATE | SAN cert variant |
| Testkit_v1.5.zip | NOISE | simulated trigger |
| Testkit_v2.0.tar.gz | SUPPORTS | DNS + HTTPS delivery; R/W claim unverified |
| Testkit_v3.7.zip | DUPLICATE | length-corruption payload |
| Testkit_v3.8.zip | NEW | `?size=` bmalloc sweep |
| WebKit-1422 Testkit .zip | UNREADABLE | broken heredoc .py |
| WebKit-1422-Testkit-Updated-v3.zip | NEW | TESTKIT_IP env, /gh 302 |
| host.py | SUPPORTS | static server :8080 |
| host (2).py | SUPPORTS | MITM proxy :8080 |
| local.py | DUPLICATE | HTTPS :443 |
| Luca.py | SUPPORTS | DNS + MITM |
| Lucahost.py | NOISE | references absent v25.0.html |
| Luca_proxy_new.py | DUPLICATE | MITM only |
| Luka_Proxy.py | SUPPORTS | MITM proxy |
| Matte.py | DUPLICATE | same as Luca.py |
| kerlapse_proxy.py | SUPPORTS | KerLapse v67 |
| Kerlapse_proxy1.py | NEW | v69 + /log exfil |
| Start.py | SUPPORTS | HTTPS payload server |
| Starthtmldns.py | SUPPORTS | DNS + HTTPS all-in-one |
| StartWindows.py | DUPLICATE | Windows variant |
| start_all.py | SUPPORTS | proxy :8080 |
| start_kerlapse.py | SUPPORTS | DNS + proxy |
| Start_Luka.bat | SUPPORTS | firewall rules + Luka.py |
| cert.pem / cert (2-4).pem | NOISE/DUP | contents never opened |
| key.pem / key (2-4).pem | NOISE/DUP | contents never opened |

### 5) Docs, outputs and misc (48 files, xlsx skipped)

| file | verdict | note |
|---|---|---|
| README.md | SUPPORTS | v3.6 length-corruption method |
| README_TESTER.md | CONTRADICTS | claims DNS spoofing dead |
| BEACONS.md | SUPPORTS | beacon protocol explains output_Test_*.md |
| PS5-14.22-INVITE-PACK.md | NEW | 14.22 claims: B1 leak 7/7, B2 read blocked, ~3%/~10-15% |
| PS5-14.22-INVITE-PACK (1).md | DUP | byte-identical |
| PS5-14.22-RESEARCH-INVITE.md | DUP | subset |
| PS5-Offline-Two-Port-Raspberry-Pi-Lab.md | NEW | Pi offline lab recipe |
| PS5_WebKit_14.22_Foolproof_Tester_Guide.md | SUPPORTS | dns.py + log stream 8765 |
| PS5_WebKit_14.22_Tester_README.md | SUPPORTS | v22.12 guide |
| vulns_1422.md | NEW | 14.22 offsets and deltas |
| vulns_1422 (2).md | DUP | shorter copy |
| vulns_1422_2.md | SUPPORTS | context comparison table |
| kernel_diff_1360_1422.md | NOISE | failed r2 session |
| kernel_diff_1360_1422_aktuell.md | NOISE | failed r2 session |
| KERNELKATIO_iSH_Dokumentation...md | SUPPORTS | Unicorn methodology |
| KernelKatio_DevLog.txt | SUPPORTS | simulation milestones |
| Notiz 11.12.2026 14_06_33.txt | SUPPORTS | harness recipe |
| output_Test_V100.1_20261211_231828.md | SUPPORTS | beacon run |
| output_Test_V100.1_20261211_231832.md | SUPPORTS | page loaded only |
| output_Test_V100_20261211_231822.md | SUPPORTS | beacon run |
| output_Test_V100_20261211_231826.md | SUPPORTS | page loaded only |
| output_Test_V101_20261212_002123.md | SUPPORTS | overlap 11.12, vtable failed |
| output_Test_V101_20261212_002126.md | SUPPORTS | page loaded only |
| output_Test_V101_20261212_002232.md | SUPPORTS | overlap 11.12, vtable failed |
| output_Test_V101_20261212_002235.md | SUPPORTS | page loaded only |
| output_Test_V102_20261212_005039.md | SUPPORTS | marker write, vtable failed |
| output_Test_V102_20261212_005044.md | SUPPORTS | page loaded only |
| output_Test_v91_20261211_190203.md | SUPPORTS | address hunt |
| output_Test_v91_20261211_190210.md | SUPPORTS | page loaded only |
| output_Test_v91_leaner_20261211_190217.md | SUPPORTS | lean hunt |
| output_Test_v91_leaner_20261211_190222.md | SUPPORTS | same |
| output_Test_v91_leaner_20261211_190230.md | SUPPORTS | page loaded only |
| output_Test_V92_20261211_190845.md | SUPPORTS | pre-groom 3000 buffers |
| output_Test_V92_20261211_190849.md | SUPPORTS | page loaded only |
| output_Test_v94_20261211_203138.md | SUPPORTS | micro-spray |
| output_Test_v94_20261211_203141.md | SUPPORTS | page loaded only |
| output_Test_V95_20261211_203144.md | SUPPORTS | density spray |
| output_Test_V95_20261211_203147.md | SUPPORTS | page loaded only |
| output_Test_v96_20261211_203153.md | SUPPORTS | length corruption attempt |
| output_Test_v96_20261211_203155.md | SUPPORTS | page loaded only |
| output_Test_V97.1_20261211_204900.md | SUPPORTS | read-only overlap |
| output_Test_V97.1_20261211_204904.md | SUPPORTS | page loaded only |
| output_Test_V97_20261211_204853.md | SUPPORTS | overlap check |
| output_Test_V97_20261211_204858.md | SUPPORTS | page loaded only |
| output_Test_V98_20261211_205719.md | SUPPORTS | minimal read |
| output_Test_V98_20261211_205725.md | SUPPORTS | page loaded only |
| output_Test_V99_20261211_210046.md | SUPPORTS | cleanest overlap read 11.13 |
| PS5_FW_14.22___Overview...pdf | NEW | 14.22 kernel/hv RE note |
| image_2026-12-06_20-46-57.png | NOISE | 250x31 banner, metadata only |
| DOC-20260629-WA0002._ | NOISE | absent; parent-folder PDF has OVRD keys - do not circulate |
| Grand Theft Auto VI...zip | UNREADABLE | absent from Downloads |

## What this means for the project

1. No 14.10 kernel image, symbols or primitive was obtained here - D5 stays BLOCKED, D6 stays PARTIAL, D8 UNVERIFIED.
2. The canvas UAF family (E7) gains real harnesses and an oracle methodology - worth reviewing offline.
3. The 14.22 hardening evidence (SELF pager, auth manager, NPTXO, IOMMU/TMR renames) is relevant context for Track C, not a 14.10 bridge.
4. The KerLapse offsets are unverified and internally inconsistent - keep them quarantined.
