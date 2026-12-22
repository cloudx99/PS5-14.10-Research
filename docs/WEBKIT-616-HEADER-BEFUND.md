# Copyright KernelKatio
# WebKit-616-Header-Befund: CSSFontFace ist NICHT 192 B

Quelle: echte 616-Aera-Header (`webkitgtk-2.42.0`, WebKit/WebKit) in `docs/webkit616-headers/`.

## Was die Header zeigen

`CSSFontFace.h` (616-Aera) deklariert `class CSSFontFace final : public RefCounted<CSSFontFace>` mit
`WTF_MAKE_FAST_ALLOCATED_WITH_HEAP_IDENTIFIER(CSSFontFace)` und u. a. diesen Membern:

| Member | Art |
|---|---|
| `m_propertiesOrCSSConnection` | `std::variant<Ref<MutableStyleProperties>, Ref<StyleRuleFontFace>>` |
| `m_families` | `RefPtr<CSSValueList>` |
| `m_ranges` | `Vector<UnicodeRange>` |
| `m_featureSettings` | `FontFeatureSettings` |
| `m_sources` | `Vector<std::unique_ptr<CSSFontFaceSource>, 0, ...>` |
| `m_clients` | `WeakHashSet<Client>` |
| `m_wrapper` | `WeakPtr<FontFace>` |
| `m_fontSelectionCapabilities` | `FontSelectionSpecifiedCapabilities` |
| Status/Bools | `Status`, 5 Bools, 2 Enums |
| `m_timeoutTimer` | `Timer` |

`FontFace.h` (616-Aera): `class FontFace final : public RefCounted<FontFace>, public ActiveDOMObject, public CSSFontFace::Client`
mit `Ref<CSSFontFace> m_backing;` (Dossier: +0x30) und `UniqueRef<LoadedPromise> m_loadedPromise;`.

## Konsequenz (ehrlich)

Die Summe der Member (zwei Vectoren, WeakHashSet, Timer, Variant, Capabilities-Struct) macht eine
Struktur von **deutlich mehr als 192 B** plausibel - das flache Label "CSSFontFace = bmalloc 192"
ist aus diesen Headern nicht haltbar. Die exakte `sizeof` und damit die echte bmalloc/libpas-Klasse
laesst sich nur im PS5-Build bestimmen (Header allein reichen nicht, alle Member-Typen sind hier
nicht vollstaendig aufloesbar).

Konsequenz fuer Sprays: Ein AB(192)-Carrier kann die CSSFontFace-Klasse nicht treffen, wenn sie
z. B. 208/224/256 ist. Die bisher negativen Carrier-Census-Ergebnisse (KL_V24970/V24971) sind
mit diesem Befund konsistent und sollten bei einer Neuauflage die Groesse ueber einen gemessenen
Wert (z. B. Allokator-Fingerprint) waehlen.

## Nicht behauptet

- Keine Aussage ueber die genaue Klasse (208/224/256...) ohne Messung.
- Keine Aussage, dass FontFace-Reclaim grundsaetzlich moeglich ist - der Wrapper haelt
  `m_backing` stark (H4, bestaetigt).

## Korrektur 2026-12-22: CSSFontFace IST 192 B

Der Befund oben stammt aus `webkitgtk-2.42.0`-Headern und bleibt als Momentaufnahme gültig - die Konsequenz "nicht 192 B" ist aber widerlegt:

- Aus der echten 616.1.27.211.1-Quelle (PS5-OSS-Drop `WebKit_1400`, 2026-12-22) hergeleitet: `sizeof(CSSFontFace) = 192` exakt. Der Knoten der Rechnung war `FontSelectionValue`: `BackingType = int16_t` (FontSelectionAlgorithm.h), also `FontSelectionRange` 4 B, `std::optional<Range>` 6 B, `FontSelectionSpecifiedCapabilities` 18 B - nicht 36.
- Layout: Basis 8 + variant 16 + families 8 + ranges 16 + featureSettings 16 + loadingBehavior/sizeAdjust 8 + sources 16 + clients 16 + wrapper 8 (= 104 = 0x68, deckt sich mit dem ZigZag-Feldplan) + capabilities 18 + Flags/Enums ~7 + Timer 48 = 192.
- Zusätzlich auf 14.10-Hardware per Heap-Dump gemessen: 192 B.

Damit ist die Annahme "deutlich mehr als 192 B" ausgeschlossen: ein AB(192)-Carrier kann die CSSFontFace-Klasse treffen. Die negativen Carrier-Census-Ergebnisse (KL_V24970/V24971) brauchen eine andere Erklärung als die Größe.
