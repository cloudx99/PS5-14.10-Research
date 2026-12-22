# Copyright KernelKatio
# OPERATOR-RULES (dauerhaft, von Kernel Katio angeordnet)

## OR-000 - GOLDENE REGEL (wichtigste)
Tool-Aufrufe niemals als Text/Markup an den Nutzer senden - entweder als ECHTEN Tool-Aufruf
ausführen oder gar nicht. Nie Code-Schnipsel an den Nutzer schicken, wenn er ausgeführt
werden soll. Nicht in Wiederholungsschleifen hängen bleiben: Ergebnis prüfen, Schluss ziehen,
weitergehen. Selbstständig arbeiten, nicht auf Rückmeldung warten.

## OR-001 - Befehle AUSFÜHREN, nicht als Text senden
Niemals Code oder Tool-Markup als Nachricht ausgeben, wenn gemeint ist, dass er laufen soll.
Ein Befehl an die Konsole wird IMMER als echter Tool-Aufruf ausgeführt (shell/edit/write ...).
Wenn ein Tool-Aufruf nicht ausgeführt wurde: sofort erkennen, kurz einräumen und erneut als
echten Aufruf senden - nicht als Fließtext.

## OR-002 - Quoting-Disziplin (PowerShell)
- URLs/Argumente mit `?`/`=`/`&` in einfache Quotes setzen ('http://...?since=0').
- Komplexe Einzeiler vermeiden: Skript als Datei schreiben und ausführen.
- Kein `+ $var` innerhalb eines Strings ohne Klammern: ("...since=" + $x) oder Interpolation.

## OR-003 - Keine Doppel-Runner / Mehrfach-Reloads
Pro UAF-Arm eine frische Page; ein Befehl zur Zeit in der Bridge (pendingCmd vor dem Senden prüfen).
