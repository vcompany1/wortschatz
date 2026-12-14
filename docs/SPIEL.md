# Spielen — juego con rankings

Opción extra y divertida, **aparte de «Lernen»**: usa las mismas cartas, pero **no modifica la planificación de repasos**. «Lernen» sigue siendo el sitio para memorizar a largo plazo; «Spielen» sirve para motivar, repasar en clase o competir un rato.

## 1. Qué dice la investigación y cómo lo aplicamos

| Hallazgo | Fuente | Decisión en la app |
|---|---|---|
| La gamificación tiene efectos **pequeños pero reales** sobre el aprendizaje (cognitivo g = .49, motivación .36, conducta .25). Funciona mejor si incluye **interacción social**, y sobre todo **competición combinada con colaboración**. | Sailer & Homner (2020), *Educational Psychology Review* 32, 77–112 | Rankings individuales **más** un **objetivo de clase** común («1000 respuestas correctas esta semana, entre todos»). |
| Los rankings motivan a quien va arriba, pero **pueden desmotivar a quien va abajo**. Una clasificación que puntúa la **mejora** subió la motivación y el rendimiento de los alumnos flojos (+0.43 DE) sin perjudicar a los buenos. | Revisiones sobre leaderboards; Hermes, Huschens, Rothlauf & Schunk (2019), ensayo aleatorizado con ~400 alumnos | **Reinicio semanal** (todos empiezan de cero cada lunes), **récord personal** visible («schlag dich selbst!») y una **clasificación semanal por respuestas correctas**, que premia practicar y no solo ser rápido. Se muestran el top 10 y tu propia posición. |
| Los tests de opción múltiple fortalecen la memoria **si las opciones incorrectas compiten** (son plausibles): obligan a recuperar por qué cada una es falsa. | Little & Bjork (2012, 2015) | Las opciones falsas son de **la misma categoría** (verbo con verbos, adjetivo con adjetivos…) y, si es posible, del **mismo deck**. |
| Sin corrección, la opción múltiple puede hacer que se aprendan las respuestas falsas. Con **feedback inmediato** desaparece ese efecto negativo y aumenta el positivo. | Roediger & Marsh (2005); Butler & Roediger (2008) | Tras cada respuesta: verde o rojo y **«Richtig wäre: …»**. Al final, una lista de **«Das üben wir noch»** con la palabra y su significado. |
| Producir la palabra (significado → palabra) se recuerda mejor que reconocerla. | Efecto de generación; práctica de recuperación | Las preguntas *significado → palabra* y *frase con hueco* salen **3 veces más** que *palabra → significado*. Los **artículos** (der/die/das) tienen su propio tipo, porque es el error más típico en alemán. |
| La presión de tiempo motiva a unos y bloquea a otros. Recomendación: que el tiempo sea un **bonus**, no un castigo. | Estudios con Kahoot y quizzes cronometrados; Wang & Tahir (2020), revisión de 93 estudios | En **Runde**, acertar da 100 puntos aunque tardes; la rapidez solo suma un **extra** (hasta +50). El modo contrarreloj (**Sprint**) es opcional. |

## 2. Modos

- **Runde (10 preguntas):** cuenta la precisión, con un extra por rapidez. Cada respuesta correcta da 100 puntos, más hasta +50 si respondes en menos de 3 s (0 a partir de 12 s), más hasta +30 por racha (desde 3 aciertos seguidos). El ranking se ordena por puntos y, en caso de empate, por el menor tiempo. **El tiempo es privado**: cada uno lo ve en su propio resultado, pero ni el ranking ni el servidor lo muestran a los demás.
- **Sprint (60 s):** tantas como puedas. Cada correcta da 100 puntos más la racha (hasta +30). **Cada fallo resta 2 segundos**, para que no compense responder al azar.

## 3. Tipos de pregunta

| Tipo | Pregunta | Opciones |
|---|---|---|
| `artikel` | «der, die oder das?» + *Kichererbse* | der / die / das |
| `bedeutungWort` | explicación + categoría gramatical | 4 palabras de la misma categoría |
| `luecke` | frase con hueco | 4 soluciones de otros huecos con el mismo número de partes |
| `wortBedeutung` | la palabra (con artículo) | 4 explicaciones |

Cada carta aparece **una sola vez** por partida mientras queden cartas, y nunca dos veces seguidas.

## 4. Rankings

- **Por deck y modo:** «Alle Karten» y cada «Deck von …», con las pestañas **Woche** y **Allzeit**. «Mein Deck» no tiene ranking propio porque es distinto para cada uno; solo cuenta para la clasificación semanal.
- **Wochenwertung:** suma de respuestas correctas en todas las partidas de la semana.
- **Todos los registrados aparecen**: quien aún no ha jugado sale en cada lista, debajo de los que han jugado, en gris, sin puesto ni medalla («noch nicht gespielt» / «0 ✓»).
- **Klassenziel:** 1000 respuestas correctas por semana entre todos, con una barra de progreso.
- La semana es la ISO (de lunes a domingo), con la hora de Basilea.

## 5. Datos y servidor

- El servidor **recalcula los puntos** a partir de las respuestas, comparándolas con las cartas reales: el navegador no puede inventarse aciertos. Comprueba también que las cartas sean del deck elegido, que una Runde tenga como mucho 10 preguntas y que el Sprint no supere los 60 s (más un margen).
- Se guarda en `nutzer/<slug>.json` → `spiel`:
  ```json
  { "woche": "2026-W50", "richtigWoche": 42, "rundenWoche": 6,
    "rekorde": { "alle|runde": { "woche": { "punkte": 1320, "richtig": 9, "fragen": 10, "zeitMs": 48000, "am": "2026-12-10", "kw": "2026-W50" },
                                  "allzeit": { "punkte": 1320, "richtig": 9, "fragen": 10, "zeitMs": 48000, "am": "2026-12-10" } } } }
  ```
- Función `api/spiel.js`: `GET ?deck=&modus=` (rankings) y `POST { deck, modus, antworten }` (resultado).
- Límite conocido: los tiempos los mide el móvil y no se pueden verificar. Para una clase de 15 personas que se conocen, es suficiente.

## 6. Ideas para más adelante

- **Equipos** (por ejemplo, mesa contra mesa) que juntan sus puntos: la combinación de competición y colaboración es la que mejor funciona según Sailer & Homner.
- **Modo clase en directo** tipo Kahoot, con la profesora proyectando las preguntas.
- **Respuesta escrita** (sin opciones) como nivel «Profi»: más difícil y más eficaz para recordar.

## Schnupperrunde (enlace de invitación)

Objetivo: que más gente de la clase pruebe la app. Primero se juega y después uno se registra, cuando ya hay un motivo (su puesto en el ranking).

- **Enlace**: `https://wortschatz-phi.vercel.app/#runde=<PIN>&tag=<AAAA-MM-DD>`. El PIN va en la parte `#`, que el navegador nunca envía al servidor ni queda en registros; la app la lee al arrancar (también con `hashchange`) y la borra de la barra de direcciones al momento (`src/lib/schnupper.js`).
- **Quién lo comparte**: en el Profil, «Schnupperrunde teilen», solo en la clase y solo con el rol `schueler` (un enlace nunca lleva el PIN de la profesora). Se elige el día entre los últimos 5 con cartas nuevas (`erstelltAm`); se comparte con el menú del móvil o se copia.
- **Ronda**: Runde normal de 10 preguntas con las cartas creadas ese día (si ese día no hay ninguna, las del último día con cartas). Los distractores salen de todas las cartas del grupo. Para cargarlas basta el PIN: `GET /api/karten` acepta un «gast» sin `x-nutzer`, **solo lectura** (sin `erstelltVon`; POST/PUT/DELETE, `nutzer` y `spiel` siguen pidiendo nombre).
- **Después**: «Wie heisst du?» → `POST /api/login` (con el «Bist du das?» de siempre) → el resultado se envía como partida normal (`deck: alle`, `modus: runde`), así que **cuenta en el ranking** y se muestra el puesto de la semana. Quien ya tenía sesión en ese grupo juega con su nombre y el resultado se guarda al momento, sin paseo.
- **Paseo por la app** (`Rundgang.jsx`): una hoja sobre la navegación que va cambiando de pestaña para enseñar la pantalla real: ranking → copiar al deck las palabras del día (un toque) → Lernen (valorar schwer/mittel/leicht) → Neue Karte (IA) → Karten (decks) → Spielen (Runde/Sprint) → añadir a la pantalla de inicio. Se puede saltar y repetir desde el Profil.
- **Vista previa en WhatsApp**: etiquetas Open Graph en `index.html` e imagen `public/vorschau.png`.
