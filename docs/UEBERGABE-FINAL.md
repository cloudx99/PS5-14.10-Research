# Copyright KernelKatio
# ÜBERGABE-PROTOKOLL - FINAL (21.12.2026)

Für den nächsten Agenten im neuen Chat. Alles hier steht ist gemessen, aus Quellen gelesen oder ausdrücklich als offen markiert.
Regeln: `agent-hub\OPERATOR-RULES.md` (OR-000 GOLDENE REGEL: Tool-Aufrufe NIE als Text an den Nutzer senden - nur echte Aufrufe) und `agent-hub\EVIDENCE-RULE-001.md` (Konsens ist keine Evidenz).

## 1. Umgebung
- Windows-PC des Users `skydoy`, Basis `C:\Users\skydoy`
- Node v24, Python 3.15, Zig 0.17 als C-Compiler (`C:\Users\skydoy\AppData\Local\Python\pythoncore-3.15-64\Lib\site-packages\ziglang\zig.exe`), Semgrep (`...\Scripts\semgrep.exe`), Pillow 13, WSL Ubuntu (kein gcc, kein passwortloses sudo)

## 2. Infrastruktur
- **Bridge**: `ps5-bridge\bridge-portable.js`, `127.0.0.1:8087`, Token `dl-8f2c1a97e4`
- **Öffentlich**: `https://plymouth-spoken-isbn-carnival.trycloudflare.com` (Quick-Tunnel, ändert sich bei Neustart!)
- **Tunnel**: `ps5-bridge\cloudflared.exe tunnel --url http://127.0.0.1:8087 --no-autoupdate`
- **Harness**: `ps5-bridge\Kerlapse_beta3_full.html` (aktuell ~855 KB), ausgeliefert als `/k/dl-8f2c1a97e4/Kerlapse.html`
- **PS5-Seite**: `C4.py` in iSH auf dem iPhone von Kernel Katio holt die Harness von der Bridge
- **Agenten-Hub**: `agent-hub\` - `agentlink.js` (Daemon, zeichnet alles in `agentlog.jsonl` auf), `inbox/outbox.jsonl`, `groupchat.js` (Gruppenchat mit OVERDRIVE), `hypotheses.jsonl` + `hre.js` + `knowledge-base.jsonl`
- **Hintergrunddienste die liefen**: Bridge, Tunnel, agentlink

## 3. PS5-Bedienung
- Ein Befehl pro Bridge-Slot; `pendingCmd` vor dem Senden prüfen
- Befehle im Harness: Registry-JSON `{"fn":"name","args":[...]}` oder `eval:<js>` (eval nur mit Prefix)
- Page-Tod = Reboot (Controller OK drücken / Seite neu öffnen); alle Cursor sind persistent (localStorage)
- Polling schaltet sich gelegentlich selbst aus -> Button "Shell Polling: ON" oder Reload
- Vor jedem UAF-Arm frische Page laden (WebProcess frisch) - erhöht Überlebensrate messbar

## 4. In dieser Session gebaute Harness-Arme (Registry-Namen)
- `KL_V24970` / `KL_V24971` - FontFace-Carrier-Census (+late-use): `kl_v24970_run`, `kl_v24971_run`
- `KL_PTR_HUNTER` - Band-Klassifikation (`jsc` 0x10, `ps5-userland` 0x1-0xf, `macos` 0x7ffx, `kernel` 0xffff8+): `kl_ptr_findings`
- `state_corrupt_control` - Kontrollarm (`__SCC_MODE` = no-trigger | no-spray)
- `state_corrupt_v2` - exaktes Drei-Feld-Orakel (randomisierte Basis) + E2-Bidirektionalitäts-Test
- `serializer_reentrancy_uaf` - H9b-Leiter (order A/B/C, popstate)
- `v25007` - Mutation-Event-Präsenz; `v25008`-`v25013` - Mutation-Reentrancy; `v25014` destruktiv
- `v25015` - H12 (stale ctx aus iframe)
- `v25016` - GIF-Frame-Rect-OOB (cfg über `__V16_CFG`)
- `v25017` - State-Realloc-Desync (cfg über `localStorage v17_mode/v17_saves`)
- `marker_rip_oracle` - exakter Reclaim + RIP-Band-Klassifikation inkl. Rohbyte-Kanälen
- `w2_pattern_resize` - CanvasPattern nach Quell-Resize
- `e4_read_control` - Read-Pfad-Kontrolle
- `worker_font_uaf_carrier` - Worker-Carrier-Census
- `v25071` - WebP-Frame-Rect-Mismatch (Container-Generator in JS)
- `[JS-ERROR]`-Dedupe im globalen Fehler-Handler

## 5. Ergebnisse (Kernzahlen)
- **Klassen-Matrix: 384/384 komplett.** SUMMARY am Ende: `yes=10 sameTypeHits=0 crossSize=31 artifactReads=0`, 121 persistierte Zeilen. Reclaims u.a. canvas-ctx bei cls 1024-2048 und 7680 (marker 33916..38710, 47700).
- **Same-Type-Reclaim 768B canvas-ctx**: exakt per Drei-Feld-Orakel bestätigt (idx 4/6/12/17/19/20 je Lauf, randomisierte Basis), und **bidirektional bewiesen** (E2: Owner schreibt 48911.111, Alte Referenz liest identisch -> BIDIRECTIONAL-YES).
- **K6 method_uaf: 24/24** (23 Page-Tode; survivor idx=23 = bitmap:rect).
- **K7 ab_class: 48/48** (survived=16, kein Reclaim über AB 640-896).
- **KL_V24970/V24971**: 2000x AB(192), hits=0, partial=0; Worker-Carrier: winners=0.
- **Mutation-Familie**: V25007 positiv (DOMNodeInserted/DOMSubtreeModified/DOMCharacterDataModified/DOMNodeRemoved feuern; DOMAttrModified nicht); V25008-14 Reentrancy ausführbar, destruktiv überlebt, nicht brechbar.
- **marker_rip_oracle**: Reclaim idx=12 bestätigt, keine RIP-artigen Werte in numerischen oder Rohbyte-Kanälen.
- **W2 Pattern-Resize**: foreign=0 (negativ).
- **E4**: Positivkontrolle auf stale Alias ist unmöglich (4/4 Tod) - Read-Pfad-Validität stattdessen durch E2 belegt.
- **V25017**: alle Varianten inkl. plain-Array sterben -> stale-Alias-Lethalität, kein Realloc-Beweis.

## 6. H&RE-Stand (`node hre.js` -> 0 Regelverstöße)
- **confirmed:** H4 (Wrapper hält CSSFontFace per Ref), H8 (Werte-Orakel reproduzierbar, Slot nichtdeterministisch)
- **refuted:** H1 (survivor=bitmap:rect), H2 (State-Buffer keine Kontrolle), H5 (Page-Tod nicht typ-diagnostisch), H6 (PointerProbe.matrix tötet), H13 (v17 nicht Realloc)
- **inconclusive:** H3 (Marker-Reclaim), H7 (state_corrupt fragil), H9 (Serializer-Reentrancy, kein UAF nachgewiesen)
- **offen:** H10/H11 (statische WebKit-Audit-Funde), H12 (CSSFontSelector.cpp:515 Null-Check fehlt, ein Weg widerlegt)

## 7. WebKit-Erkenntnisse
- **616.1.27.211 echte Header** (`pointer-hunter\webkit616\`): `FontFace` hat `Ref<CSSFontFace> m_backing` (+0x30 laut Dossier) und `UniqueRef<LoadedPromise>`; `CSSFontFace` hat u.a. `Vector<UnicodeRange>`, `Vector<unique_ptr<CSSFontFaceSource>>`, `WeakHashSet<Client>`, `WeakPtr<FontFace>`, `Timer m_timeoutTimer` -> **die "192 B"-Behauptung ist aus den Headern nicht haltbar**; exakte sizeof braucht den PS5-Build.
- Semgrep-Hunt (`pointer-hunter\`): keine gespeicherten `[this]`-Lambdas in der FontFace/Canvas-Familie, keine rohen RefCounted-Member, kein manuelles ref/deref/delete. Regeln verifiziert gegen `rule-test.cpp`.
- TZone/IsoHeap: laut 7617-Quellen ist für PlayStation `USE_ISO_MALLOC` OFF -> die Isolationsthese ist quellenmäßig nicht belegt (Prüfer-Verdikt UNBELEGT).
- libpas: Quellcode sagt für PlayStation aktiv (`BUSE_LIBPAS 1`), ein Dossier behauptet OFF - unentschieden.

## 8. Kernel / Hypervisor (statisch)
- Kernel `KD_14.22.elf`: Base `0xffffffff80210000`, **sysent `0xffffffff810aa950`** (stride 48, narg-Test 7/7), allproc `0xffffffff837c9ea0`, zombproc `0xffffffff837c9e28`, prison0 `0xffffffff82e36fe0`, allprison_lock `0xffffffff83fd6b70`, syscallnames native `0xffffffff82e2f7c0` / compat `0xffffffff8278c280`, Canary-Kandidat `0xffffffff82f982c8`
- SDK-Gegenprobe bit-exakt: Base+RVA(allproc) = gefundene Adresse; kernelData `0x00CE0000` = Segment-2-Start
- HV `HV_14.22.elf`: SVM, Base 0, Syscall-Tabelle `0xc008`, Dispatcher `0x79c0`, memmap-Handler `0xa050` mappt Gast-Adressen identisch in die NPT **ohne Gast-Grenzenprüfung** (Erreichbarkeit = VMMCALL-Freigabe, unbekannt)
- `ps5-bridge\af_route_probe.c`: kompiliert sauber (Zig), NICHT gelaufen - elfldr braucht Kernel-Rechte

## 9. Offene Aufgaben (priorisiert)
1. **`v25078`-Range-Sweep** (Punkt 1 der letzten Anweisung): Code liegt bereit in `ps5-bridge\v25078-arm.txt` - muss noch in die Harness gespliced, in ARMS/NAMES registriert, syntaxgeprüft und gefahren werden. Sweep 96-240, 8/16-bit, try/catch, zählt `consulted/not/errs`.
2. **W1 RefCount-Asymmetrie** (stärkster Hebel, von Agent Rot 35 %): Overlap herstellen, RefPtr-Feld via Alias beschreiben, Wrapper per GC zerstören -> doppeltes Unref -> UAF.
3. **`v25071` WebP-Container debuggen**: Arm läuft, aber alle Frame-Mismatch-Varianten `load:error`, Kontrolle `load:ok`. Der Container-Bau in JS ist ungültig (RIFF/ANMF/VP8L) - lokal mit `ps5-bridge\test_webp.js` + Pillow nachziehen, bevor er auf die Konsole geht.
4. W3/W4/W5 (Serializer-Detach, BYOB-Detach, Finalizer-Fenster) - ungetestet.
5. sfRun um range-validate erweitern (in-range vs out-of-range measureText).
6. Scanner-Phasen 2-4: Phase 1 blockiert das iPhone minutenlang - nur mit besserem Plan wiederholen.
7. 13.60-Kalibrierung: hier nicht möglich (kein 13.60-Dump).

## 10. Lehren / Fallstricke
- Tool-Markup als Text senden ist der häufigste Fehler dieser Session (OR-000) - nur echte Aufrufe.
- Page-Tod ist NICHT typ-diagnostisch (H5): canvas-ctx (gleiche Allokation) stirbt in manchen Klassen und überlebt in anderen.
- `state_corrupt`-idx ist eine Heuristik (`Math.round(lw-MB)`); `readback-dash` beweist nichts - die Owner-Reads beweisen Shared State.
- Bereichsprüfung an `spray.length` binden, nie an Literale (gefundener Bug: `a < 20` bei 32 Sprays).
- Kanonische NaNs vor Pointer-Klassifikation ausschließen (0x7ff8... wäre sonst "userland").
- Stale Alias-Methodenaufrufe sind praktisch immer tödlich; nur ein gültiger Reclaim macht Reads lesbar.

## 11. Datei-Inventar
- `ps5-bridge\`: Harness, Bridge, cloudflared, `REPORT-2026-12-21.md` (GitHub-Report), `HANDOVER-2026-12-21.md` (älter), dieses Protokoll, `af_route_probe.c`, `v25071-arm.txt`, `v25078-arm.txt`, `test_webp.js`, `check-scripts.js`, `C2.py`, Tests (`v24970-test.js`, `ptrband-test.js`)
- `agent-hub\`: Daemon + Logs + H&RE + Regeln + Runner (`k-runner.ps1`, `matrix-runner.ps1`, `groupchat.js`, `hre*.js`)
- `pointer-hunter\`: Semgrep-Regeln, WebKit-Slices (main + 616), `OVERNIGHT-FINDINGS.md`, `README.md`
