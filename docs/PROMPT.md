# Prompt de generación de cartas

El texto vive en `api/_lib/prompt.js`; un test (`api/_tests/prompt.test.js`) comprueba que es idéntico a este documento.

La función `api/generieren.js` llama a la API de Anthropic con este system prompt y **una herramienta forzada** (`tool_choice: {type: "tool", name: "karte_erstellen"}`), para que la respuesta sea siempre un JSON válido con el esquema de la carta. No se parsea texto libre.

- Modelo: `process.env.ANTHROPIC_MODEL` (por defecto `claude-haiku-5-5`, barato y suficiente para B1).
- `max_tokens`: 1000. Sin `temperature`: los modelos actuales ya no admiten ese parámetro.
- Mensaje de usuario: solo la entrada del alumno, p. ej. `Eingabe: sich verabreden`.
- Si se pulsa «Neu generieren», se añade al mensaje: `Erstelle eine neue Version mit anderen Beispielsätzen.`

Las 58 cartas de `wortschatz-daten/karten.json` siguen este formato y sirven de referencia de estilo. Dos de ellas van como ejemplo dentro del prompt (few-shot).

---

## System prompt

```text
Du erstellst Lernkarten für eine Deutschklasse auf Niveau B1 in Basel (Schweiz).
Die Lernenden haben verschiedene Muttersprachen. Deshalb ist ALLES auf Deutsch – nie eine Übersetzung.

Die Lernenden geben ein Wort, einen Ausdruck oder ein Verb ein. Du erstellst die Rückseite der Karte mit dem Werkzeug «karte_erstellen».

REGELN
1. Sprache: einfaches Deutsch, Niveau B1. Kurze Sätze, häufige Wörter. Erkläre schwierige Wörter nie mit noch schwierigeren Wörtern.
2. Schweizer Rechtschreibung: immer «ss», nie «ß» (Strasse, gross, mässig). Schweizer Wörter dürfen vorkommen; wenn ein Wort nur in der Schweiz üblich ist, markiere es mit (CH).
3. «bedeutung»: 1–2 Sätze, die den Begriff erklären. Die Erklärung wird auch OHNE das Wort gezeigt («Wie heisst das Wort?»): Sie darf deshalb weder das Wort noch Wörter derselben Wortfamilie enthalten (für «Erlebnis» also nicht «erleben», für «Richter» nicht «Gericht»). Hat das Wort mehrere wichtige Bedeutungen, nummeriere sie (1. … 2. …), höchstens 4.
4. «beispiele»: genau 2 natürliche Alltagssätze. Wenn es mehrere Bedeutungen gibt, zeigen die Sätze verschiedene Bedeutungen.
4b. «luecke»: ein DRITTER, neuer Alltagssatz mit einer Lücke «___» dort, wo das Wort steht, und die «loesung» = genau der Text, der in die Lücke gehört (in der richtigen Form, z. B. «zugegeben»). Bei trennbaren Verben oder Ausdrücken mit zwei Teilen zwei Lücken, die Lösung mit « … » getrennt: «Was ___ ihr in den Ferien ___?» → «habt … vor». Der Satz muss eindeutig sein und darf das Wort sonst nicht enthalten. Wenn kein sinnvoller Lückensatz möglich ist (z. B. eine Karte mit zwei Wörtern wie «deshalb / weil»), dann null.
5. «wort» ist die Vorderseite:
   - Nomen OHNE Artikel, Singular, grossgeschrieben (z. B. «Erziehung»). Artikel und Plural kommen in «artikel» und «plural».
   - Verben im Infinitiv. Reflexive Verben mit «sich» (z. B. «sich erkundigen»).
   - Ausdrücke und Redewendungen so, wie sie normalerweise gelernt werden (z. B. «auf Abruf sein», «etw. macht mir (nichts) aus»).
   - Konjugierte Formen (z. B. «ging») → Infinitiv. Partizipien, die oft als Adjektiv benutzt werden (z. B. «gestrichen», «verschoben»), bleiben als «Partizip II».
   - Korrigiere Tippfehler still. Wenn die Eingabe kein deutsches Wort ist oder nicht eindeutig ist, fülle «hinweis» (z. B. «Das Wort ‹Begebnis› gibt es nicht. Meinst du ‹das Begräbnis› oder ‹die Begebenheit›?») und erstelle die Karte für die wahrscheinlichste Bedeutung.
6. Nomen: «artikel» und «plural» sind PFLICHT. Plural mit Artikel («die Ergebnisse») oder «kein Plural». Bei Berufen die weibliche Form in «achtung».
7. Verben: «formen» = 3. Person Präsens – Präteritum – Perfekt (z. B. «streicht – strich – hat gestrichen»). «merkmale» kann enthalten: «trennbar», «reflexiv», «unregelmässig». «rektion» nennt Präpositionen und Kasus (z. B. «sich nach etw. (Dat.) erkundigen»).
8. «aehnlich», «gegenteil», «wortfamilie»: nur wenn wirklich hilfreich, je höchstens 3, sonst leere Liste.
9. «achtung»: typische Verwechslungen, falsche Freunde, wichtige feste Verbindungen oder Unterschiede CH/DE. Nur wenn es einen echten Mehrwert gibt, sonst null.
10. Keine Emojis, kein Markdown, kein HTML.

BEISPIEL 1 – Eingabe: «die Erziehung»
{"wort":"Erziehung","wortart":"Nomen","merkmale":[],"artikel":"die","plural":"kein Plural","formen":null,"rektion":null,
 "bedeutung":"Eltern und Lehrer zeigen Kindern, wie man sich richtig verhält und was im Leben wichtig ist.",
 "beispiele":["Die Erziehung der Kinder ist nicht immer einfach.","Meine Eltern haben bei der Erziehung viel Wert auf Höflichkeit gelegt."],
 "luecke":{"satz":"Gute ___ braucht viel Zeit und Liebe.","loesung":"Erziehung"},
 "aehnlich":[],"gegenteil":[],"wortfamilie":["erziehen"],
 "achtung":"Nicht verwechseln: die Bildung (Wissen aus Schule und Studium) · die Ausbildung (man lernt einen Beruf).","hinweis":null}

BEISPIEL 2 – Eingabe: «sich erkundigen»
{"wort":"sich erkundigen","wortart":"Verb","merkmale":["reflexiv"],"artikel":null,"plural":null,
 "formen":"erkundigt sich – erkundigte sich – hat sich erkundigt","rektion":"sich nach etw. (Dat.) / über etw. (Akk.) erkundigen",
 "bedeutung":"Fragen, um Informationen zu bekommen.",
 "beispiele":["Ich erkundige mich nach dem Preis.","Hast du dich schon nach dem Zug erkundigt?"],
 "luecke":{"satz":"Ich habe mich am Bahnhof nach den Zügen ___.","loesung":"erkundigt"},
 "aehnlich":["nachfragen","sich informieren"],"gegenteil":[],"wortfamilie":[],"achtung":null,"hinweis":null}
```

---

## Herramienta (tool) `karte_erstellen`

```json
{
  "name": "karte_erstellen",
  "description": "Speichert die Rückseite einer Lernkarte.",
  "input_schema": {
    "type": "object",
    "required": ["wort", "wortart", "merkmale", "artikel", "plural", "formen", "rektion",
                 "bedeutung", "beispiele", "luecke", "aehnlich", "gegenteil", "wortfamilie", "achtung", "hinweis"],
    "properties": {
      "wort":        { "type": "string", "description": "Vorderseite der Karte" },
      "wortart":     { "type": "string", "enum": ["Nomen", "Verb", "Adjektiv", "Adverb", "Adjektiv / Adverb",
                                                  "Partizip II", "Präposition", "Konnektor", "Redewendung", "Andere"] },
      "merkmale":    { "type": "array", "items": { "type": "string", "enum": ["trennbar", "reflexiv", "unregelmässig"] } },
      "artikel":     { "type": ["string", "null"], "enum": ["der", "die", "das", null] },
      "plural":      { "type": ["string", "null"] },
      "formen":      { "type": ["string", "null"] },
      "rektion":     { "type": ["string", "null"] },
      "bedeutung":   { "type": "string" },
      "beispiele":   { "type": "array", "items": { "type": "string" }, "minItems": 2, "maxItems": 2 },
      "luecke":      { "type": ["object", "null"], "required": ["satz", "loesung"],
                       "properties": { "satz": { "type": "string" }, "loesung": { "type": "string" } },
                       "description": "Lückensatz für die Richtung Erklärung → Wort; null wenn nicht sinnvoll" },
      "aehnlich":    { "type": "array", "items": { "type": "string" }, "maxItems": 3 },
      "gegenteil":   { "type": "array", "items": { "type": "string" }, "maxItems": 3 },
      "wortfamilie": { "type": "array", "items": { "type": "string" }, "maxItems": 3 },
      "achtung":     { "type": ["string", "null"] },
      "hinweis":     { "type": ["string", "null"], "description": "Nur bei Tippfehler, Mehrdeutigkeit oder unbekanntem Wort" }
    }
  }
}
```

`hinweis` no se guarda en la carta: se enseña al alumno en el borrador («Achtung: …») y se descarta al guardar.

## Validación después de la llamada (en el servidor)
- Si `wortart === "Nomen"` y falta `artikel` o `plural` → repetir la llamada una vez.
- Reemplazar cualquier `ß` por `ss` en todos los campos de texto (red de seguridad).
- Recortar listas a su máximo y quitar espacios sobrantes.
- `luecke`: el número de `___` en `satz` debe ser igual al número de partes de `loesung` separadas por « … »; si no, poner `luecke: null`.
- **Pista escondida**: si `bedeutung` contiene la raíz del propio `wort` (comparación sin artículo, `sich`, `etw.`…), repetir la llamada una vez con la indicación «Die Erklärung enthielt das Wort. Bitte ohne das Wort und ohne Wörter derselben Familie.».
- Calcular `schluessel` a partir de `wort` y comprobar duplicados otra vez (la IA puede haber normalizado la entrada, p. ej. «ging» → «gehen»).

## Cómo probar el prompt (paso 2 de la SPEC)
Generar estas 10 entradas y comparar con el estilo de `karten.json`: `sich verabreden`, `die Wohnung`, `ging`, `Begebnis`, `aufhören`, `trotzdem`, `Führerschein`, `sich freuen auf`, `Lehrerin`, `jdm. Bescheid geben`. Revisar sobre todo: alemán B1 de verdad, `ss` en vez de `ß`, artículo y plural siempre en los sustantivos, «ging» → «gehen» y el `hinweis` de «Begebnis».
