# 🌸 Mangateca ♡

Una app web privada y kawaii para gestionar tu colección de **manga, manhwa, manhua, novelas ligeras y manga europeo**.
Es un solo `index.html`: no necesita servidor, base de datos ni cuenta.

## ✨ Funciones

- **Búsqueda en AniList**: portada, autoría, géneros, sinopsis, estado de publicación y nº de tomos automáticos. El tipo (manga, manhwa, manhua, novela) se detecta según el país de origen.
- **Edición española con [Listado Manga](https://www.listadomanga.es)** (requiere el guardado en Google Drive): busca la obra por su título en España o vincula una que ya tengas («🔖 Edición española» en su ficha). Trae editorial, formato, tomos publicados y anunciados en España, el precio real de cada tomo y la fecha del próximo. Con esos precios, «invertido» y «lo que falta» salen exactos.
- **Calendario de novedades**: los próximos tomos de tus obras vinculadas a Listado Manga, con su fecha en España, en el inicio y en una vista de mes.
- **Gasto real**: cada tomo que marcas como «lo tengo» cuenta en el gasto de su mes, con su precio real. Puedes ponerte un presupuesto mensual (⚙️ Ajustes).
- **Escáner de ISBN**: en «＋ Añadir», escanea el código de barras de un tomo con la cámara (o escribe el ISBN) para marcarlo como tuyo o añadir la obra. El título se consulta en Google Books u Open Library; solo se envía el ISBN.
- **Ediciones**: si tienes varias ediciones de una obra (normal, kanzenban, especial…), se agrupan en una sola tarjeta.
- **Estantería de lomos**: una vista de la biblioteca que imita la balda real, ordenable por editorial o por color.
- **Compartir** (requiere Google Drive): un enlace de solo lectura con tu lista de deseos y, si quieres, tu colección. Quien lo abre no ve tus notas ni puede cambiar nada; puedes cambiar o desactivar el enlace cuando quieras.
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
- **☁️ Guardado en Google Drive** (opcional): cada cambio se guarda en una hoja de Google Sheets de tu Drive, la misma colección se sincroniza entre móvil y ordenador, y cada día se guarda una copia JSON en una carpeta de Drive.
- **Copias de seguridad**: exportar/importar en JSON (fusionando o reemplazando) y exportar a CSV para Excel.
- Tema claro rosita / oscuro violeta, moneda configurable y diseño adaptado al móvil.
- **Se puede instalar como app (PWA)** y funciona sin conexión (salvo la búsqueda en AniList).

## 🚀 Cómo usarla

**App:** https://franchowo.github.io/mangateca/ (GitHub Pages, rama `main`). En el móvil, ábrela y usa «Añadir a pantalla de inicio» para instalarla como app.

La primera vez, cada dispositivo pide tu **clave** (la de la hoja: menú *🌸 Mangateca → Ver mi clave*) y la recuerda. A partir de ahí entra directamente y trae tu colección de Google Drive.

## 🔒 Acceso privado

El repositorio es público, pero tu colección no:

- Tus datos **no** están en el repositorio: viven en tu hoja de Google Sheets y en cada dispositivo donde entras.
- La URL del servidor (`WEB_APP_URL` en `index.html`) **no es un secreto**: cualquiera que abra la página la ve. La protección real es la **clave**: el servidor de Apps Script rechaza cualquier petición sin ella, y la clave solo se guarda en tus dispositivos, nunca en el repositorio.
- La pantalla de bloqueo es comodidad visual. Tras 3 claves incorrectas, ese dispositivo espera 1 min, 5 min, 30 min, 2 h y como máximo 24 h antes de volver a intentarlo. Es por dispositivo a propósito: un bloqueo en el servidor permitiría a cualquiera bloquearte a ti.
- **🔒 Cerrar sesión** (cabecera o Ajustes) olvida la clave y borra la copia de tu colección en ese dispositivo; tu colección sigue en Drive.
- **Si pierdes un dispositivo:** en la hoja, menú *🌸 Mangateca → Generar una clave nueva*. Los dispositivos con la clave antigua vuelven a la pantalla de bloqueo.
- Si alguien abre la app sin tu clave, solo ve la pantalla de bloqueo.

## ☁️ Guardar en Google Drive (Google Sheets)

Usa una hoja de cálculo de **tu** Drive con un pequeño script (Apps Script) que hace de servidor privado. No necesitas Google Cloud ni pagar nada.

1. Crea una hoja nueva en [sheets.new](https://sheets.new) (por ejemplo, «Mangateca»).
2. Ve a **Extensiones → Apps Script**, borra el código que aparece y pega el contenido de [`apps-script/Code.gs`](apps-script/Code.gs). También puedes copiarlo desde la app: ⚙️ Ajustes → Cómo configurarlo → *Copiar código del servidor*.
3. Guarda, elige la función **`configurar`** en el desplegable y pulsa **▶ Ejecutar**. Autoriza los permisos: *Configuración avanzada → Ir a … (no seguro) → Permitir*. Sale ese aviso porque el script es tuyo y no está verificado por Google. En el registro de ejecución verás tu **clave**; también puedes verla en la hoja, en el menú *🌸 Mangateca → Ver mi clave*.
4. Pulsa **Implementar → Nueva implementación → ⚙️ Aplicación web**, con *Ejecutar como*: **Yo** y *Quién tiene acceso*: **Cualquier usuario**. Copia la URL que termina en `/exec`.
5. Pon esa URL en `WEB_APP_URL` dentro de `index.html` (o, sin tocar el código, en la app: ⚙️ Ajustes → *Tu Google Drive → Usar otro servidor*). Después, en cada dispositivo, escribe la clave en la pantalla de bloqueo.

**Cómo funciona**
- La app sigue guardando en el navegador (funciona sin conexión) y sube los cambios a la hoja unos segundos después de cada edición. Si no hay internet, los sube al volver la conexión.
- Al abrirla, al volver a la pestaña y cada 5 minutos trae los cambios hechos en otros dispositivos. Si una misma obra se edita en dos sitios, gana la última modificación. Las obras borradas se borran en todos.
- La hoja tiene una pestaña **Obras** con columnas legibles (tengo, faltan, %, estado…), útil para consultarla desde Drive. Para editar, usa la app: los cambios hechos a mano en la hoja se ignoran y se sobrescriben.
- Las portadas que subes como imagen se guardan en la pestaña **Portadas**.
- **Copia de seguridad diaria** automática en la carpeta de Drive «Mangateca · copias de seguridad» (se guardan las 30 últimas). Esos archivos se pueden importar en la app con *Importar JSON*.
- Seguridad: la URL solo responde a quien tenga la clave. La clave se guarda en tu navegador y no se incluye en las copias exportadas. Si crees que alguien la conoce: menú *🌸 Mangateca → Generar una clave nueva*.
- **Listado Manga**: el script también hace de intermediario con listadomanga.es (el navegador no puede leer esa web directamente). Solo lee páginas públicas que su `robots.txt` permite (`lista.php` y `coleccion.php`), guarda lo descargado 6 horas en caché y la app enlaza siempre a la ficha original. La primera vez pedirá un permiso nuevo: «conectarse a un servicio externo».
- Si actualizas `Code.gs`: *Implementar → Gestionar implementaciones → ✏️ → Nueva versión*. Así la URL no cambia. Después ejecuta `python3 tools/embed-gs.py` para actualizar la copia incrustada en `index.html`.

## 🧱 Archivos

| Archivo | Qué es |
|---|---|
| `index.html` | La app completa (HTML + CSS + JS) |
| `manifest.webmanifest`, `icon.svg`, `favicon.svg`, `favicon.ico`, `icons/` | Para instalarla como app (iconos de Android, iOS y pestaña) |
| `sw.js` | Service worker para que funcione sin conexión |
| `apps-script/Code.gs` | Servidor para guardar en Google Sheets / Drive |
| `tools/embed-gs.py` | Copia `Code.gs` dentro de `index.html` |
| `tools/make-icons.py` | Genera los PNG y `favicon.ico` a partir de `icon.svg` y `favicon.svg` |

Datos de obras y portadas: [AniList](https://anilist.co) (API GraphQL pública).
