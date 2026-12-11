# Wortschatz — instrucciones para Claude Code

Lee `docs/SPEC.md` (qué construir), `docs/PROMPT.md` (prompt y esquema de la IA) y `docs/SPIEL.md` (juego y rankings) antes de empezar. Trabaja por los pasos de la SPEC (§7), uno cada vez, y para al final de cada paso para que lo pruebe.

## Reglas
- **Toda la interfaz en alemán** y con ortografía suiza: `ss`, nunca `ß`. Nada de castellano ni de inglés en la UI.
- **Mobile-first**: se usará sobre todo en el móvil. Botones grandes y pensados para el pulgar.
- **Secretos solo en el servidor** (`process.env` dentro de `/api`). El frontend nunca llama a GitHub ni a Anthropic directamente.
- **Máximo 12 funciones en Vercel (Hobby)**: hay 6 archivos en `/api` (login, karten, generieren, nutzer, fortschritt, spiel); el código compartido va en `api/_lib/` y los tests en `api/_tests/` (las carpetas con `_` no cuentan como funciones).
- **El esquema de la carta es un contrato** entre `karten.json`, `PROMPT.md` y la UI. Si cambia un campo, se actualizan los tres.
- **Permisos en el servidor**: el rol y el **grupo** se calculan desde el PIN en cada petición; nunca se fía del cliente. Cada grupo tiene sus datos aparte (SPEC §3a); todo acceso a datos pasa por `datei(gruppe, …)` y `kartenLesen(gruppe)` de `api/_lib/gruppen.js`.
- **Nada de `alert` / `confirm` / `prompt`**: modales propios.
- **Pruebas** contra la rama `test` del repo de datos (`DATA_BRANCH=test`), nunca contra `main`.
- La lógica de repetición (`src/lib/srs.js`) y `schluessel` son funciones puras y llevan tests (Vitest).
- Stack: React + Vite + `vite-plugin-pwa`, JavaScript (sin TypeScript), CSS simple o CSS Modules. Nada de librerías de UI pesadas.

## Vercel (ya configurado)
- Proyecto `wortschatz` en el equipo Hobby «FlowBase». Producción: https://wortschatz-phi.vercel.app
- El proyecto se creó con el preset «Other» porque el repo aún no tenía código. **En el paso 1 crea `vercel.json` con `{ "framework": "vite" }`** para que Vercel construya con Vite.
- Variables ya definidas: `ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL`, `GITHUB_TOKEN`, `DATA_REPO`, `CLASS_PIN`, `TEACHER_PIN`, `DAILY_CARD_LIMIT`, `NEW_CARDS_PER_DAY`. `DATA_BRANCH` vale `main` en Production y `test` en Preview/Development, así que los despliegues de prueba nunca tocan los datos reales.
- Las claves son secretas en Vercel y `vercel env pull` no las descarga: para `vercel dev` en local, Víctor pega a mano en `.env.local` (que está en `.gitignore`) `ANTHROPIC_API_KEY`, `GITHUB_TOKEN` y los PIN.
