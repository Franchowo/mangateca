# 🌸 Mangateca ♡

Una app web privada y kawaii para gestionar tu colección de **manga, manhwa, manhua, novelas ligeras y manga europeo**.
Es un solo `index.html`: no necesita servidor, base de datos ni cuenta.

## ✨ Funciones

- **Búsqueda en AniList**: portada, autoría, géneros, sinopsis, estado de publicación y nº de tomos automáticos. El tipo (manga, manhwa, manhua, novela) se detecta según el país de origen.
- **Entradas manuales** para lo que no está en AniList (manga europeo, ediciones especiales, artbooks…), con portada por URL o subiendo una foto (se reduce de tamaño automáticamente).
- **Checklist de tomos**: toca un tomo para pasarlo de ◻️ no lo tengo → 💗 lo tengo → ✅ leído. También puedes marcarlos todos, marcar un rango y añadir o quitar tomos.
- **Por obra**: porcentaje completado, tomos que faltan (p. ej. «3, 5–8»), leídos, dinero invertido, valoración ★, notas, editorial y edición.
- **Estado de la colección**: coleccionando, completada, en pausa o abandonada. Se marca como **completada** sola (con confeti 🎉) cuando tienes todos los tomos de una obra finalizada.
- **💖 Lista de deseos**:
  - obras con prioridad (♥ a ♥♥♥) y coste estimado;
  - «Tomos que me faltan» de todas tus colecciones, con un botón para marcar que ya tienes el siguiente;
  - **lista de la compra** que se copia al portapapeles.
- **Inicio con estadísticas**: obras casi completas, pendientes de leer, progreso por tipo, editoriales favoritas, últimas añadidas y **🎲 «¿Qué leo hoy?»**.
- **Biblioteca** con buscador, filtros (tipo, estado, solo incompletas), 8 formas de ordenar y vista en portadas o en lista.
- **Sincronizar con AniList**: actualiza los tomos y el estado de las series en curso, una a una o todas a la vez. Para ediciones con un nº de tomos distinto (kanzenban, 2 en 1…) puedes desactivar la sincronización de tomos.
- **Copias de seguridad**: exportar/importar en JSON (fusionando o reemplazando) y exportar a CSV para Excel.
- Tema claro rosita / oscuro violeta, moneda configurable y diseño adaptado al móvil.
- **Se puede instalar como app (PWA)** y funciona sin conexión (salvo la búsqueda en AniList).

## 🚀 Cómo usarla

**Opción rápida:** haz doble clic en `index.html` y se abrirá en tu navegador.

**Opción recomendada (para usarla también en el móvil): GitHub Pages**
1. Crea un repositorio en GitHub (puede ser privado si tienes GitHub Pro; si no, público. Tus datos **no** se suben al repositorio, solo el código).
2. Sube estos archivos.
3. Ve a *Settings → Pages → Branch: `main` / root* y guarda.
4. Abre `https://TU-USUARIO.github.io/NOMBRE-REPO/`. En el móvil, usa «Añadir a pantalla de inicio» para instalarla como app.

También sirve cualquier hosting estático (Netlify, Cloudflare Pages, Vercel…).

## 💾 Sobre tus datos

Todo se guarda en el `localStorage` **del navegador y dispositivo** donde uses la app. Por eso:
- Exporta una copia JSON de vez en cuando (⚙️ Ajustes → Exportar JSON).
- Para pasar tu colección a otro dispositivo: exporta en uno e importa en el otro.
- Si borras los datos de navegación de ese sitio, se borra la colección.
- Las portadas subidas como imagen ocupan espacio; si tienes muchísimas, usa URLs.

## 🧱 Archivos

| Archivo | Qué es |
|---|---|
| `index.html` | La app completa (HTML + CSS + JS) |
| `manifest.webmanifest`, `icon.svg` | Para instalarla como app |
| `sw.js` | Service worker para que funcione sin conexión |

Datos de obras y portadas: [AniList](https://anilist.co) (API GraphQL pública).
