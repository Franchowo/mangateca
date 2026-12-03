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
 *
 * También hace de intermediario con Listado Manga (listadomanga.es) para traer la edición española
 * (editorial, formato, precios, fechas y tomos publicados en España). Lee solo páginas públicas
 * permitidas en su robots.txt, guarda en caché lo descargado durante 6 horas y la app enlaza
 * siempre a la ficha original.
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
function doGet(e) {
  // ?ver=<código> → página de solo lectura para compartir (ver «Compartir» más abajo).
  // Ojo: no sirve ?c=, Google reserva ese parámetro y responde con un error 400.
  if (e && e.parameter && e.parameter.ver) return compartida_(String(e.parameter.ver));
  return json_({ok: true, app: 'Mangateca', mensaje: '🌸 El servidor de Mangateca funciona. Pega esta URL en la app.'});
}

function doPost(e) {
  let lock = null;
  try {
    const req = JSON.parse(e.postData.contents);
    const clave = PropertiesService.getScriptProperties().getProperty('CLAVE');
    if (!clave) throw new Error('Falta la configuración: ejecuta la función «configurar» en Apps Script.');
    if (req.token !== clave) throw new Error('Clave incorrecta.');
    if (/^lm/.test(req.action || '')) return json_(listadoManga_(req)); // no toca la hoja: sin bloqueo
    if (req.action === 'shareGet' || req.action === 'shareSet') return json_(compartir_(req));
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

/* ---------- Listado Manga (edición española) ---------- */
const LM_WEB = 'https://www.listadomanga.es';
// Listados que se indexan para buscar: [parámetro, tipo en la app]
const LM_LISTAS = [['', 'manga'], ['?genero=9', 'manga'], ['?genero=14', 'manga'], ['?genero=2', 'manga'], ['?genero=3', 'manhwa'],
  ['?genero=4', 'manhua'], ['?genero=15', 'novela'], ['?genero=10', 'novela'], ['?genero=7', 'europeo']];
const LM_OPCIONES = {muteHttpExceptions: true, followRedirects: true, headers: {'User-Agent': 'Mangateca/1.0 (gestor personal de colecciones)'}};
const LM_CACHE_S = 6 * 3600;
const LM_TROZO_CACHE = 30000;   // cada valor de la caché admite 100 KB
const LM_MESES = {enero: 1, febrero: 2, marzo: 3, abril: 4, mayo: 5, junio: 6, julio: 7, agosto: 8, septiembre: 9, setiembre: 9, octubre: 10, noviembre: 11, diciembre: 12};
const LM_ENTIDADES = {amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ntilde: 'ñ', Ntilde: 'Ñ', aacute: 'á', eacute: 'é', iacute: 'í',
  oacute: 'ó', uacute: 'ú', Aacute: 'Á', Eacute: 'É', Iacute: 'Í', Oacute: 'Ó', Uacute: 'Ú', uuml: 'ü', Uuml: 'Ü', ordm: 'º', ordf: 'ª', iexcl: '¡',
  iquest: '¿', rsaquo: '›', lsaquo: '‹', hellip: '…', euro: '€', ccedil: 'ç', agrave: 'à', egrave: 'è', ograve: 'ò', middot: '·', laquo: '«', raquo: '»',
  rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”', ndash: '–', mdash: '—', times: '×'};

function listadoManga_(req) {
  if (req.action === 'lmBuscar') return {ok: true, results: lmBuscar_(String(req.q || ''))};
  if (req.action === 'lmFicha') return {ok: true, ficha: lmFicha_(+req.id)};
  throw new Error('Acción desconocida.');
}

function lmTexto_(html) {
  return String(html || '')
    .replace(/\r/g, '').replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '')
    .replace(/&(#\d+|#x[0-9a-f]+|[a-z]+);/gi, (m, e) => {
      if (e[0] === '#') return String.fromCodePoint(/^#x/i.test(e) ? parseInt(e.slice(2), 16) : +e.slice(1));
      return LM_ENTIDADES[e] != null ? LM_ENTIDADES[e] : m;
    })
    .replace(/[ \t ]+/g, ' ').replace(/ *\n */g, '\n').trim();
}

function lmNorm_(s) {
  return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
}

/* Índice [id, título, tipo] de todas las colecciones, guardado en la caché en trozos. */
function lmIndice_() {
  const cache = CacheService.getScriptCache();
  const n = +cache.get('lm_n') || 0;
  if (n) {
    const claves = Array.from({length: n}, (_, i) => 'lm_' + i);
    const partes = cache.getAll(claves);
    if (claves.every(k => partes[k] != null)) {
      try { return JSON.parse(claves.map(k => partes[k]).join('')); } catch (e) {}
    }
  }
  const vistos = {}, indice = [];
  const resp = UrlFetchApp.fetchAll(LM_LISTAS.map(l => Object.assign({url: LM_WEB + '/lista.php' + l[0]}, LM_OPCIONES)));
  resp.forEach((r, i) => {
    if (r.getResponseCode() !== 200) return;
    const html = r.getContentText('UTF-8'), re = /href="\/coleccion\.php\?id=(\d+)">([^<]+)<\/a>/g;
    let m;
    while ((m = re.exec(html))) {
      if (vistos[m[1]]) continue;
      vistos[m[1]] = 1;
      indice.push([+m[1], lmTexto_(m[2]), LM_LISTAS[i][1]]);
    }
  });
  if (!indice.length) throw new Error('No se pudo leer el listado de Listado Manga. Prueba más tarde.');
  const txt = JSON.stringify(indice), trozos = {};
  let k = 0;
  for (let p = 0; p < txt.length; p += LM_TROZO_CACHE) trozos['lm_' + k++] = txt.slice(p, p + LM_TROZO_CACHE);
  trozos.lm_n = String(k);
  try { cache.putAll(trozos, LM_CACHE_S); } catch (e) { console.warn('No se pudo guardar el índice en caché: ' + e); }
  return indice;
}

function lmBuscar_(q) {
  const nq = lmNorm_(q);
  if (nq.length < 2) return [];
  const palabras = nq.split(' ');
  return lmIndice_().map(([id, titulo, tipo]) => {
    const nt = lmNorm_(titulo);
    if (!palabras.every(p => nt.indexOf(p) >= 0)) return null;
    const puntos = nt === nq ? 0 : nt.indexOf(nq) === 0 ? 1 : nt.indexOf(nq) >= 0 ? 2 : 3;
    return {id: id, title: titulo, type: tipo, p: puntos, l: nt.length};
  }).filter(Boolean)
    .sort((a, b) => a.p - b.p || a.l - b.l || a.title.localeCompare(b.title, 'es'))
    .slice(0, 30).map(r => ({id: r.id, title: r.title, type: r.type}));
}

function lmFicha_(id) {
  if (!(id > 0)) throw new Error('Ficha de Listado Manga no válida.');
  const cache = CacheService.getScriptCache(), clave = 'lmf2_' + id;
  const c = cache.get(clave);
  if (c) { try { return JSON.parse(c); } catch (e) {} }
  const r = UrlFetchApp.fetch(LM_WEB + '/coleccion.php?id=' + id, LM_OPCIONES);
  if (r.getResponseCode() !== 200) throw new Error('Listado Manga no responde (' + r.getResponseCode() + '). Prueba más tarde.');
  const ficha = lmAnalizar_(r.getContentText('UTF-8'), id);
  try { cache.put(clave, JSON.stringify(ficha), LM_CACHE_S); } catch (e) {}
  return ficha;
}

/* Convierte la página de una colección en datos (función pura: se puede probar aparte). */
function lmAnalizar_(html, id) {
  const h1 = html.match(/<h1>([\s\S]*?)<\/h1>/);
  if (!h1) throw new Error('Esa colección no existe en Listado Manga.');
  const ini = html.indexOf(h1[0]) + h1[0].length;
  const campos = {};
  lmTexto_(html.slice(ini, html.indexOf('</td>', ini))).split('\n').forEach(l => {
    const m = l.match(/^([^:]{2,40}):\s*(.*)$/);
    if (!m) return;
    const k = m[1].trim().toLowerCase();
    campos[k] = (campos[k] ? campos[k] + ', ' : '') + m[2].trim();
  });
  const numeros = v => {
    const m = String(v || '').match(/(\d+)\s*(?:\(([^)]*)\))?/);
    return m ? {n: +m[1], estado: (m[2] || '').trim()} : {n: 0, estado: ''};
  };
  const autores = [];
  Object.keys(campos).forEach(k => {
    if (/guion|dibujo|autor|historia|ilustraci|original de/.test(k)) {
      campos[k].split(/\s*,\s*/).forEach(a => { if (a && autores.indexOf(a) < 0) autores.push(a); });
    }
  });
  const secciones = html.split('<h2>').slice(1).map(s => ({t: lmTexto_(s.slice(0, s.indexOf('</h2>'))), h: s}));
  const sec = f => secciones.find(s => f(s.t));
  const tomos = s => (s ? s.h.split('<td class="cen">').slice(1).map(lmTomo_).filter(Boolean) : []);
  const sinopsis = sec(t => /^Sinopsis/.test(t));
  let txtSinopsis = '';
  if (sinopsis) {
    const cuerpo = sinopsis.h.slice(sinopsis.h.indexOf('</h2>') + 5);
    txtSinopsis = lmTexto_(cuerpo.slice(0, cuerpo.indexOf('</td>')));
    if (txtSinopsis.length > 1500) txtSinopsis = txtSinopsis.slice(0, 1500) + '…';
  }
  return {
    id: id,
    url: LM_WEB + '/coleccion.php?id=' + id,
    titulo: lmTexto_(h1[1]),
    tituloOriginal: campos['título original'] || '',
    autores: autores.join(', '),
    editorial: campos['editorial española'] || '',
    editorialJp: campos['editorial japonesa'] || '',
    coleccion: campos['colección'] || '',
    formato: campos['formato'] || '',
    sentido: campos['sentido de lectura'] || '',
    numerosJp: numeros(campos['números en japonés']),
    numerosEs: numeros(campos['números en castellano']),
    tomos: tomos(sec(t => t === 'Números editados')),
    especiales: tomos(sec(t => /^Números editados \(/.test(t))),
    // anunciados por la editorial, a menudo ya con fecha de salida
    enPreparacion: tomos(sec(t => t === 'Números en preparación')),
    noEditados: tomos(sec(t => t === 'Números no editados')),
    sinopsis: txtSinopsis,
  };
}

function lmTomo_(celda) {
  const img = celda.match(/<img[^>]*src="([^"]+)"/);
  const lineas = lmTexto_(celda.slice(0, celda.indexOf('</td>'))).split('\n').map(x => x.trim()).filter(Boolean);
  if (!lineas.length) return null;
  const busca = re => { for (const l of lineas) { const m = l.match(re); if (m) return m; } return null; };
  // el título puede ocupar varias líneas («El verano en que / Hikaru murió nº10»): llega hasta la línea con el «nº»
  const iN = lineas.slice(0, 4).findIndex(l => /nº\s*\d+\s*$/.test(l));
  const n = iN >= 0 ? lineas[iN].match(/nº\s*(\d+)\s*$/) : null;
  const titulo = iN > 0 ? lineas.slice(0, iN + 1).join(' ') : lineas[0];
  const resto = lineas.slice(iN > 0 ? iN + 1 : 1);
  const precio = busca(/^(\d{1,3}(?:\.\d{3})*,\d{2}|\d+)\s*€$/);
  const fecha = busca(/^(?:(\d{1,2})\s+)?([A-Za-zÁÉÍÓÚáéíóú]+)\s+(\d{4})$/);
  const mes = fecha ? LM_MESES[fecha[2].toLowerCase()] : 0;
  const paginas = busca(/^(\d+)\s+páginas/);
  const dos = x => ('0' + x).slice(-2);
  return {
    titulo: titulo,
    n: n ? +n[1] : null,
    precio: precio ? +precio[1].replace(/\./g, '').replace(',', '.') : 0,
    fecha: mes ? fecha[3] + '-' + dos(mes) + (fecha[1] ? '-' + dos(fecha[1]) : '') : '',
    paginas: paginas ? +paginas[1] : 0,
    portada: img && /^https?:\/\//.test(img[1]) ? img[1] : '',
    extra: resto.filter(l => !/páginas|€$/.test(l) && !(fecha && l === fecha[0])).join(' · '),
  };
}

/* ---------- Compartir: página de solo lectura ---------- */
// El enlace lleva un código propio, distinto de la CLAVE: quien lo tiene solo puede ver, nunca cambiar.
// Modos: 'off' (desactivado), 'wish' (lista de deseos y tomos que faltan), 'all' (además, la colección).
function compartir_(req) {
  const props = PropertiesService.getScriptProperties();
  if (req.action === 'shareSet') {
    const mode = ['off', 'wish', 'all'].indexOf(req.mode) >= 0 ? req.mode : 'wish';
    if (mode !== 'off' && (req.rotate || !props.getProperty('SHARE_TOKEN'))) {
      props.setProperty('SHARE_TOKEN', Utilities.getUuid().replace(/-/g, '').slice(0, 20));
    }
    props.setProperty('SHARE_MODE', mode);
  }
  const mode = props.getProperty('SHARE_MODE') || 'off';
  return {ok: true, mode: mode, token: mode === 'off' ? '' : (props.getProperty('SHARE_TOKEN') || '')};
}

function esc_(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
}

function compartida_(codigo) {
  const props = PropertiesService.getScriptProperties();
  const mode = props.getProperty('SHARE_MODE') || 'off', token = props.getProperty('SHARE_TOKEN') || '';
  const salida = html => HtmlService.createHtmlOutput(html).setTitle('Mangateca · colección compartida')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
  if (mode === 'off' || !token || codigo !== token) {
    return salida('<p style="font-family:sans-serif;padding:24px">Este enlace no existe o ya no está activo.</p>');
  }
  const st = leerEstado_();
  const ajustes = st.settings || {};
  const nombre = ajustes.name ? esc_(ajustes.name) : '';
  const portada = s => /^https?:\/\//.test(s.cover || '')
    ? '<img src="' + esc_(s.cover) + '" alt="" loading="lazy">'
    : '<span class="ph">' + esc_(String(s.title || '?').slice(0, 2).toUpperCase()) + '</span>';
  const vols = s => (Array.isArray(s.vols) ? s.vols : []);
  const tengo = s => vols(s).filter(v => v > 0).length;
  const faltan = s => { const out = []; vols(s).forEach((v, i) => { if (!v) out.push(i + 1); }); return rangos_(out); };
  const porTitulo = (a, b) => String(a.title).localeCompare(String(b.title), 'es');
  const deseos = st.series.filter(s => s.list === 'wishlist').sort((a, b) => (b.priority || 0) - (a.priority || 0) || porTitulo(a, b));
  const biblio = st.series.filter(s => s.list !== 'wishlist').sort(porTitulo);
  const huecos = biblio.filter(s => s.colStatus !== 'dropped' && tengo(s) < vols(s).length);
  const fila = (s, sub) => '<li>' + portada(s) + '<div><b>' + esc_(s.title) + '</b><small>' + sub + '</small></div></li>';
  let cuerpo = '';
  if (huecos.length) cuerpo += '<h2>Tomos que me faltan</h2><ul>' + huecos.map(s => fila(s, 'Faltan: ' + esc_(faltan(s)) + (s.publisher ? ' · ' + esc_(s.publisher) : ''))).join('') + '</ul>';
  if (deseos.length) cuerpo += '<h2>Obras que quiero empezar</h2><ul>' + deseos.map(s => fila(s, '♥'.repeat(s.priority || 1) + (vols(s).length ? ' · ' + vols(s).length + ' tomos' : '') + (s.publisher ? ' · ' + esc_(s.publisher) : ''))).join('') + '</ul>';
  if (mode === 'all' && biblio.length) cuerpo += '<h2>Mi colección (' + biblio.length + ' obras)</h2><ul class="grid">' + biblio.map(s => '<li>' + portada(s) + '<b>' + esc_(s.title) + '</b><small>' + tengo(s) + '/' + vols(s).length + ' tomos</small></li>').join('') + '</ul>';
  if (!cuerpo) cuerpo = '<p>Todavía no hay nada que enseñar.</p>';
  return salida('<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><style>' +
    'body{margin:0;font-family:system-ui,sans-serif;background:#fff4fa;color:#3a2a4d}main{max-width:820px;margin:0 auto;padding:20px 16px 40px}' +
    'h1{font-size:22px;margin:0 0 4px}p.sub{margin:0 0 18px;color:#6f5c84}h2{font-size:18px;margin:26px 0 10px}' +
    'ul{list-style:none;padding:0;margin:0;display:flex;flex-direction:column;gap:8px}li{display:flex;gap:12px;align-items:center;background:#fff;border:2px solid #f3d9ea;border-radius:14px;padding:8px}' +
    'li img,li .ph{width:44px;aspect-ratio:2/3;object-fit:cover;border-radius:8px;flex:none;background:#ffe4f1;display:grid;place-items:center;font-weight:800;color:#6f5c84}' +
    'li b{display:block}li small{color:#6f5c84;font-weight:600}' +
    'ul.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(110px,1fr))}ul.grid li{flex-direction:column;align-items:stretch;text-align:left}ul.grid li img,ul.grid li .ph{width:100%}' +
    'footer{margin-top:30px;font-size:13px;color:#6f5c84}</style></head><body><main>' +
    '<h1>🌸 ' + (nombre ? 'La colección de ' + nombre : 'Colección de manga') + '</h1><p class="sub">Solo lectura · se actualiza sola</p>' +
    cuerpo + '<footer>Hecho con Mangateca ♡</footer></main></body></html>');
}
