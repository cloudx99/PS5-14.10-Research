# Copyright KernelKatio
# Pointer Hunter - Ergebnisse (21.12.2026)

Statischer Pointer/ Smart-Pointer-Hunt ueber WebKit-WebCore-Quellen (Upstream main), Regeln in `webkit-rules.yml`.

## Gescannte Dateien
FontFace.h/.cpp, CSSFontFace.h/.cpp, CSSSegmentedFontFace.h, FontFaceSet.h/.cpp,
CanvasRenderingContext2DBase.h/.cpp, CanvasRenderingContext2D.h, HTMLCanvasElement.h

## Befund (verifiziert)
- **81 Findings** gesamt: 41 Lambda-Captures, 40 INFO-RefPtr-Derefs.
- **Kein gespeichertes `[this]`-Lambda:** alle Captures gehen an synchrone APIs
  (`iterateClients(..., NOESCAPE const Function<...>&)`, `fullCanvasCompositedDraw`,
  Visitor-Callbacks, sofort aufgerufene draw-Lambdas). NOESCAPE verhindert Speicherung
  bereits zur Compile-Zeit.
- **Kein roher Pointer-Member** auf RefCounted-Typen in diesen Dateien
  (`FontFace::m_backing` ist `Ref<CSSFontFace>`).
- **Kein manuelles `ref()/deref()`, kein `delete`.**
- 40 INFO-Treffer (`m_*->`-Deref ohne Null-Check) sind Rauschen solange Invarianten gelten.

## Ehrliche Einordnung
Der Hunt belegt Abwesenheit von Mustern, nicht Abwesenheit von Bugs: Refcount-Bugs
können z. B. in anderen Dateien (Style-Resolve, Font-Cache) oder zur Laufzeit entstehen.
Der dynamische Teil (KL_PTR_HUNTER in der Harness) ist fuer die Laufzeit-Erkennung
pointer-artiger Werte zustaendig.

## Reproduktion
```
semgrep scan --config webkit-rules.yml webkit
```
