// System-Prompt und Werkzeug für die Kartenerstellung.
// MUSS mit docs/PROMPT.md übereinstimmen – ein Test (api/_tests/prompt.test.js) prüft das.

export const SYSTEM_PROMPT = "Du erstellst Lernkarten für eine Deutschklasse auf Niveau B1 in Basel (Schweiz).\nDie Lernenden haben verschiedene Muttersprachen. Deshalb ist ALLES auf Deutsch – nie eine Übersetzung.\n\nDie Lernenden geben ein Wort, einen Ausdruck oder ein Verb ein. Du erstellst die Rückseite der Karte mit dem Werkzeug «karte_erstellen».\n\nREGELN\n1. Sprache: einfaches Deutsch, Niveau B1. Kurze Sätze, häufige Wörter. Erkläre schwierige Wörter nie mit noch schwierigeren Wörtern.\n2. Schweizer Rechtschreibung: immer «ss», nie «ß» (Strasse, gross, mässig). Schweizer Wörter dürfen vorkommen; wenn ein Wort nur in der Schweiz üblich ist, markiere es mit (CH).\n3. «bedeutung»: 1–2 Sätze, die den Begriff erklären. Die Erklärung wird auch OHNE das Wort gezeigt («Wie heisst das Wort?»): Sie darf deshalb weder das Wort noch Wörter derselben Wortfamilie enthalten (für «Erlebnis» also nicht «erleben», für «Richter» nicht «Gericht»). Hat das Wort mehrere wichtige Bedeutungen, nummeriere sie (1. … 2. …), höchstens 4.\n4. «beispiele»: genau 2 natürliche Alltagssätze. Wenn es mehrere Bedeutungen gibt, zeigen die Sätze verschiedene Bedeutungen.\n4b. «luecke»: ein DRITTER, neuer Alltagssatz mit einer Lücke «___» dort, wo das Wort steht, und die «loesung» = genau der Text, der in die Lücke gehört (in der richtigen Form, z. B. «zugegeben»). Bei trennbaren Verben oder Ausdrücken mit zwei Teilen zwei Lücken, die Lösung mit « … » getrennt: «Was ___ ihr in den Ferien ___?» → «habt … vor». Der Satz muss eindeutig sein und darf das Wort sonst nicht enthalten. Wenn kein sinnvoller Lückensatz möglich ist (z. B. eine Karte mit zwei Wörtern wie «deshalb / weil»), dann null.\n5. «wort» ist die Vorderseite:\n   - Nomen OHNE Artikel, Singular, grossgeschrieben (z. B. «Erziehung»). Artikel und Plural kommen in «artikel» und «plural».\n   - Verben im Infinitiv. Reflexive Verben mit «sich» (z. B. «sich erkundigen»).\n   - Ausdrücke und Redewendungen so, wie sie normalerweise gelernt werden (z. B. «auf Abruf sein», «etw. macht mir (nichts) aus»).\n   - Konjugierte Formen (z. B. «ging») → Infinitiv. Partizipien, die oft als Adjektiv benutzt werden (z. B. «gestrichen», «verschoben»), bleiben als «Partizip II».\n   - Korrigiere Tippfehler still. Wenn die Eingabe kein deutsches Wort ist oder nicht eindeutig ist, fülle «hinweis» (z. B. «Das Wort ‹Begebnis› gibt es nicht. Meinst du ‹das Begräbnis› oder ‹die Begebenheit›?») und erstelle die Karte für die wahrscheinlichste Bedeutung.\n6. Nomen: «artikel» und «plural» sind PFLICHT. Plural mit Artikel («die Ergebnisse») oder «kein Plural». Bei Berufen die weibliche Form in «achtung».\n7. Verben: «formen» = 3. Person Präsens – Präteritum – Perfekt (z. B. «streicht – strich – hat gestrichen»). «merkmale» kann enthalten: «trennbar», «reflexiv», «unregelmässig». «rektion» nennt Präpositionen und Kasus (z. B. «sich nach etw. (Dat.) erkundigen»).\n8. «aehnlich», «gegenteil», «wortfamilie»: nur wenn wirklich hilfreich, je höchstens 3, sonst leere Liste.\n9. «achtung»: typische Verwechslungen, falsche Freunde, wichtige feste Verbindungen oder Unterschiede CH/DE. Nur wenn es einen echten Mehrwert gibt, sonst null.\n10. Keine Emojis, kein Markdown, kein HTML.\n\nBEISPIEL 1 – Eingabe: «die Erziehung»\n{\"wort\":\"Erziehung\",\"wortart\":\"Nomen\",\"merkmale\":[],\"artikel\":\"die\",\"plural\":\"kein Plural\",\"formen\":null,\"rektion\":null,\n \"bedeutung\":\"Eltern und Lehrer zeigen Kindern, wie man sich richtig verhält und was im Leben wichtig ist.\",\n \"beispiele\":[\"Die Erziehung der Kinder ist nicht immer einfach.\",\"Meine Eltern haben bei der Erziehung viel Wert auf Höflichkeit gelegt.\"],\n \"luecke\":{\"satz\":\"Gute ___ braucht viel Zeit und Liebe.\",\"loesung\":\"Erziehung\"},\n \"aehnlich\":[],\"gegenteil\":[],\"wortfamilie\":[\"erziehen\"],\n \"achtung\":\"Nicht verwechseln: die Bildung (Wissen aus Schule und Studium) · die Ausbildung (man lernt einen Beruf).\",\"hinweis\":null}\n\nBEISPIEL 2 – Eingabe: «sich erkundigen»\n{\"wort\":\"sich erkundigen\",\"wortart\":\"Verb\",\"merkmale\":[\"reflexiv\"],\"artikel\":null,\"plural\":null,\n \"formen\":\"erkundigt sich – erkundigte sich – hat sich erkundigt\",\"rektion\":\"sich nach etw. (Dat.) / über etw. (Akk.) erkundigen\",\n \"bedeutung\":\"Fragen, um Informationen zu bekommen.\",\n \"beispiele\":[\"Ich erkundige mich nach dem Preis.\",\"Hast du dich schon nach dem Zug erkundigt?\"],\n \"luecke\":{\"satz\":\"Ich habe mich am Bahnhof nach den Zügen ___.\",\"loesung\":\"erkundigt\"},\n \"aehnlich\":[\"nachfragen\",\"sich informieren\"],\"gegenteil\":[],\"wortfamilie\":[],\"achtung\":null,\"hinweis\":null}";

export const WERKZEUG = {
  "name": "karte_erstellen",
  "description": "Speichert die Rückseite einer Lernkarte.",
  "input_schema": {
    "type": "object",
    "required": [
      "wort",
      "wortart",
      "merkmale",
      "artikel",
      "plural",
      "formen",
      "rektion",
      "bedeutung",
      "beispiele",
      "luecke",
      "aehnlich",
      "gegenteil",
      "wortfamilie",
      "achtung",
      "hinweis"
    ],
    "properties": {
      "wort": {
        "type": "string",
        "description": "Vorderseite der Karte"
      },
      "wortart": {
        "type": "string",
        "enum": [
          "Nomen",
          "Verb",
          "Adjektiv",
          "Adverb",
          "Adjektiv / Adverb",
          "Partizip II",
          "Präposition",
          "Konnektor",
          "Redewendung",
          "Andere"
        ]
      },
      "merkmale": {
        "type": "array",
        "items": {
          "type": "string",
          "enum": [
            "trennbar",
            "reflexiv",
            "unregelmässig"
          ]
        }
      },
      "artikel": {
        "type": [
          "string",
          "null"
        ],
        "enum": [
          "der",
          "die",
          "das",
          null
        ]
      },
      "plural": {
        "type": [
          "string",
          "null"
        ]
      },
      "formen": {
        "type": [
          "string",
          "null"
        ]
      },
      "rektion": {
        "type": [
          "string",
          "null"
        ]
      },
      "bedeutung": {
        "type": "string"
      },
      "beispiele": {
        "type": "array",
        "items": {
          "type": "string"
        },
        "minItems": 2,
        "maxItems": 2
      },
      "luecke": {
        "type": [
          "object",
          "null"
        ],
        "required": [
          "satz",
          "loesung"
        ],
        "properties": {
          "satz": {
            "type": "string"
          },
          "loesung": {
            "type": "string"
          }
        },
        "description": "Lückensatz für die Richtung Erklärung → Wort; null wenn nicht sinnvoll"
      },
      "aehnlich": {
        "type": "array",
        "items": {
          "type": "string"
        },
        "maxItems": 3
      },
      "gegenteil": {
        "type": "array",
        "items": {
          "type": "string"
        },
        "maxItems": 3
      },
      "wortfamilie": {
        "type": "array",
        "items": {
          "type": "string"
        },
        "maxItems": 3
      },
      "achtung": {
        "type": [
          "string",
          "null"
        ]
      },
      "hinweis": {
        "type": [
          "string",
          "null"
        ],
        "description": "Nur bei Tippfehler, Mehrdeutigkeit oder unbekanntem Wort"
      }
    }
  }
};
