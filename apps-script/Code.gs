/**
 * 🌸 Mangateca ♡ — almacenamiento en Google Sheets (Apps Script)
 *
 * Cómo instalarlo (resumen; guía completa en el README o en la app → ⚙️ Ajustes):
 *  1. Crea una hoja de cálculo nueva en Google Sheets.
 *  2. Extensiones → Apps Script → borra lo que haya y pega este archivo entero.
 *  3. Guarda, elige la función «configurar» y pulsa ▶ Ejecutar (autoriza los permisos).
 *     En el registro de ejecución verás tu CLAVE.
 *  4. Implementar → Nueva implementación → Aplicación web
 *     · Ejecutar como: Yo   · Quién tiene acceso: Cualquier usuario
 *     Copia la URL que termina en /exec.
 *  5. En la app: ⚙️ Ajustes → Guardar en Google Drive → pega URL y clave → Conectar.
 *
 * Hojas que crea:
 *  · Obras     → una fila por obra (columnas legibles + datos internos). Edita en la app, no aquí.
 *  · Portadas  → imágenes subidas desde la app (troceadas).
 *  · Borradas  → registro de obras eliminadas (para sincronizar varios dispositivos).
 *  · Ajustes   → ajustes compartidos y fecha de la última sincronización.
 * Además guarda una copia JSON diaria en la carpeta de Drive «Mangateca · copias de seguridad»
 * (conserva las últimas 30).
 */

const HOJA_OBRAS = 'Obras', HOJA_PORTADAS = 'Portadas', HOJA_BORRADAS = 'Borradas', HOJA_AJUSTES = 'Ajustes';
const TROZO = 45000;                       // las celdas admiten 50.000 caracteres
const COPIAS_MAX = 30;
const COPIA_CADA_MS = 20 * 3600 * 1000;    // ~1 copia al día
const CARPETA_COPIAS = 'Mangateca · copias de seguridad';

const TIPOS = {manga: 'Manga', manhwa: 'Manhwa', manhua: 'Manhua', novela: 'Novela ligera', europeo: 'Manga europeo', otro: 'Otro'};
const PUB = {ongoing: 'En publicación', finished: 'Finalizada', hiatus: 'En hiatus', cancelled: 'Cancelada', upcoming: 'Próximamente', unknown: 'Desconocido'};
const COL = {collecting: 'Coleccionando', completed: 'Completada', paused: 'En pausa', dropped: 'Abandonada'};
const CABECERA = ['ID', 'Título', 'Tipo', 'Lista', 'Editorial', 'Edición', 'Tengo', 'Total', 'Faltan', 'Tomos que faltan', 'Leídos',
  '% completado', 'Estado publicación', 'Estado colección', 'Precio/tomo', 'Valoración', 'Última modificación', '_datos (no editar)'];

/* ---------- menú y configuración ---------- */
function onOpen() {
  SpreadsheetApp.getUi().createMenu('🌸 Mangateca')
    .addItem('Ver mi clave / configurar', 'configurar')
    .addItem('Hacer copia de seguridad ahora', 'copiaManual')
    .addItem('Generar una clave nueva', 'regenerarClave')
    .addToUi();
}

function configurar() {
  prepararHojas_();
  const props = PropertiesService.getScriptProperties();
  let clave = props.getProperty('CLAVE');
  if (!clave) {
    clave = Utilities.getUuid().replace(/-/g, '').slice(0, 24);
    props.setProperty('CLAVE', clave);
  }
  carpetaCopias_(); // así se piden ya los permisos de Drive
  const msg = 'Tu clave de Mangateca es:\n\n' + clave +
    '\n\nPégala en la app (⚙️ Ajustes → Guardar en Google Drive) junto con la URL de la aplicación web (la que termina en /exec).';
  console.log(msg);
  try { SpreadsheetApp.getUi().alert('🌸 Mangateca', msg, SpreadsheetApp.getUi().ButtonSet.OK); } catch (e) { /* ejecutado desde el editor */ }
  return clave;
}

function regenerarClave() {
  PropertiesService.getScriptProperties().deleteProperty('CLAVE');
  return configurar();
}

function copiaManual() {
  copia_(leerEstado_());
  try { SpreadsheetApp.getUi().alert('🌸 Copia guardada en la carpeta «' + CARPETA_COPIAS + '» de tu Drive.'); } catch (e) {}
}

/* ---------- API web ---------- */
function doGet() {
  return json_({ok: true, app: 'Mangateca', mensaje: '🌸 El servidor de Mangateca funciona. Pega esta URL en la app.'});
}

function doPost(e) {
  let lock = null;
  try {
    const req = JSON.parse(e.postData.contents);
    const clave = PropertiesService.getScriptProperties().getProperty('CLAVE');
    if (!clave) throw new Error('Falta la configuración: ejecuta la función «configurar» en Apps Script.');
    if (req.token !== clave) throw new Error('Clave incorrecta.');
    lock = LockService.getScriptLock();
    lock.waitLock(30000);
    prepararHojas_();
    const actual = leerEstado_();
    if (req.action === 'sync') {
      const fusion = fusionar_(actual, req);
      if (firma_(fusion) !== firma_(actual)) escribirEstado_(fusion);
      else marcarSync_();
      copiaDiaria_(fusion);
      return json_({ok: true, data: fusion, time: Date.now()});
    }
    if (req.action === 'backup') {
      copia_(actual);
      return json_({ok: true});
    }
    throw new Error('Acción desconocida.');
  } catch (err) {
    return json_({ok: false, error: String((err && err.message) || err)});
  } finally {
    if (lock) try { lock.releaseLock(); } catch (e) {}
  }
}

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

/* ---------- fusión (misma lógica que en la app) ---------- */
function fusionar_(a, b) {
  const borradas = Object.assign({}, a.deleted || {});
  Object.keys(b.deleted || {}).forEach(k => { borradas[k] = Math.max(+borradas[k] || 0, +b.deleted[k] || 0); });
  const mapa = {};
  (a.series || []).concat(b.series || []).forEach(s => {
    if (!s || !s.id) return;
    const p = mapa[s.id];
    if (!p || (+s.updatedAt || 0) > (+p.updatedAt || 0)) mapa[s.id] = s;
  });
  const series = Object.keys(mapa).map(k => mapa[k]).filter(s => !((+borradas[s.id] || 0) >= (+s.updatedAt || 0)));
  const limite = Date.now() - 365 * 864e5;
  Object.keys(borradas).forEach(k => { if (borradas[k] < limite) delete borradas[k]; });
  const sa = +a.settingsAt || 0, sb = +b.settingsAt || 0;
  return {series: series, deleted: borradas, settings: sb > sa ? (b.settings || {}) : (a.settings || {}), settingsAt: Math.max(sa, sb)};
}

function firma_(st) {
  const s = st.series.slice().sort((x, y) => String(x.id).localeCompare(String(y.id)));
  return JSON.stringify([s, st.deleted, st.settings, st.settingsAt]);
}

/* ---------- lectura / escritura ---------- */
function prepararHojas_() {
  const ss = SpreadsheetApp.getActive();
  [[HOJA_OBRAS, CABECERA], [HOJA_PORTADAS, ['ID', 'Imagen (no editar)']], [HOJA_BORRADAS, ['ID', 'Borrada (ms)']], [HOJA_AJUSTES, ['Clave', 'Valor']]]
    .forEach(([nombre, cab]) => {
      if (!ss.getSheetByName(nombre)) {
        const sh = ss.insertSheet(nombre);
        sh.getRange(1, 1, 1, cab.length).setValues([cab]).setFontWeight('bold').setBackground('#ffe4f1');
        sh.setFrozenRows(1);
      }
    });
  const sobra = ss.getSheetByName('Hoja 1') || ss.getSheetByName('Sheet1') || ss.getSheetByName('Hoja1');
  if (sobra && ss.getSheets().length > 4 && sobra.getLastRow() === 0) ss.deleteSheet(sobra);
}

function filas_(sh) {
  if (!sh || sh.getLastRow() < 2) return [];
  return sh.getRange(2, 1, sh.getLastRow() - 1, sh.getLastColumn()).getDisplayValues();
}

// Cada trozo lleva "~" delante para que Sheets nunca lo interprete como fórmula.
function trozos_(txt) {
  const out = [];
  for (let i = 0; i < txt.length; i += TROZO) out.push('~' + txt.slice(i, i + TROZO));
  return out.length ? out : ['~'];
}
function unir_(celdas) {
  return celdas.filter(c => c !== '').map(c => String(c).replace(/^~/, '')).join('');
}

function leerEstado_() {
  const ss = SpreadsheetApp.getActive();
  const portadas = {};
  filas_(ss.getSheetByName(HOJA_PORTADAS)).forEach(r => { if (r[0]) portadas[r[0]] = unir_(r.slice(1)); });
  const series = [];
  filas_(ss.getSheetByName(HOJA_OBRAS)).forEach(r => {
    if (!r[0]) return;
    const txt = unir_(r.slice(CABECERA.length - 1));
    if (!txt) return;
    try {
      const s = JSON.parse(txt);
      if (s.cover === '__portada__') s.cover = portadas[s.id] || '';
      series.push(s);
    } catch (e) { console.warn('Fila ilegible: ' + r[0]); }
  });
  const deleted = {};
  filas_(ss.getSheetByName(HOJA_BORRADAS)).forEach(r => { if (r[0]) deleted[r[0]] = +r[1] || 0; });
  const aj = {};
  filas_(ss.getSheetByName(HOJA_AJUSTES)).forEach(r => { if (r[0]) aj[r[0]] = r[1]; });
  let settings = {};
  try { settings = JSON.parse(aj.settings || '{}'); } catch (e) {}
  return {series: series, deleted: deleted, settings: settings, settingsAt: +aj.settingsAt || 0};
}

function rangos_(arr) {
  const out = []; let a = null, b = null;
  arr.forEach(n => {
    if (a === null) { a = b = n; } else if (n === b + 1) { b = n; } else { out.push(a === b ? a : a + '–' + b); a = b = n; }
  });
  if (a !== null) out.push(a === b ? a : a + '–' + b);
  return out.join(', ');
}
function texto_(v) { // evita que un título como "=..." se lea como fórmula
  const s = v == null ? '' : String(v);
  return /^[=+\-@]/.test(s) ? ' ' + s : s;
}

function escribirEstado_(st) {
  const ss = SpreadsheetApp.getActive();
  const tz = Session.getScriptTimeZone();
  const series = st.series.slice().sort((x, y) => String(x.title).localeCompare(String(y.title), 'es'));
  const filasO = [], filasP = [];
  series.forEach(s => {
    const c = Object.assign({}, s);
    if (String(c.cover || '').indexOf('data:') === 0) { filasP.push([s.id].concat(trozos_(c.cover))); c.cover = '__portada__'; }
    const v = Array.isArray(s.vols) ? s.vols : [];
    const T = v.length, o = v.filter(x => x > 0).length, r = v.filter(x => x === 2).length;
    const faltan = []; v.forEach((x, i) => { if (!x) faltan.push(i + 1); });
    const deseo = s.list === 'wishlist';
    filasO.push([
      s.id, texto_(s.title), TIPOS[s.type] || s.type, deseo ? 'Deseos' : 'Biblioteca', texto_(s.publisher), texto_(s.edition),
      o, T, T - o, rangos_(faltan), r, T ? Math.round(o / T * 100) + '%' : '', PUB[s.pubStatus] || '', deseo ? '' : (COL[s.colStatus] || ''),
      s.price || '', s.rating ? '★'.repeat(s.rating) : '', s.updatedAt ? Utilities.formatDate(new Date(+s.updatedAt), tz, 'yyyy-MM-dd HH:mm') : '',
    ].concat(trozos_(JSON.stringify(c))));
  });
  volcar_(ss.getSheetByName(HOJA_OBRAS), CABECERA, filasO);
  volcar_(ss.getSheetByName(HOJA_PORTADAS), ['ID', 'Imagen (no editar)'], filasP);
  volcar_(ss.getSheetByName(HOJA_BORRADAS), ['ID', 'Borrada (ms)'], Object.keys(st.deleted || {}).map(k => [k, String(st.deleted[k])]));
  volcar_(ss.getSheetByName(HOJA_AJUSTES), ['Clave', 'Valor'], [
    ['settings', JSON.stringify(st.settings || {})], ['settingsAt', String(st.settingsAt || 0)], ['ultimaSync', new Date().toISOString()]]);
}

function marcarSync_() {
  const sh = SpreadsheetApp.getActive().getSheetByName(HOJA_AJUSTES);
  const f = filas_(sh);
  const i = f.findIndex(r => r[0] === 'ultimaSync');
  if (i >= 0) sh.getRange(i + 2, 2).setValue(new Date().toISOString());
}

function volcar_(sh, cab, filas) {
  let w = cab.length;
  filas.forEach(f => { if (f.length > w) w = f.length; });
  const todo = [cab].concat(filas).map(f => {
    const r = f.map(x => (x == null ? '' : String(x)));
    while (r.length < w) r.push('');
    return r;
  });
  if (sh.getMaxRows() < todo.length) sh.insertRowsAfter(sh.getMaxRows(), todo.length - sh.getMaxRows());
  if (sh.getMaxColumns() < w) sh.insertColumnsAfter(sh.getMaxColumns(), w - sh.getMaxColumns());
  sh.clearContents();
  const rango = sh.getRange(1, 1, todo.length, w);
  rango.setNumberFormat('@');
  rango.setValues(todo);
  sh.getRange(1, 1, 1, w).setFontWeight('bold').setBackground('#ffe4f1');
  sh.setFrozenRows(1);
}

/* ---------- copias de seguridad en Drive ---------- */
function carpetaCopias_() {
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty('CARPETA');
  if (id) { try { const f = DriveApp.getFolderById(id); if (!f.isTrashed()) return f; } catch (e) {} }
  const nueva = DriveApp.createFolder(CARPETA_COPIAS);
  props.setProperty('CARPETA', nueva.getId());
  return nueva;
}

function copia_(st) {
  const carpeta = carpetaCopias_();
  const nombre = 'mangateca-' + Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd_HHmm') + '.json';
  carpeta.createFile(nombre, JSON.stringify({version: 1, series: st.series, deleted: st.deleted, settings: st.settings, settingsAt: st.settingsAt}), MimeType.PLAIN_TEXT);
  const archivos = [];
  const it = carpeta.getFiles();
  while (it.hasNext()) archivos.push(it.next());
  archivos.sort((x, y) => y.getDateCreated() - x.getDateCreated());
  archivos.slice(COPIAS_MAX).forEach(f => f.setTrashed(true));
  PropertiesService.getScriptProperties().setProperty('ULTIMA_COPIA', String(Date.now()));
}

function copiaDiaria_(st) {
  const ultima = +PropertiesService.getScriptProperties().getProperty('ULTIMA_COPIA') || 0;
  if (Date.now() - ultima < COPIA_CADA_MS || !st.series.length) return;
  try { copia_(st); } catch (e) { console.warn('No se pudo crear la copia: ' + e); }
}
