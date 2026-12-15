# Wortschatz — Especificación

App móvil de Lernkarten para una clase de alemán B1+ en Basilea (unos 15 alumnos y una profesora). Cada alumno crea cartas escribiendo una palabra; la IA genera el reverso **solo en alemán**, el alumno lo revisa y lo guarda. Todas las cartas son visibles para todos. Cada alumno practica su propio deck y valora cada carta (schwer / mittel / leicht), y esa valoración decide cuándo vuelve a salir.

Sin base de datos: **todo se guarda como JSON en un repo de GitHub**.

---

## 1. Arquitectura

```
Móvil (PWA React/Vite)  ──fetch──▶  Vercel Functions (/api/*)  ──▶  GitHub Contents API  ──▶  repo vcompany1/wortschatz-daten (privado)
                                              └──────────────────▶  Anthropic API (generar reverso)
```

| Pieza | Dónde | Notas |
|---|---|---|
| Código de la app | `vcompany1/wortschatz` | React + Vite, mobile-first, instalable (PWA). Desplegado en Vercel. |
| Datos | `vcompany1/wortschatz-daten` (**privado**) | JSON. Repo aparte para que guardar una carta no redepliegue la app ni ensucie el historial del código. |
| Secretos | Variables de entorno de Vercel | `ANTHROPIC_API_KEY`, `GITHUB_TOKEN`, los PIN. **Nunca** en el frontend. |
| Pronunciación | Navegador (`speechSynthesis`, `lang="de-DE"`) | Gratis, sin servidor. |

**Límite del plan Hobby de Vercel: máximo 12 funciones por despliegue.** Por eso las rutas se agrupan en 5 archivos (ver §5).

### Variables de entorno
| Variable | Ejemplo | Uso |
|---|---|---|
| `ANTHROPIC_API_KEY` | `sk-ant-…` | Llamada a Claude |
| `ANTHROPIC_MODEL` | `claude-haiku-5-5` | Modelo (configurable) |
| `GITHUB_TOKEN` | `github_pat_…` | Token *fine-grained* solo para `wortschatz-daten`, Contents: read/write |
| `DATA_REPO` | `vcompany1/wortschatz-daten` | |
| `DATA_BRANCH` | `main` (o `test` en local) | Permite probar sin tocar los datos reales |
| `CLASS_PIN` | 4 dígitos | Alumnos |
| `TEACHER_PIN` | 6 dígitos | Profesora (acceso total). Más largo porque da más permisos. |
| `DAILY_CARD_LIMIT` | `20` | Generaciones con IA por alumno y día (la profesora no tiene límite) |
| `NEW_CARDS_PER_DAY` | `10` | Cartas nuevas que entran en «Lernen» por día |

---

## 2. Modelo de datos (repo `wortschatz-daten`)

```
karten.json          ← todas las cartas de la clase
nutzer/<slug>.json   ← un archivo por persona: su deck, su progreso y su uso diario
```

Un archivo por usuario evita conflictos de escritura: cada uno solo escribe en el suyo. `karten.json` lo escriben todos, así que se usa el `sha` de GitHub y se reintenta si hay conflicto (§6).

### 2.1 `karten.json`
```json
{ "version": 1, "karten": [ { …Karte… } ] }
```

**Karte** (contrato fijo; el esquema de la IA en `PROMPT.md` produce exactamente estos campos de contenido):

| Campo | Tipo | Ejemplo / regla |
|---|---|---|
| `id` | string | slug único de `schluessel` (`erziehung`, `macht-mir-nichts-aus`) |
| `schluessel` | string | clave para detectar duplicados (§4.3) |
| `wort` | string | **Anverso**. Sustantivos **sin artículo** («Erziehung») |
| `wortart` | string | Nomen, Verb, Adjektiv, Adverb, Adjektiv / Adverb, Partizip II, Präposition, Konnektor, Redewendung, Andere |
| `merkmale` | string[] | `trennbar`, `reflexiv`, `unregelmässig` |
| `artikel` | `der`/`die`/`das`/null | obligatorio en Nomen |
| `plural` | string/null | «die Ergebnisse» o «kein Plural»; obligatorio en Nomen |
| `formen` | string/null | «streicht – strich – hat gestrichen» |
| `rektion` | string/null | «sich nach etw. (Dat.) erkundigen» |
| `bedeutung` | string | explicación B1 en alemán |
| `beispiele` | string[2] | |
| `luecke` | `{satz, loesung}`/null | Frase nueva con `___` donde va la palabra, y la solución en su forma correcta («zugegeben»). Dos partes con « … » para verbos separables («habt … vor»). null si no tiene sentido. Se usa en la dirección inversa. |
| `aehnlich`, `gegenteil`, `wortfamilie` | string[] (≤3) | |
| `achtung` | string/null | confusiones típicas, CH/DE… |
| `erstelltVon` | slug | **no se muestra en la UI** (solo sirve para permisos) |
| `erstelltAm`, `geaendertAm` | `YYYY-MM-DD` | |

El repo de datos ya trae las **58 cartas** iniciales (las del mazo de Anki de Víctor, convertidas a alemán).

### 2.2 `nutzer/<slug>.json`
```json
{
  "name": "Víctor",
  "slug": "victor",
  "erstelltAm": "2026-12-10",
  "deck": ["erziehung", "ergebnis"],
  "fortschritt": {
    "erziehung": { "intervall": 4, "ease": 2.5, "faellig": "2026-12-14", "wiederholungen": 3, "letzte": "2026-12-10", "bewertung": "mittel", "ts": 1765370000000 }
  },
  "nutzung": { "datum": "2026-12-10", "anzahl": 3 }
}
```
- `deck`: ids de las cartas de su deck (las creadas por él/ella + las añadidas de otros).
- Una carta del deck sin entrada en `fortschritt` es **neu**.
- `nutzung`: contador de generaciones con IA del día; se reinicia cuando cambia `datum`.
- Ya existe `nutzer/victor.json` con las 58 cartas en el deck y el progreso vacío. Víctor debe registrarse con el nombre «Víctor» para heredarlo.

`slug` de nombres e ids: minúsculas, `ä→ae ö→oe ü→ue ß→ss`, quitar acentos, todo lo que no sea `a-z0-9` → `-`.

---

## 3. Acceso y roles

Sin cuentas ni contraseñas.

1. Primera visita: pantalla **«Willkommen»** con `PIN` y `Vorname`.
2. `POST /api/login` comprueba el PIN:
   - `CLASS_PIN` → rol `schueler`; `TEACHER_PIN` → rol `lehrerin`.
   - Si `nutzer/<slug>.json` no existe, se crea (deck vacío). Si existe, aviso: «Diesen Namen gibt es schon. Bist du das?» → «Ja, das bin ich» / «Anderen Namen wählen».
3. El frontend guarda `{pin, slug, name, rolle}` en `localStorage`. Cada petición manda las cabeceras `x-pin` y `x-nutzer`. El servidor recalcula el rol a partir del PIN **en cada petición** (nunca se fía de un rol enviado por el cliente).
4. PIN incorrecto → esperar 1 s antes de responder 401, para frenar los intentos a ciegas.
5. «Abmelden» en el perfil borra el `localStorage`.

**Permisos**

| Acción | Alumno | Profesora |
|---|---|---|
| Ver todas las cartas y todos los decks | ✓ | ✓ |
| Crear cartas (límite diario) | ✓ (20/día) | ✓ (sin límite) |
| Editar una carta | solo las suyas | todas |
| Borrar una carta | solo las suyas* | todas |
| Añadir/quitar cartas de **su** deck | ✓ | ✓ |

\* Si otros alumnos tienen la carta en su deck, borrarla solo la quita del deck propio y la carta sigue existiendo para los demás. Si no la tiene nadie más, se borra de `karten.json`. La profesora siempre la borra del todo; los ids que queden huérfanos en los decks se ignoran en el frontend.

La API **no devuelve `erstelltVon`** a los alumnos: en su lugar añade `"eigene": true/false` a cada carta. A la profesora sí se lo devuelve.

### 3a. Grupos (`api/_lib/gruppen.js`)

La app sirve a varios grupos separados. **El PIN decide el grupo**; cada grupo tiene sus propias personas, cartas, progreso, rankings y objetivo semanal. Nadie ve los datos de otro grupo.

- **`klasse`** (la clase de alemán): PINs `CLASS_PIN` / `TEACHER_PIN` (variables de Vercel). Sus datos siguen en la raíz del repo de datos (`karten.json`, `nutzer/`), como antes.
- **Otros grupos**: en `gruppen.json` del repo de datos. Los PIN se guardan **solo como hash** (`sha256("wortschatz:" + PIN)`), nunca en claro. Datos en `gruppen/<id>/karten.json` y `gruppen/<id>/nutzer/<slug>.json`.
  ```json
  { "gruppen": [ { "id": "freunde", "name": "Freunde & Familie", "ziel": 300,
      "pinHash": "…", "leitungPinHash": "…",
      "abos": [ { "gruppe": "klasse", "nutzer": "victor" } ] } ] }
  ```
  `leitungPinHash` da el rol `lehrerin` dentro de ese grupo (en la UI: «Gruppenleitung»). `ziel` = objetivo semanal de respuestas correctas (por defecto 1000).
- **Abos (decks suscritos)**: un grupo puede suscribirse al deck de una persona de otro grupo. Esas cartas se leen en vivo de la fuente (no se copian), con id `<gruppe>~<id>` y los campos de vista `abo` (nombre de la persona), `aboGruppe` y `meinAbo`. En el grupo suscrito **solo se pueden leer**: estudiar, jugar, añadir al deck propio; editar o borrar → 403. Cuentan como duplicados al crear cartas. Quien tiene en el grupo el mismo slug que la persona suscrita las tiene **siempre en su deck** (Víctor ve su deck de la clase en los dos grupos).
- **Varios grupos en un móvil**: el frontend guarda una lista de sesiones (`wortschatz.sitzungen` + `wortschatz.aktiv`); en el Profil se cambia de grupo o se entra en otro. Las valoraciones pendientes se guardan por grupo (`wortschatz.ausstehend.<slug>` en la clase, `wortschatz.ausstehend.<gruppe>.<slug>` en los demás).
- **Crear un grupo**: añadir la entrada a `gruppen.json` y los archivos `gruppen/<id>/karten.json` (`{"version":1,"karten":[]}`) en el repo de datos. No hace falta tocar Vercel.

---

## 4. Funcionalidad (UI en alemán, ortografía suiza: `ss`)

Navegación inferior con 5 pestañas: **Lernen · Spielen · Neue Karte · Karten · Profil**. «Spielen» (juego con rankings) está descrito en `docs/SPIEL.md`.

### 4.1 Karten (explorar)
- Selector arriba: **Alle Karten** · **Mein Deck** · **Deck von …** (lista de alumnos con número de cartas). Nunca se muestra quién creó una carta.
- Buscador (por `wort`, sin distinguir mayúsculas ni artículo) y lista: `wort` + `wortart` en pequeño + un ✓ si está en mi deck.
- Al tocar una carta se ve el reverso completo (§4.5) con estos botones:
  - 🔊 (lee «die Erziehung» y después los ejemplos)
  - «Zu meinem Deck hinzufügen» / «Aus meinem Deck entfernen»
  - «Bearbeiten» y «Löschen» (solo si `eigene` o profesora; borrar pide confirmación con un modal propio, **sin** `window.confirm`)

**Orden de la lista**: «A–Z» (por defecto) o «Neueste zuerst», recordado en el móvil (`wortschatz.kartenordnung`). En un deck («Mein Deck» o el de otra persona), «Neueste zuerst» sigue el orden en que las cartas entraron en ese deck (la lista `deck` crece por el final); en «Alle Karten», por `erstelltAm` y, dentro del mismo día, la última creada primero. En ese modo cada carta muestra su fecha de creación. Sirve para encontrar enseguida una carta recién creada y corregirla o borrarla.

### 4.2 Neue Karte
1. Campo «Wort, Ausdruck oder Verb» + botón **«Rückseite erstellen»**. Debajo: «Heute noch 17 von 20 Karten».
2. `POST /api/generieren`:
   - **Duplicado** → mostrar la carta existente: «Diese Karte gibt es schon.» + «Zu meinem Deck hinzufügen» (o «Ist schon in deinem Deck»). No se gasta IA.
   - **Límite alcanzado** → «Du hast heute schon 20 Karten erstellt. Morgen geht's weiter!»
   - **Borrador** → formulario con todos los campos **editables**, el `hinweis` arriba si lo hay y los botones **«Speichern»**, **«Neu generieren»** (cuenta para el límite) y **«Verwerfen»**.
3. Al guardar: `POST /api/karten` → la carta entra en `karten.json` y en el deck del creador.
4. Las cartas también se pueden editar después de guardarlas (mismo formulario, `PUT`).

### 4.3 Duplicados
`schluessel(wort)`: minúsculas → quitar artículo inicial `der|die|das` → quitar `sich`, `etw.`, `jdm.`, `jdn.`, `jds.` → quitar puntuación final → colapsar espacios.
Se comprueba **dos veces**: con la entrada del alumno (antes de llamar a la IA) y con el `wort` que devuelve la IA (que puede haberlo normalizado, p. ej. «ging» → «gehen»). Las comprobaciones se hacen en el servidor; `POST /api/karten` también rechaza duplicados (409 con la carta existente).

### 4.4 Lernen (practicar el propio deck)
- Cabecera: «Heute fällig: 12 · Neu: 5».
- **Anverso**: `wort` grande + `wortart` pequeño. Se toca para dar la vuelta.
- **Reverso**: carta completa (§4.5) con 🔊 y tres botones grandes, en este orden y con estos colores:
  - **Schwer** (rojo) = me ha costado mucho
  - **Mittel** (ámbar) = normal
  - **Leicht** (verde) = me ha costado poco
- Al terminar: «Fertig für heute! 🎉» y se sincroniza.

**Algoritmo** (en `src/lib/srs.js`, funciones puras con tests). Se basa en cinco principios de la psicología del aprendizaje:

1. **Práctica de recuperación** (*testing effect*): primero el anverso, para obligar a recordar antes de ver la solución.
2. **Repaso espaciado**: los intervalos crecen cuando se recuerda la palabra y vuelven a 1 día cuando se olvida.
3. **Reaprendizaje sucesivo** (Rawson & Dunlosky): una carta «schwer» vuelve en la misma sesión, tras 3, 5 y 8 cartas (máx. 3 veces), hasta que se recuerda una vez con «mittel» o «leicht». Una carta **nueva** marcada «mittel» se vuelve a preguntar una vez tras 5 cartas.
4. **Intercalado** (*interleaving*): las nuevas del día se mezclan y se reparten entre los repasos, para que no se aprenda el orden y las palabras parecidas no salgan seguidas.
5. **Dispersión ±10 %** en intervalos ≥ 3 días, para que las cartas aprendidas juntas no vuelvan siempre juntas.

6. **Dos direcciones**: además de *palabra → significado* (reconocer) está *significado + frase con hueco → palabra* (producir), que entrena el vocabulario activo. La dirección inversa se activa cuando la normal ya tiene un intervalo ≥ 3 días y la carta tiene `luecke`, y **nunca** salen las dos direcciones de la misma carta el mismo día (se respondería desde la memoria a corto plazo). Por eso `bedeutung` no puede contener la palabra ni su familia. Clave de progreso: `id` (normal) e `id:r` (inversa); cada una con su propio estado.

Estado por carta: `intervall` (días), `ease` (inicio 2.5, rango 1.3–3.0), `faellig`, `letzte`, `erstmals`, `wiederholungen`, `bewertung`, `ts`.

| Situación | schwer | mittel | leicht |
|---|---|---|---|
| Carta nueva o ya vista hoy (fase de aprendizaje) | 1 día, ease −0.20 (una vez al día), **otra vez hoy** | 1 día (+ otra vez hoy si es nueva) | 3 días, ease +0.15 |
| Repaso de días anteriores | 1 día, ease −0.20, **otra vez hoy** | `intervall × ease`, mín. 2; si ease < 2.5 sube +0.05 | `intervall × ease × 1.3`, mín. 4; ease +0.15 |

Los botones muestran qué pasará: «gleich nochmal», «morgen», «in 4 Tagen»…

**Cola de la sesión**: primero las vencidas (`faellig ≤ hoy`), ordenadas por `faellig` y luego por `ease` ascendente (las más difíciles antes). Las nuevas son las más antiguas del deck (orden de las lecciones), hasta `NEW_CARDS_PER_DAY` menos las ya empezadas hoy; se mezclan y se reparten entre los repasos. Al terminar: «Noch 10 neue Karten lernen».

**Sincronización**: cada valoración se guarda al momento en `localStorage` (cola pendiente). Se envía en lote a `POST /api/fortschritt` cada 10 valoraciones, al terminar la sesión y en `visibilitychange → hidden` (`fetch` con `keepalive`). El servidor fusiona por carta y gana el `ts` más reciente. Así se evitan cientos de commits al día y funciona aunque se corte la conexión un momento.

**Filtro de cartas** (`src/lib/filter.js`): un selector arriba en Lernen limita la sesión a las cartas de mi deck según el día en que se crearon (`erstelltAm`, el día de clase de esa palabra). Opciones: «Ganzes Deck», «Letzte 7 Tage», «Letzte 15 Tage», «Letzter Monat» (30 días) y cada uno de los últimos 7 días con palabras nuevas («Heute», «Gestern», «So 13.12.»…), con el número de cartas. Se guarda por persona y grupo en el móvil (`wortschatz.lernfilter.<…>`); un día suelto de hace más de 7 días vuelve a «Ganzes Deck».
- Con filtro, la repetición espaciada funciona igual (vencidas + nuevas del periodo), pero **sin el límite de nuevas por día**: si eliges unos días concretos, quieres estudiar esas palabras.
- Si en el periodo no queda nada pendiente: «Trotzdem üben» repasa todas las cartas del periodo mezcladas, **sin valoración**: no se guarda nada ni cambia el plan (repasar antes de tiempo con «leicht» inflaría los intervalos). «Schwer» repite la carta en la misma sesión.

### 4.5 Diseño del reverso
```
die Erziehung                       🔊
Nomen · Pl.: kein Plural
──────────────────────────────
Bedeutung   Eltern und Lehrer zeigen Kindern, …
Beispiele   • Die Erziehung der Kinder …
            • Meine Eltern haben …
Ähnlich     …      Gegenteil  …
Wortfamilie erziehen
⚠ Achtung   Nicht verwechseln: die Bildung … · die Ausbildung …
```
- Sustantivos: `artikel` coloreado (der azul, die rojo, das verde; convención habitual en clases de alemán).
- Verbos: `formen` y `rektion` bajo el título; `merkmale` como etiquetas pequeñas.
- Las secciones vacías no se muestran.

### 4.6 Profil
Grupo, nombre, rol, cartas creadas, cartas en el deck. Otros grupos en los que está la persona («wechseln»), «Einer weiteren Gruppe beitreten» y «Abmelden» (solo del grupo actual). En la clase, «Schnupperrunde teilen» (enlace de invitación, ver SPIEL.md) y «Rundgang durch die App».

---

## 5. API (6 funciones en `/api`; `api/spiel.js` en `docs/SPIEL.md`)

Todas exigen `x-pin` y `x-nutzer` (salvo `login`). Errores con `{ "fehler": "Mensaje en alemán" }`.

| Archivo | Método y ruta | Descripción |
|---|---|---|
| `api/login.js` | `POST /api/login` `{pin, name, bestaetigt?}` | → `{rolle, slug, name, existiert}` |
| `api/karten.js` | `GET /api/karten` | Todas las cartas (con `eigene`). `Cache-Control: private, no-store` (la respuesta depende de quién pregunta; la caché de 10 s está en el servidor) |
| | `POST /api/karten` `{karte}` | Guarda una carta nueva y la añade al deck del creador. 409 si es duplicada |
| | `PUT /api/karten?id=…` `{karte}` | Edita (creador o profesora). Si cambia `wort`, recalcula `schluessel`, pero **no** el `id` |
| | `DELETE /api/karten?id=…` | Reglas de §3 |
| `api/generieren.js` | `POST /api/generieren` `{eingabe, neu?}` | → `{duplikat, imDeck}` · `{entwurf, hinweis, restHeute}` · 429 |
| `api/nutzer.js` | `GET /api/nutzer` | Lista `[{name, slug, anzahl}]` |
| | `GET /api/nutzer?slug=…` | Deck de esa persona (sin `fortschritt` si no es el propio) |
| | `POST /api/nutzer` `{aktion: "hinzufuegen"\|"entfernen", id}` | Modifica el deck **propio** |
| `api/fortschritt.js` | `POST /api/fortschritt` `{updates: {id: estado}}` | Fusión por `ts` en el archivo propio |

Código compartido en `api/_lib/` (los archivos que empiezan por `_` no cuentan como funciones): `github.js`, `auth.js`, `schluessel.js`, `anthropic.js`.

---

## 6. Acceso a GitHub (`api/_lib/github.js`)

- **Leer**: `GET /repos/{DATA_REPO}/contents/{path}?ref={DATA_BRANCH}` con la respuesta JSON normal, que trae `content` en base64 y el `sha`. Si el archivo pasa de 1 MB, `content` llega vacío: entonces se pide el contenido aparte con `Accept: application/vnd.github.raw+json` y se usa el `sha` de la primera respuesta. Caché en memoria de 10 s por instancia.
- **Escribir**: `PUT …/contents/{path}` con `content` en base64, el `sha` leído y un mensaje claro (`"Karte: Erziehung (victor)"`, `"Fortschritt: victor"`).
- **Conflicto** (409/422 por `sha` desactualizado): releer, volver a aplicar el cambio y reintentar hasta 3 veces.
- Ventaja: el historial de git es la copia de seguridad. Si alguien borra algo por error, se recupera desde GitHub.

---

## 7. Pasos de implementación (MVP)

Cada paso termina con algo desplegado y probado en el móvil. Para probar, usar `vercel dev` con `DATA_BRANCH=test` (una rama `test` en el repo de datos), igual que el `BEGIN…ROLLBACK` del ERP: nunca se prueba contra `main`.

1. **Base y lectura**: proyecto Vite + React, PWA (`vite-plugin-pwa`, manifest con nombre «Wortschatz», iconos), `_lib/github.js`, `_lib/auth.js`, login, pestaña **Karten** con las 58 cartas, reverso y 🔊.
2. **Crear cartas**: `generieren.js` con el prompt de `PROMPT.md`, formulario de borrador editable, guardar/editar/borrar, duplicados y límite diario. Probar las 10 entradas de `PROMPT.md`.
3. **Decks y Lernen**: «Mein Deck» / «Deck von …», añadir y quitar, `srs.js` con tests, pantalla Lernen y sincronización por lotes.
4. **Pulido**: perfil, estados de carga y error en alemán, funcionamiento offline de la consulta (última copia de `karten.json` en `localStorage`), pruebas en Android y iPhone.

## 8. Fase 2 (después)
Organización por Lektion/etiquetas, estadísticas, búsqueda avanzada, exportar a Anki y moderación de la profesora (marcar cartas como revisadas).
