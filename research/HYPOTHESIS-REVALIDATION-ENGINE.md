# Copyright KernelKatio
# Hypothesis & Revalidation Engine (H&RE) - The Core Dumper

## Rollen (drei Agenten + Ausfuehrer)

| Rolle | Aufgabe | Wer |
|---|---|---|
| **A - Detektor** | erkennt einen Fehler/ein Muster aus echten Messdaten (Page-Tod, kein Marker, Exception) | Agent A |
| **B - Erklaerer** | entwickelt eine falsifizierbare Erklaerung fuer das Muster (nie "vielleicht", immer "X, weil Y") | Agent B |
| **C - Gegenversuch** | entwirft den Test, der Bs Erklaerung am besten WIDERLEGEN koennte (adversarial, nicht bestaetigend) | Agent C |
| **Executor** | fuehrt Cs Test ueber Kerlapse/Bridge aus und dokumentiert das Ergebnis | OpenCode |

## Kreislauf

```
A erkennt Fehler -> B erklaert -> C entwirft Gegenversuch -> Executor fuehrt aus
     -> Ergebnis dokumentieren -> nur BESTAETIGTES in die Wissensbasis
```

## Unantastbarkeits-Regel (hart, per Skript erzwungen)

- Ein Ergebnis-Eintrag ist **append-only**: `from`, `hypothesis`, `derived_test`, `result` werden NIE ueberschrieben.
- Ein negativer/erschlagender Befund (`refuted`, `inconclusive`) ist **terminal**: kein Agent darf ihn spaeter eigenmaechtig auf `confirmed` drehen.
- Neue Erkenntnisse zu einem alten Eintrag gibt es nur als NEUEN Eintrag mit `supersedes: <id>`.
- Jede Statusaenderung wird als `history`-Eintrag angehaengt (wer, wann, warum).
- Validierung: `node agent-hub/hre.js` prueft die JSONL gegen diese Regeln (Hash der unveraenderlichen Felder).

## Eiserne Regel fuer Agent C (unabhaengiger Pruefer)

Agent C darf eine Behauptung **niemals allein deshalb bestaetigen, weil mehrere andere Agenten sie bereits bestaetigt haben**. Konsens ist keine Evidenz. Fuer jede Bestaetigung muss C:

1. die **Originalmessung** pruefen (Rohdaten, seq/Datei/Zeile - nicht die Zusammenfassung anderer),
2. den **Testaufbau** pruefen (kann der Test ueberhaupt anschlagen? kann er falsch anschlagen? gibt es einen Positiv-/Negativ-Kontrolltest?),
3. die **Gegenbelege** suchen (welche alternative Erklaerung passt auf dieselben Daten: Artefakt, Off-by-one, persistierter Zustand, Cache, Timing),
4. erst dann klassifizieren (BEWIESEN nur, wenn die Alternativerklaerungen ausgeschlossen sind).

Sonst entsteht eine Bestaetigungsschleife, in der mehrere Agenten denselben Fehler uebernehmen.

## Format `hypotheses.jsonl`

`{id, ts, from:{source,evidence}, hypothesis, derived_test, status: open|confirmed|refuted|inconclusive, result, supersedes?, history:[{ts,actor,action,note}]}`

## Wissensbasis

Nur `confirmed`-Eintraege fliessen in die Wissensbasis (`knowledge-base.jsonl`); alles andere bleibt als offene/widerlegte Spur dokumentiert.

## Verbindliche Regeln

- `EVIDENCE-RULE-001.md` - Konsens ist keine Evidenz; jede Bewertung mit Quellenreferenz, jeder Pruefer mit Eigenbegruendung, Mandatsaenderungen versioniert in `mandate-log.jsonl`.
