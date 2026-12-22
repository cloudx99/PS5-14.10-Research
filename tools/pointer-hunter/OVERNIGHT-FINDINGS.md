# OVERNIGHT-FINDINGS

## 2026-12-21 - Overnight-Audit 1: WebKit-Quellcode-Scan (Semgrep, lokal)

Kontext: PS5 ist aus - keine Konsolen-Tests. Nur Quellcode-Download + statische Analyse.
Arbeitsverzeichnis: `C:\Users\skydoy\pointer-hunter\webkit\` · Scan-Output: `C:\Users\skydoy\pointer-hunter\semgrep-overnight1.json`

### (a) Geladene Dateien (raw.githubusercontent.com, WebKit/WebKit main)

| Pfad | Lokal | Groesse | Status |
|---|---|---|---|
| Source/WebCore/platform/graphics/FontCache.cpp | FontCache.cpp | 15476 B | OK |
| Source/WebCore/platform/graphics/FontCache.h | FontCache.h | 12428 B | OK |
| Source/WebCore/css/StyleResolver.cpp | - | - | **404** |
| Source/WebCore/html/canvas/CanvasStyle.cpp | CanvasStyle.cpp | 6685 B | OK |
| Source/WebCore/html/canvas/CanvasStyle.h | CanvasStyle.h | 5785 B | OK |

**Korrigierter Pfad:** `Source/WebCore/css/StyleResolver.cpp` existiert nicht mehr. GitHub-Suche (Contents-API von WebKit/WebKit) fand: **`Source/WebCore/style/StyleResolver.cpp`** (42493 B, komplett geladen - unter der 300-KB-Grenze, kein Kuerzen noetig).

### (b) Semgrep-Lauf

- Kommando: `semgrep scan --config webkit-rules.yml webkit --quiet --json`
- Ergebnis: **95 Treffer**, davon **51 WARNING** (severity != INFO) und **44 INFO** (`webkit-refptr-deref-without-check`, nur gezaehlt).
- 15 Fehler-Meldungen: 1 Regel-Parsefehler + 14 PartialParsing (WebKit-Makros wie `LIFETIME_BOUND`, `NOESCAPE` o.ae. brechen den C++-Parser lokal ab). Folge: In den betroffenen Regionen koennen Treffer fehlen - die Zahlen sind eine Untergrenze.

**Regel-Defekt (bestehend, nicht neu):** `webkit-raw-ptr-member-refcounted` parst nicht: `Invalid pattern for C++: Stdlib.Parsing.Parse_error` fuer `$T* $F;` innerhalb `class $C { ... };`. Die Regel feuert nie (0 Treffer). Derselbe Fehler steht bereits in `semgrep-out.json`, `semgrep-out2.json`, `semgrep-out3.json` - vorbestehend. Moegliche Korrektur: `$T *$F;` bzw. `$T * $F;` als Deklarationsmuster.

**Regel-Uebermatch (neu beobachtet):** `webkit-lambda-this-capture` matcht **alle** Lambdas - auch `[](auto& set)` ohne jeden Capture und `[&]`/`[&state]`/`[x = ...]`-Captures. **0 von 49 Treffern** haben einen literalen `[this]`-Capture. Die Trefferzahl ist damit kein UAF-Signal; erst die Klassifikation "gespeichert vs. sofort ausgefuehrt" unterscheidet.

#### Warnungen: 49x webkit-lambda-this-capture

Klassifikation: **S** = gespeichert (async/Container/Member), **I** = sofort ausgefuehrt. Beleg jeweils aus dem Code.

| Datei:Zeile | Code | Kl. | Beleg |
|---|---|---|---|
| CanvasStyle.h:72 | `[&](const Color& color) { return visitor(...); }` | I | inline an `WTF::switchOn(m_style, ...)` in `visit()`; keine Speicherung |
| CanvasStyle.h:75 | `[&](const Ref<CanvasGradient>& gradient)` | I | dito |
| CanvasStyle.h:78 | `[&](const Ref<CanvasPattern>& pattern)` | I | dito |
| CSSFontFace.cpp:175 | `[] (const Ref<StyleRuleFontFace>& connection)` | I | stateless, inline an `switchOn` in `cssConnection()` |
| CSSFontFace.cpp:186 | `[&](CSSFontFaceClient& client)` in `iterateClients` | I | `iterateClients` (Z.67-74): `NOESCAPE`, kopiert Clients, ruft `callback(client)` synchron in der Schleife |
| CSSFontFace.cpp:218/245/298/317/346/363/379/397/415/433 | `[&]` in `iterateClients` | I | dito - Callback wird nur waehrend des Aufrufs verwendet |
| CSSFontFace.cpp:521 | `[&]` in `iterateClients` | I | dito |
| CSSFontFace.cpp:677 | `[&]` in `iterateClients` | I | dito |
| CSSFontFace.cpp:854 | `[&]` in `iterateClients` | I | dito |
| CSSFontFace.cpp:274 | `auto resolveAngle = [](auto& angle)` | I | stateless, lokale Variable, Aufruf Z.282 im selben Scope |
| CSSFontFace.cpp:307 | `[](auto& rangeValue)` in `WTF::map` | I | stateless, `map` fuehrt synchron aus |
| CSSFontFace.cpp:861 | `[&](auto& source)` in `std::ranges::all_of` | I | all_of prueft synchron |
| FontCache.cpp:202 | `std::call_once(onceFlag, [checkedThis = CheckedPtr { this }]() {...})` | **S** | einmalig gespeichert im **static** `once_flag`; `CheckedPtr` haelt FontCache **nicht** am Leben (kein Ref) |
| FontCache.cpp:258 | `[&]` in `m_fontDataCaches->data.ensure(...)` | I | `ensure` ruft den Erzeuger-Block synchron nur bei neuem Key |
| FontCache.cpp:334 | `[&platformData]` in `ensure(...)` | I | kein this-Capture; synchron in `ensure` |
| FontCache.cpp:410 | `auto add = [&] (ASCIILiteral name, ...)` | I | lokale Variable, Aufrufe Z.414-418 im selben Scope |
| FontFaceSet.cpp:190 | `[scriptExecutionContext = CheckedPtr { scriptExecutionContext() }] (...)` | I | `Vector::map` fuehrt synchron pro Element aus; Capture ist CheckedPtr, nicht this |
| FontFaceSet.cpp:278 | `queueTaskKeepingObjectAlive(*this, ..., [](auto& set) {...})` | **S** | als Task gequeued (async), aber **kein** this-Capture; `queueTaskKeepingObjectAlive` schuetzt das Objekt per Ref |
| CanvasRenderingContext2DBase.cpp:1696 | `[&state] (GraphicsContext& context)` in `path.strokeContains(...)` | I | inline, synchron waehrend `strokeContains` |
| CanvasRenderingContext2DBase.cpp:1956 | `[&](Ref<CanvasElementImage>& elementImage)` | I | inline an `switchOn` in `size()` |
| CanvasRenderingContext2DBase.cpp:2155 | `auto draw = [&](...)` | I | lokale Variable, Aufruf Z.2163/2172/2175 |
| CanvasRenderingContext2DBase.cpp:2166 | `[&]` in `fullCanvasCompositedDraw(...)` | I | Helfer ruft `draw(buffer->context(), adjustedDest)` Z.2772 synchron auf |
| CanvasRenderingContext2DBase.cpp:2250 | `auto draw = [&](...)` | I | lokale Variable, Aufruf Z.2263/2272/2275 |
| CanvasRenderingContext2DBase.cpp:2266 | `[&]` in `fullCanvasCompositedDraw(...)` | I | dito (Aufruf Z.2772) |
| CanvasRenderingContext2DBase.cpp:2363 | `[&]` in `fullCanvasCompositedDraw(...)` | I | dito |
| CanvasRenderingContext2DBase.cpp:2419 | `auto draw = [&](...)` | I | lokale Variable, Aufruf Z.2457/2466/2469 |
| CanvasRenderingContext2DBase.cpp:2429 | `auto paintCurrentFrame = [&](...)` | I | verschachtelt in `draw`, synchron aufgerufen |
| CanvasRenderingContext2DBase.cpp:2460 | `[&]` in `fullCanvasCompositedDraw(...)` | I | dito |
| CanvasRenderingContext2DBase.cpp:2519 | `[&]` in `fullCanvasCompositedDraw(...)` | I | dito |
| CanvasRenderingContext2DBase.cpp:2605 | `auto isValidRect = [](const FloatRect& rect)` | I | stateless, Aufruf Z.2614 |
| CanvasRenderingContext2DBase.cpp:2639 | `auto canvasTransform = [&] {...}();` | I | IIFE - sofort invoziert |
| CanvasRenderingContext2DBase.cpp:3641 | `FloatRect textRect = [&] () {...}();` | I | IIFE |
| CanvasRenderingContext2DBase.cpp:3673 | `auto drawText = [&](...)` | I | lokale Variable, Aufrufe Z.3720/3723/3754/3796/3801/3807 |
| CanvasRenderingContext2DBase.cpp:3730 | `auto drawShadowAndMaskedFill = [&] {...}` | I | lokale Variable, Aufrufe Z.3769/3774/3777 |
| CanvasRenderingContext2DBase.cpp:4172 | `[language = effectiveLanguage()](FontCascadeDescription& description)` | I | inline an `Font::update(...)`; Capture ist Wert, nicht this |
| CanvasRenderingContext2DBase.cpp:4186/4200/4215/4229 | `[&](FontCascadeDescription& description)` in `protect(...)->update(...)` | I | `update()` wendet den Block synchron auf die Beschreibung an |
| StyleResolver.cpp:569 | `[&](const auto& styleRuleKeyframe)` in `removeFirstMatching(...)` | I | inline, synchron waehrend der Suche; keine Speicherung |

**Fazit Lambdas:** 47/49 sofort ausgefuehrt (keine Lebenszeit-Frage). 2/49 gespeichert:
- `FontCache.cpp:202` - einziger gespeicherter Pointer-Capture: `CheckedPtr{this}` im static `once_flag`. Haelt nicht am Leben. Da FontCache ein Prozess-Singleton ist, praktisch unkritisch; theoretisch fault `platformInit` bei ersetztem Singleton nie erneut (once_flag statisch).
- `FontFaceSet.cpp:278` - async Task, aber ohne this-Capture und mit Lifetime-Schutz via `queueTaskKeepingObjectAlive`.

#### Warnungen: 2x webkit-raw-from-smartptr-get-into-member

| Datei:Zeile | Code | Bewertung | Beleg |
|---|---|---|---|
| StyleResolver.cpp:147 | `m_parentStyle = parentStyle.get();` | **kein UAF** | Z.148 direkt danach: `m_ownedParentStyle = WTF::move(parentStyle);` - Ownership wandert in das Member; `m_parentStyle` ist ausserdem `CheckedPtr<const Style::ComputedStyle>` (Z.160), kein roher Pointer |
| StyleResolver.cpp:897 | `CheckedPtr targetScope = entry.targetScope.get();` | **kein UAF** | Ziel ist eine lokale `CheckedPtr` (kein Member), nur innerhalb der einen Schleifen-Iteration benutzt (Z.898-902) |

#### INFO (nur gezaehlt)

44x `webkit-refptr-deref-without-check` - Rauschen per Regel-Definition (Invarianten wie `m_*`-Member nach `protect()`/Null-Check), nicht ausgewertet.

### Ehrliche Gesamteinschaetzung

Der Scan der neuen Dateien liefert **keine echten UAF-Kandidaten**: alle 51 WARNING-Treffer sind nach Code-Beleg entweder sofort ausgefuehrt (47 Lambdas), durch Ownership/CheckedPtr abgesichert (2x `.get()`) oder gespeichert-aber-geschuetzt (FontFaceSet:278). Der einzige gespeicherte Pointer-Capture ohne Keep-Alive ist `FontCache.cpp:202` (CheckedPtr im static once_flag). Das Hauptsignal dieses Laufs ist Regel-Qualitaet: die Lambda-Regel uebermatcht komplett (0/49 literale `[this]`-Captures) und die raw-ptr-Regel parst seit mindestens drei Laeufen nicht.

### Abgeleitete Hypothesen

H10, H11 - siehe `C:\Users\skydoy\agent-hub\hypotheses.jsonl` (Details dort).

hre.js-Pruefung (C:\Users\skydoy\agent-hub): `11 Hypothesen, 2 bestaetigt, 0 Regelverstoesse` (Exit 0).


## Regel-Reparatur + Verifikation (2026-12-21T03:36:08.7388569+00:00)

- **Defekt 1 behoben:** webkit-raw-ptr-member-refcounted parste nicht (\* \; = Multiplikation fuer den C++-Parser) -> jetzt pattern-regex mit laengster Alternative zuerst.
- **Defekt 2 behoben:** webkit-lambda-this-capture uebermatchte (0/49 hatten literales [this]) -> jetzt pattern-regex auf echte [this]-Captures.
- **Verifikation gegen rule-test.cpp** (Positiv/Negativ-Sample): raw-ptr-member 2 POS (Zeile 3,4) / 0 NEG; lambda [this] 1 POS (Zeile 8) / 0 NEG ([&],[ ]); manual-ref 1 POS (Zeile 14). Alle Regeln feuern korrekt, keine False Positives auf den Negativen.
- **Korrigierter Scan ueber webkit/:** 46 Treffer = 44 INFO-RefPtr-Derefs + 2 raw-from-smartptr (StyleResolver.cpp:147/897, laut Code-Analyse kein UAF: CheckedPtr + sofortiges WTF::move bzw. lokal). Lambda- und raw-member-Regel: 0 echte Treffer nach Korrektur.


## Overnight-Audit 2 (2026-12-21T05:27:52.3597127+00:00)

- **Geladen:** CSSCanvasValue.cpp/.h, Font.h, Font.cpp (FontCascade existiert in main nicht mehr - 404 in platform/graphics, rendering, fonts; alternativer Pfad ueber GitHub-Contents-API verifiziert).
- **Scan:** 49 Treffer = 47 INFO-RefPtr-Derefs + 2 raw-from-smartptr (StyleResolver.cpp:147/897 - bereits als harmlos belegt: CheckedPtr + sofortiges move bzw. lokal).
- **Keine neuen echten Warnungen.** Lambda-, raw-member- und manual-ref-Regel: 0 Treffer nach Korrektur.
- **Neue Hypothesen:** keine - ohne echte Findings keine Ableitung (Regel: nur durch Messdaten gedeckt).


## Overnight-Audit 3 (2026-12-21T07:28:08.1028951+00:00)

- **Geladen:** CSSFontSelector.h/.cpp, CanvasGradient.h/.cpp, CanvasPattern.h/.cpp.
- **Scan:** 65 Treffer = 60 INFO + 5 Warnungen.
- **Bewertet (mit Datei:Zeile):**
  - CSSFontSelector.cpp:298 - FALSCH-POSITIV: 'RefPtr context = m_context.get(); if (!context) return;' - uebliches WebKit-Muster mit Null-Check, RefPtr haelt den Kontext am Leben.
  - CSSFontSelector.cpp:515 - ECHTER Kandidat: 'RefPtr context = m_context.get(); if (!context->settingsValues()...)' - KEIN Null-Check vor Deref, obwohl m_context ein WeakPtr<ScriptExecutionContext> ist (CSSFontSelector.h:124) und die Klasse ActiveDOMObject ist (kann Kontext ueberleben). Zeile 298 zeigt, dass der Check anderswo gemacht wird.
  - CSSFontSelector.cpp:236 - UNBELEGT: 'm_cssFontFaceSet->add(fontFace.get());' - braucht CSSFontFaceSet.h, um zu entscheiden ob add() Ref<CSSFontFace> erwartet (dann ok) oder einen rohen Zeiger haelt.
  - StyleResolver.cpp:147/897 - bereits belegt harmlos.
- **Neue Hypothese:** H12.

## Overnight-Audit 4 (2026-12-21T09:27:16.0133826+00:00)

- **Geladen:** CSSFontFaceSet.h/.cpp, Path2D.h (ImageData unter html/canvas/ verschwunden - 404; Pfad gehoert nachgezogen).
- **Offene Frage aus Lauf 3 aufgeloest:** CSSFontSelector.cpp:236 ist ein FALSCH-POSITIV - CSSFontFaceSet::add(CSSFontFace&) nimmt eine Referenz und legt intern Ref<CSSFontFace> in m_faces ab (CSSFontFaceSet.h:72,129).
- **Scan:** 65 Treffer = 60 INFO + 5 Warnungen (unveraendert: 236 Falsch-Positiv, 298 Falsch-Positiv, 515 H12-Kandidat, StyleResolver 147/897 harmlos). Keine neuen Warnungen durch die neuen Dateien.
- **Neue Hypothesen:** keine (H12 aus Lauf 3 bleibt offen).


## Overnight-Audit 5 (2026-12-21T11:29:57.9291736+00:00)

- **Geladen:** CanvasPath.cpp/.h.
- **Scan:** 65 Treffer = 60 INFO + dieselben 5 bekannten Warnungen (236 Falsch-Positiv aufgeloest, 298 Falsch-Positiv, 515 = H12-Kandidat, StyleResolver 147/897 harmlos). Keine neuen Warnungen durch CanvasPath.
- **Neue Hypothesen:** keine (H13 entstand aus dem Live-Experiment v25017, nicht aus diesem Audit).

