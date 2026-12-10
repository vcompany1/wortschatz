# Wortschatz — Puesta en marcha (lo que tienes que hacer tú)

Unos 15 minutos. Al final tendrás todo lo que Claude Code necesita para construir la app.

## 1. Crear los dos repos en `vcompany1`
1. **`wortschatz`**: público o privado, como prefieras. Sube aquí el contenido de la carpeta `wortschatz/` de este paquete (`CLAUDE.md` y `docs/`).
2. **`wortschatz-daten`**: **privado**, porque contiene los nombres de los compañeros. Sube el contenido de la carpeta `wortschatz-daten/` (`karten.json`, `nutzer/victor.json` y `README.md`).
3. En `wortschatz-daten`, crea una rama **`test`** a partir de `main`. Es la que se usa para probar.

## 2. Clave de la API de Anthropic
La suscripción de claude.ai no incluye la API, así que hay que crear la clave aparte:
1. Entra en **console.anthropic.com**. Puedes usar el mismo email.
2. **Billing**: añade crédito. Con 10 USD hay para muchos meses con 15 alumnos.
3. **Limits**: pon un límite de gasto mensual bajo (por ejemplo, 10 USD) como red de seguridad.
4. **API Keys → Create Key** y llámala `wortschatz`. **Cópiala en ese momento**, porque después no se vuelve a mostrar.

## 3. Token de GitHub (solo para el repo de datos)
1. GitHub → **Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token**.
2. **Repository access**: *Only select repositories* → `wortschatz-daten`.
3. **Permissions → Contents: Read and write**. Nada más.
4. **Expiration**: una fecha posterior al final del curso (por ejemplo, marzo de 2027).

## 4. Vercel
1. **Add New → Project** e importa `vcompany1/wortschatz`.
2. **Settings → Environment Variables**:

| Variable | Valor |
|---|---|
| `ANTHROPIC_API_KEY` | la clave del paso 2 |
| `ANTHROPIC_MODEL` | `claude-haiku-5-5` |
| `GITHUB_TOKEN` | el token del paso 3 |
| `DATA_REPO` | `vcompany1/wortschatz-daten` |
| `DATA_BRANCH` | `main` (en Production) |
| `CLASS_PIN` | el PIN de 4 dígitos para la clase |
| `TEACHER_PIN` | un PIN de 6 dígitos para la profesora |
| `DAILY_CARD_LIMIT` | `20` |
| `NEW_CARDS_PER_DAY` | `10` |

3. Para probar en local: `vercel env pull`, y en tu `.env.local` cambia `DATA_BRANCH=test`.

## 5. Arrancar con Claude Code
En la carpeta del repo `wortschatz`:
> Lee CLAUDE.md y docs/SPEC.md y empieza por el paso 1.

## 6. Al estrenarla
- Regístrate como **«Víctor»** para quedarte con tus 58 cartas.
- Comparte con la clase la URL (`wortschatz….vercel.app`) y el PIN de 4 dígitos. En el móvil: menú del navegador → «Zum Startbildschirm hinzufügen».
- Pasa a la profesora su PIN por separado.
