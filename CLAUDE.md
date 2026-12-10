# Wortschatz — instrucciones para Claude Code

Lee `docs/SPEC.md` (qué construir) y `docs/PROMPT.md` (prompt y esquema de la IA) antes de empezar. Trabaja por los pasos de la SPEC (§7), uno cada vez, y para al final de cada paso para que lo pruebe.

## Reglas
- **Toda la interfaz en alemán** y con ortografía suiza: `ss`, nunca `ß`. Nada de castellano ni de inglés en la UI.
- **Mobile-first**: se usará sobre todo en el móvil. Botones grandes y pensados para el pulgar.
- **Secretos solo en el servidor** (`process.env` dentro de `/api`). El frontend nunca llama a GitHub ni a Anthropic directamente.
- **Máximo 12 funciones en Vercel (Hobby)**: solo los 5 archivos de `/api` de la SPEC §5; el código compartido va en `api/_lib/`.
- **El esquema de la carta es un contrato** entre `karten.json`, `PROMPT.md` y la UI. Si cambia un campo, se actualizan los tres.
- **Permisos en el servidor**: el rol se calcula desde el PIN en cada petición; nunca se fía del cliente.
- **Nada de `alert` / `confirm` / `prompt`**: modales propios.
- **Pruebas** contra la rama `test` del repo de datos (`DATA_BRANCH=test`), nunca contra `main`.
- La lógica de repetición (`src/lib/srs.js`) y `schluessel` son funciones puras y llevan tests (Vitest).
- Stack: React + Vite + `vite-plugin-pwa`, JavaScript (sin TypeScript), CSS simple o CSS Modules. Nada de librerías de UI pesadas.
