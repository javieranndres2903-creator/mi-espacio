import { supabaseUrl, supabaseKey, ownerEmail } from './supabase-config.js';

const WHATSAPP = '584124175346';
// Turnos por especialista (9:00 a. m. a 6:00 p. m.; cierre a las 7:00 p. m.)
const HORARIOS = {
  'Especialista 1': [9, 10, 11, 12, 13, 14, 15, 16, 17, 18],
  'Especialista 2': [9, 10, 11, 12, 13, 14, 15, 16, 17, 18],
  'Especialista 3': [9, 10, 11, 12, 13, 14, 15, 16, 17, 18]
};
// La disponibilidad se sincroniza desde Supabase cuando hay configuración.
let OCUPADAS = {};
const supabaseReady = supabaseUrl.startsWith('https://') && supabaseKey && !supabaseKey.startsWith('REEMPLAZAR') && ownerEmail.includes('@');
let supabase = null;
let bloqueos = new Map();
let mesAgendaPublica = '';
let fechaAgendaPublica = '';
const SERVICIOS = ['Tratamiento facial', 'Extensiones de pestañas', 'Micropigmentación', 'Masajes', 'Manicura'];
const $ = id => document.getElementById(id);
const zona = 'America/Caracas';
const hoy = () => new Intl.DateTimeFormat('en-CA', {timeZone: zona, year:'numeric', month:'2-digit', day:'2-digit'}).format(new Date());
const horaAhora = () => Number(new Intl.DateTimeFormat('en-GB', {timeZone: zona, hour:'2-digit', hourCycle:'h23'}).format(new Date()));
mesAgendaPublica = hoy().slice(0, 7);
const texto12 = h => `${h % 12 || 12}:00 ${h < 12 ? 'am' : 'pm'}`;
const opcion = (nombre, valor, texto, extra = '') => `<label class="op"><input type="radio" name="${nombre}" value="${valor}" ${extra}><span>${texto}</span></label>`;
const elegido = nombre => document.querySelector(`[name="${nombre}"]:checked`)?.value;
const marcado = {};
let fechaManual = false, clave = '';

// Precios de ejemplo en dólares: [emoji, precio, color 1, color 2]
const INFO = {
  'Tratamiento facial': ['🌿', 20, '#0f766e', '#0e7fa8'],
  'Extensiones de pestañas': ['👁️', 25, '#6d28d9', '#9333ea'],
  'Micropigmentación': ['✒️', 80, '#be185d', '#e11d48'],
  'Masajes': ['💆‍♀️', 25, '#1d4ed8', '#4f46e5'],
  'Manicura': ['💅', 10, '#c2410c', '#db2777']
};
const DESC = {
  'Tratamiento facial': 'Limpieza e hidratación para una piel fresca y luminosa.',
  'Extensiones de pestañas': 'Pestañas más largas y abundantes, sin rímel.',
  'Micropigmentación': 'Color duradero para definir cejas o labios.',
  'Masajes': 'Relaja los músculos y libera el estrés.',
  'Manicura': 'Limado, cutículas y esmaltado.'
};
const GUIA_SERVICIO = {
  'Tratamiento facial': 'Ven con el rostro limpio y sin maquillaje.',
  'Extensiones de pesta\u00f1as': 'Evita r\u00edmel y aceites en las pesta\u00f1as.',
  'Micropigmentaci\u00f3n': 'Trae una referencia del dise\u00f1o que deseas.',
  'Masajes': 'Indica si tienes alguna molestia o zona sensible.',
  'Manicura': 'Elige tu color o trae una referencia de dise\u00f1o.'
};
const opcionServicio = s => `<label class="op op-servicio"><input type="radio" name="servicio" value="${s}"><span><b class="servicio-titulo"><i aria-hidden="true">${INFO[s][0]}</i>${s}<em>$${INFO[s][1]}</em></b><small>${DESC[s]}</small><small class="servicio-guia">${GUIA_SERVICIO[s]}</small><strong class="servicio-accion">Elegir servicio <b aria-hidden="true">›</b></strong></span></label>`;
$('servicios').innerHTML = SERVICIOS.map(opcionServicio).join('');

function pintarDias(fechaId = 'fecha', diasId = 'dias', abrirId = 'abrir', calId = 'cal', mesesId = 'meses', textoAbrir = 'Ver más fechas') {
  const fecha = $(fechaId), dias = $(diasId), abrir = $(abrirId);
  const marca = hoy() + fecha.value;
  if (dias.dataset.marca === marca) return;
  dias.dataset.marca = marca;
  const x = dias.scrollLeft;
  let html = '';
  for (let i = 0; i < 14; i++) {
    const d = new Date(hoy() + 'T12:00:00Z');
    d.setUTCDate(d.getUTCDate() + i);
    const iso = d.toISOString().slice(0, 10);
    const sem = i === 0 ? 'Hoy' : new Intl.DateTimeFormat('es-VE', {timeZone:'UTC', weekday:'short'}).format(d);
    html += `<button type="button" data-f="${iso}" aria-pressed="${iso === fecha.value}" ${d.getUTCDay() === 1 || (i === 0 && horaAhora() >= 18) ? 'disabled' : ''}>${sem}<b>${d.getUTCDate()}</b></button>`;
  }
  dias.innerHTML = html;
  dias.scrollLeft = x;
  abrir.innerHTML = '<i aria-hidden="true">📅</i><span>' + textoAbrir + '<small>Elegido: ' + fmt(new Date(fecha.value + 'T12:00:00Z'), {day:'numeric', month:'long', year:'numeric'}) + '</small></span><b aria-hidden="true">›</b>';
  if ($(calId).open) pintarCalendario(fechaId, mesesId);
}

const fmt = (d, o) => new Intl.DateTimeFormat('es-VE', {timeZone:'UTC', ...o}).format(d);

// 12 meses a partir del mes actual en Venezuela
function pintarCalendario(fechaId = 'fecha', mesesId = 'meses') {
  const [anio, mes] = hoy().split('-').map(Number);
  let html = '';
  for (let m = 0; m < 12; m++) {
    const primero = new Date(Date.UTC(anio, mes - 1 + m, 1, 12));
    const y = primero.getUTCFullYear(), n = primero.getUTCMonth();
    const total = new Date(Date.UTC(y, n + 1, 0)).getUTCDate();
    let celdas = ['L','M','M','J','V','S','D'].map(d => `<span>${d}</span>`).join('');
    celdas += '<i></i>'.repeat((primero.getUTCDay() + 6) % 7);
    for (let d = 1; d <= total; d++) {
      const iso = `${y}-${String(n + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      celdas += `<button type="button" data-f="${iso}" aria-pressed="${iso === $(fechaId).value}" ${iso < hoy() || (iso === hoy() && horaAhora() >= 18) || new Date(iso + 'T12:00:00Z').getUTCDay() === 1 ? 'disabled' : ''}>${d}</button>`;
    }
    html += `<div class="mes"><h3>${fmt(primero, {month:'long', year:'numeric'})}</h3><div class="rejilla">${celdas}</div></div>`;
  }
  $(mesesId).innerHTML = html;
}

// Horario: martes a domingo, 9 a. m. a 7 p. m. (lunes cerrado)
function estadoNegocio() {
  const dia = new Date(hoy() + 'T12:00:00Z').getUTCDay(), h = horaAhora();
  const abierto = dia !== 1 && h >= 9 && h < 19;
  const proximo = dia !== 1 && h < 9 ? 'hoy' : dia === 0 ? 'el martes' : 'mañana';
  const texto = abierto ? 'Abierto ahora · Cerramos a las 7:00 p. m.' : `Cerrado · Abrimos ${proximo} a las 9:00 a. m.`;
  if ($('estado').textContent !== texto) $('estado').textContent = texto;
  $('estado').classList.toggle('abierto', abierto);
}

function actualizar() {
  estadoNegocio();
  const base = new Date(hoy() + 'T12:00:00Z');
  if (horaAhora() >= 18) base.setUTCDate(base.getUTCDate() + 1);
  if (base.getUTCDay() === 1) base.setUTCDate(base.getUTCDate() + 1); // lunes cerrado
  $('fecha').min = hoy();
  if (!fechaManual || !$('fecha').value || $('fecha').value < hoy()) {
    fechaManual = false;
    $('fecha').value = base.toISOString().slice(0, 10);
  }
  pintarDias();
  const desde = $('fecha').value === hoy() ? horaAhora() : 0;
  const chica = elegido('chica');
  const nueva = `${chica}|${$('fecha').value}|${Math.max(desde, 7)}`;
  if (clave === nueva) return;
  clave = nueva;
  const ocupadas = OCUPADAS[chica]?.[$('fecha').value] || [];
  const antes = elegido('hora');
  let html = '';
  for (const h of HORARIOS[chica] || []) {
    const ocupada = ocupadas.includes(h);
    const boton = opcion('hora', h, texto12(h), ocupada || h <= desde ? 'disabled' : String(h) === antes ? 'checked' : '');
    html += ocupada ? boton.replace('class="op"', 'class="op ocupada"') : boton;
  }
  $('horas').innerHTML = html || '<p class="nota" style="grid-column:1/-1">Elige primero una especialista para ver sus horas.</p>';
  if (!elegido('hora')) delete marcado.hora;
}

function idBloqueo(especialista, fecha, hora) {
  return `${encodeURIComponent(especialista)}_${fecha}_${String(hora).padStart(2, '0')}`;
}

function guardarBloqueos(filas) {
  bloqueos = new Map(filas.map(item => [idBloqueo(item.especialista, item.fecha, item.hora), item]));
  const ocupadas = {};
  for (const item of bloqueos.values()) {
    ocupadas[item.especialista] ??= {};
    ocupadas[item.especialista][item.fecha] ??= [];
    ocupadas[item.especialista][item.fecha].push(Number(item.hora));
  }
  OCUPADAS = ocupadas;
  clave = '';
  actualizar();
  pintarHorasDuena();
  pintarListaBloqueos();
  pintarAgendaCompleta();
  pintarHorarioPublico();
  mostrarPasos();
  avisarAnticipo();
}

async function cargarBloqueos() {
  if (!supabase) {
    if ($('agenda-publica').open) $('agenda-publica-estado').textContent = 'La agenda todavía se está conectando. Intenta actualizar en unos segundos.';
    return;
  }
  $('agenda-publica-estado').textContent = 'Actualizando disponibilidad…';
  const { data, error } = await supabase.from('blocked_slots').select('especialista, fecha, hora, created_at');
  if (error) {
    $('login-mensaje').textContent = 'No se pudo sincronizar la agenda. Revisa la tabla y las políticas de Supabase.';
    $('agenda-publica-estado').textContent = 'No se pudo actualizar la disponibilidad. Inténtalo de nuevo más tarde.';
    return;
  }
  guardarBloqueos(data || []);
  const actualizacion = new Intl.DateTimeFormat('es-VE', {timeZone: zona, hour:'2-digit', minute:'2-digit'}).format(new Date());
  $('agenda-publica-estado').textContent = `Disponibilidad actualizada a las ${actualizacion}.`;
}

function pintarOpcionesDuena() {
  const select = $('bloqueo-especialista');
  const antes = select.value;
  select.innerHTML = '<option value="" selected disabled>Selecciona una especialista</option>' +
    Object.keys(HORARIOS).map(nombre => `<option value="${nombre}">${nombre}</option>`).join('');
  select.value = antes;
  pintarHorasDuena();
}

function pintarHorasDuena() {
  const especialista = $('bloqueo-especialista').value;
  const bloqueHoras = $('bloqueo-horas').closest('fieldset');
  bloqueHoras.hidden = !especialista;
  if (!especialista) {
    $('bloqueo-horas').innerHTML = '';
    return;
  }
  const fecha = $('bloqueo-fecha').value;
  const ocupadas = OCUPADAS[especialista]?.[fecha] || [];
  const desde = fecha === hoy() ? horaAhora() : 0;
  let html = '';
  for (const hora of HORARIOS[especialista] || []) {
    const ocupada = ocupadas.includes(hora);
    const extra = ocupada || hora <= desde ? 'disabled' : '';
    const item = opcion('bloqueo-hora', hora, texto12(hora), extra);
    html += ocupada ? item.replace('class="op"', 'class="op ocupada"') : item;
  }
  $('bloqueo-horas').innerHTML = html || '<p class="nota">No hay horas para esta especialista.</p>';
}

function pintarListaBloqueos() {
  if (!$('lista-bloqueos')) return;
  const fecha = $('bloqueo-fecha').value;
  const especialista = $('bloqueo-especialista').value;
  const lista = [...bloqueos.values()]
    .filter(item => item.fecha === fecha && item.especialista === especialista)
    .sort((a, b) => Number(a.hora) - Number(b.hora));
  const contenedor = $('lista-bloqueos');
  contenedor.replaceChildren();
  if (!lista.length) {
    contenedor.textContent = 'No hay horas bloqueadas para esta especialista y fecha.';
    return;
  }
  for (const item of lista) {
    const fila = document.createElement('div');
    fila.className = 'bloqueo-item';
    const texto = document.createElement('span');
    texto.textContent = `${item.especialista} · ${texto12(Number(item.hora))}`;
    const liberar = document.createElement('button');
    liberar.type = 'button';
    liberar.textContent = 'Liberar';
    liberar.onclick = async () => {
      $('bloqueo-mensaje').textContent = 'Liberando hora…';
      try {
        const { error } = await supabase.from('blocked_slots')
          .delete()
          .eq('especialista', item.especialista)
          .eq('fecha', item.fecha)
          .eq('hora', item.hora);
        if (error) throw error;
        await cargarBloqueos();
        $('bloqueo-mensaje').textContent = 'Hora liberada; la agenda se actualizará en todos los dispositivos.';
      } catch (error) {
        $('bloqueo-mensaje').textContent = 'No se pudo liberar la hora. Revisa la conexión y las políticas de Supabase.';
      }
    };
    fila.append(texto, liberar);
    contenedor.append(fila);
  }
}

function pintarAgendaCompleta() {
  if (!$('agenda-completa')) return;
  const fecha = $('bloqueo-fecha').value;
  const fechaTexto = fecha
    ? fmt(new Date(fecha + 'T12:00:00Z'), {weekday:'long', day:'numeric', month:'long', year:'numeric'})
    : 'Selecciona una fecha';
  $('agenda-completa-fecha').textContent = fechaTexto;
  const desde = fecha === hoy() ? horaAhora() : 0;
  let html = '';

  for (const especialista of Object.keys(HORARIOS)) {
    let horas = '';
    for (const hora of HORARIOS[especialista]) {
      const reservada = (OCUPADAS[especialista]?.[fecha] || []).includes(hora);
      const pasada = hora <= desde;
      const estado = reservada ? 'Cita reservada' : pasada ? 'Hora pasada' : 'Disponible';
      const clase = reservada ? 'reservada' : pasada ? 'pasada' : 'disponible';
      horas += `<div class="agenda-hora ${clase}"><strong>${texto12(hora)}</strong><span>${estado}</span></div>`;
    }
    html += `<article class="agenda-especialista"><h4>${especialista}</h4>${horas}</article>`;
  }

  $('agenda-completa').innerHTML = html;
}

function pintarCalendarioPublico() {
  const [anio, mes] = mesAgendaPublica.split('-').map(Number);
  const primero = new Date(Date.UTC(anio, mes - 1, 1, 12));
  const total = new Date(Date.UTC(anio, mes, 0)).getUTCDate();
  const nombres = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
  let html = nombres.map(nombre => `<span class="agenda-dia-semana">${nombre}</span>`).join('');
  html += '<span aria-hidden="true"></span>'.repeat((primero.getUTCDay() + 6) % 7);

  for (let dia = 1; dia <= total; dia++) {
    const iso = `${anio}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;
    const lunes = new Date(iso + 'T12:00:00Z').getUTCDay() === 1;
    const pasado = iso < hoy() || (iso === hoy() && horaAhora() >= 18);
    const seleccionado = iso === fechaAgendaPublica;
    html += `<button type="button" data-fecha-agenda="${iso}" aria-pressed="${seleccionado}" ${lunes || pasado ? 'disabled' : ''}>${dia}</button>`;
  }

  $('agenda-mes-titulo').textContent = fmt(primero, {month:'long', year:'numeric'});
  $('agenda-calendario').innerHTML = html;
  $('agenda-mes-anterior').disabled = mesAgendaPublica <= hoy().slice(0, 7);
}

function pintarHorarioPublico() {
  const contenedor = $('agenda-horario-publico');
  if (!contenedor) return;
  contenedor.replaceChildren();

  if (!fechaAgendaPublica) {
    $('agenda-dia-titulo').textContent = 'Selecciona un día';
    contenedor.innerHTML = '<p class="agenda-sin-fecha">Elige una fecha en el calendario para ver los horarios.</p>';
    return;
  }

  $('agenda-dia-titulo').textContent = fmt(new Date(fechaAgendaPublica + 'T12:00:00Z'), {
    weekday:'long', day:'numeric', month:'long', year:'numeric'
  });
  const desde = fechaAgendaPublica === hoy() ? horaAhora() : 0;
  let html = '';

  for (const especialista of Object.keys(HORARIOS)) {
    let horas = '';
    for (const hora of HORARIOS[especialista]) {
      const reservada = (OCUPADAS[especialista]?.[fechaAgendaPublica] || []).includes(hora);
      const pasada = hora <= desde;
      const estado = reservada ? 'Cita reservada' : pasada ? 'Hora pasada' : 'Disponible';
      const clase = reservada ? 'reservada' : pasada ? 'pasada' : 'disponible';
      horas += `<div class="agenda-hora ${clase}"><strong>${texto12(hora)}</strong><span>${estado}</span></div>`;
    }
    html += `<article class="agenda-especialista"><h4>${especialista}</h4>${horas}</article>`;
  }
  contenedor.innerHTML = html;
}

function mostrarSesion(user) {
  const esDuena = user?.email?.toLowerCase() === ownerEmail.toLowerCase();
  $('login-duena').hidden = Boolean(esDuena);
  $('agenda-duena').hidden = !esDuena;
  if (!esDuena) return;
  $('sesion-duena').textContent = `Sesión iniciada como ${user.email}. Los bloqueos se comparten en tiempo real.`;
  $('bloqueo-fecha').min = hoy();
  $('bloqueo-fecha').value ||= hoy();
  pintarDias('bloqueo-fecha', 'bloqueo-dias', 'bloqueo-abrir', 'bloqueo-cal', 'bloqueo-meses', 'Toca aquí para bloquear hora de cualquier día y mes');
  pintarOpcionesDuena();
  pintarListaBloqueos();
  pintarAgendaCompleta();
}

async function conectar() {
  if (!supabaseReady) return;
  try {
    const { createClient } = await import('https://esm.sh/@supabase/supabase-js@2');
    supabase = createClient(supabaseUrl, supabaseKey);
  } catch {
    $('agenda-publica-estado').textContent = 'No se pudo conectar con la agenda. Revisa tu conexión a internet e inténtalo de nuevo.';
    return;
  }
  supabase.auth.onAuthStateChange((_event, session) => {
    const user = session?.user || null;
    if (user && user.email?.toLowerCase() !== ownerEmail.toLowerCase()) {
      setTimeout(() => supabase.auth.signOut(), 0);
      $('login-mensaje').textContent = 'Esta cuenta no tiene acceso al panel de la dueña.';
      return;
    }
    mostrarSesion(user);
  });
  void cargarBloqueos();
  supabase.channel('bloqueos-en-vivo')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'blocked_slots' }, () => void cargarBloqueos())
    .subscribe();
}

$('abrir-duena').onclick = () => {
  $('login-mensaje').textContent = supabaseReady ? '' : 'Falta completar supabase-config.js.';
  $('duena').showModal();
};
$('abrir-agenda-completa').onclick = () => {
  fechaAgendaPublica = '';
  mesAgendaPublica = hoy().slice(0, 7);
  pintarCalendarioPublico();
  pintarHorarioPublico();
  $('agenda-publica-estado').textContent = supabase ? 'Actualizando disponibilidad…'
    : supabaseReady ? 'Conectando con la agenda…'
    : 'La agenda no está configurada. Contacta al negocio para consultar los horarios.';
  $('agenda-publica').showModal();
  if (supabase) void cargarBloqueos();
};
$('cerrar-agenda-publica').onclick = () => $('agenda-publica').close();
$('agenda-mes-anterior').onclick = () => {
  const [anio, mes] = mesAgendaPublica.split('-').map(Number);
  mesAgendaPublica = new Date(Date.UTC(anio, mes - 2, 1, 12)).toISOString().slice(0, 7);
  pintarCalendarioPublico();
};
$('agenda-mes-siguiente').onclick = () => {
  const [anio, mes] = mesAgendaPublica.split('-').map(Number);
  mesAgendaPublica = new Date(Date.UTC(anio, mes, 1, 12)).toISOString().slice(0, 7);
  pintarCalendarioPublico();
};
$('agenda-calendario').onclick = event => {
  const boton = event.target.closest('[data-fecha-agenda]');
  if (!boton || boton.disabled) return;
  fechaAgendaPublica = boton.dataset.fechaAgenda;
  pintarCalendarioPublico();
  pintarHorarioPublico();
};
$('actualizar-agenda-publica').onclick = () => {
  if (supabase) void cargarBloqueos();
  else if (supabaseReady) void conectar();
  else $('agenda-publica-estado').textContent = 'La agenda no está configurada. Contacta al negocio para consultar los horarios.';
};
$('cerrar-duena').onclick = () => $('duena').close();
$('login-duena').onsubmit = async event => {
  event.preventDefault();
  if (!supabase) return;
  $('login-mensaje').textContent = 'Iniciando sesión…';
  try {
    const { error } = await supabase.auth.signInWithPassword({
      email: $('duena-email').value.trim(),
      password: $('duena-password').value
    });
    if (error) throw error;
    $('duena-password').value = '';
    $('login-mensaje').textContent = '';
  } catch (error) {
    $('login-mensaje').textContent = 'No se pudo iniciar sesión. Verifica el correo, la contraseña y el usuario en Supabase Auth.';
  }
};
$('salir-duena').onclick = () => supabase?.auth.signOut();
$('bloqueo-especialista').onchange = () => { pintarHorasDuena(); pintarListaBloqueos(); };
$('bloqueo-dias').onclick = event => {
  const boton = event.target.closest('button');
  if (!boton || boton.disabled) return;
  $('bloqueo-fecha').value = boton.dataset.f;
  $('bloqueo-dias').dataset.marca = '';
  pintarDias('bloqueo-fecha', 'bloqueo-dias', 'bloqueo-abrir', 'bloqueo-cal', 'bloqueo-meses', 'Toca aquí para bloquear hora de cualquier día y mes');
  pintarHorasDuena();
  pintarListaBloqueos();
  pintarAgendaCompleta();
};
$('bloqueo-abrir').onclick = () => {
  pintarCalendario('bloqueo-fecha', 'bloqueo-meses');
  $('bloqueo-cal').showModal();
  $('bloqueo-cal').scrollTop = 0;
};
$('bloqueo-cerrar-cal').onclick = () => $('bloqueo-cal').close();
$('bloqueo-meses').onclick = event => {
  const boton = event.target.closest('button');
  if (!boton || boton.disabled) return;
  $('bloqueo-fecha').value = boton.dataset.f;
  $('bloqueo-cal').close();
  $('bloqueo-dias').dataset.marca = '';
  pintarDias('bloqueo-fecha', 'bloqueo-dias', 'bloqueo-abrir', 'bloqueo-cal', 'bloqueo-meses', 'Toca aquí para bloquear hora de cualquier día y mes');
  pintarHorasDuena();
  pintarListaBloqueos();
  pintarAgendaCompleta();
};
$('bloquear-hora').onclick = async () => {
  const especialista = $('bloqueo-especialista').value;
  const fecha = $('bloqueo-fecha').value;
  const hora = Number(elegido('bloqueo-hora'));
  if (!supabase || !fecha || !especialista || !Number.isInteger(hora)) {
    $('bloqueo-mensaje').textContent = 'Elige especialista, día y hora.';
    return;
  }
  $('bloqueo-mensaje').textContent = 'Guardando bloqueo…';
  try {
    const { error } = await supabase.from('blocked_slots').insert({ especialista, fecha, hora });
    if (error) throw error;
    guardarBloqueos([...bloqueos.values(), { especialista, fecha, hora }]);
    $('bloqueo-mensaje').textContent = 'Hora bloqueada. Se actualizará en todos los dispositivos.';
  } catch (error) {
    $('bloqueo-mensaje').textContent = error.code === '23505'
      ? 'Esa hora ya está bloqueada; la agenda se sincronizó.'
      : 'No se pudo bloquear. Revisa la conexión y las políticas de Supabase.';
  }
};

actualizar();
// El estado solo cambia por minuto; recalcular la agenda cada segundo provocaba
// trabajo y reconstrucciones innecesarias, especialmente en teléfonos.
let temporizadorAgenda;
function programarActualizacion() {
  clearTimeout(temporizadorAgenda);
  temporizadorAgenda = setTimeout(() => {
    actualizar();
    pintarHorarioPublico();
    programarActualizacion();
  }, 60000);
}
programarActualizacion();
document.addEventListener('visibilitychange', () => {
  actualizar();
  pintarHorarioPublico();
});

// Evita que un enlace de la barra inferior conserve el estado de toque/foco
// cuando el usuario vuelve desde WhatsApp, Maps o Instagram.
document.querySelectorAll('.barra a').forEach(enlace => {
  enlace.addEventListener('click', () => {
    setTimeout(() => enlace.blur(), 120);
  });
});
$('abrir').onclick = () => { actualizar(); pintarCalendario(); $('cal').showModal(); $('cal').scrollTop = 0; };
$('cerrar').onclick = () => $('cal').close();
$('meses').onclick = e => {
  const b = e.target.closest('button');
  if (!b || b.disabled) return;
  $('fecha').value = b.dataset.f;
  fechaManual = true;
  $('cal').close();
  $('aviso').textContent = '';
  actualizar();
  mostrarPasos();
};

$('f').addEventListener('click', e => {
  const r = e.target;
  if (r.type !== 'radio') return;
  if (marcado[r.name] === r.value) { r.checked = false; delete marcado[r.name]; }
  else marcado[r.name] = r.value;
});

// Mostrar el formulario de forma progresiva para que la reserva sea sencilla.
function mostrarPasos() {
  const s = Boolean(elegido('servicio')), c = s && Boolean(elegido('chica'));
  const h = c && Boolean(elegido('hora'));
  const pasos = { chica: s, dia: c, hora: c, nombre: h, pago: h && Boolean($('nombre').value.trim()) };
  document.querySelectorAll('.paso[data-paso]').forEach(el => {
    if (el.dataset.paso === 'servicio') return;
    const visible = pasos[el.dataset.paso] || false;
    el.classList.toggle('paso--visible', visible);
  });

  const nombre = Boolean($('nombre').value.trim()), pago = Boolean(elegido('pago'));
  const estado = [s, c, c && (fechaManual || h), h, h && nombre, h && nombre && pago, false];
  const actual = !s ? 1
    : !c ? 2
    : !fechaManual && !h ? 3
    : !h ? 4
    : !nombre ? 5
    : !pago ? 6
    : 7;
  document.querySelectorAll('[data-guia-paso]').forEach(el => {
    const numero = Number(el.dataset.guiaPaso);
    el.classList.toggle('completado', estado[numero - 1]);
    el.classList.toggle('actual', numero === actual);
    if (numero === actual) el.setAttribute('aria-current', 'step');
    else el.removeAttribute('aria-current');
  });
  const instrucciones = [
    'Toca el servicio que deseas. El precio aparece en cada opción.',
    'Ahora selecciona la especialista que prefieres.',
    'Revisa la fecha sugerida o elige otra en el calendario; luego selecciona una hora disponible.',
    'Elige una hora disponible. Las horas ocupadas aparecen en rojo.',
    'Escribe tu nombre y apellido para preparar la solicitud.',
    'Selecciona Pago Móvil o Cashea y revisa las indicaciones del anticipo.',
    'Toca “Reservar por WhatsApp”, envía el mensaje y espera la confirmación del negocio.'
  ];
  $('instruccion-reserva').textContent = `Paso ${actual} de 7: ${instrucciones[actual - 1]}`;
}
// Al cargar la página solo se muestra el primer paso.
document.querySelectorAll('.paso[data-paso]:not([data-paso="servicio"])')
  .forEach(el => el.classList.remove('paso--visible'));
mostrarPasos();
$('dias').onclick = e => {
  const b = e.target.closest('button');
  if (!b) return;
  $('fecha').value = b.dataset.f;
  fechaManual = true;
  $('aviso').textContent = '';
  actualizar();
  mostrarPasos();
};
function avisarAnticipo() {
  const sv = elegido('servicio'), hr = elegido('hora');
  $('resumen').textContent = sv && hr ? `Tu cita: ${sv}, ${fmt(new Date($('fecha').value + 'T12:00:00Z'), {weekday:'long', day:'numeric', month:'long'})} a las ${texto12(Number(hr))} con ${elegido('chica')}. Total $${INFO[sv][1]}.` : '';
  if (elegido('pago') === 'Cashea') {
    $('anticipo').textContent = 'Con Cashea, el negocio te confirmará por WhatsApp las condiciones para apartar tu cita. La cita queda reservada cuando el negocio confirme.';
    return;
  }
  const s = elegido('servicio');
  const monto = s ? `el 50% de ${s}: $${(INFO[s][1] / 2).toFixed(2)}` : 'el 50% del servicio que escojas';
  $('anticipo').textContent = `Para solicitar la reserva debes pasar ${monto}. Envía la captura del comprobante por WhatsApp y espera la confirmación del negocio.`;
}
avisarAnticipo();
$('f').addEventListener('click', avisarAnticipo);
$('f').addEventListener('click', () => { actualizar(); mostrarPasos(); });
$('f').oninput = () => { $('aviso').textContent = ''; mostrarPasos(); };

// Mantiene el campo visible cuando aparece el teclado del celular.
$('nombre').addEventListener('focus', () => {
  setTimeout(() => $('nombre').scrollIntoView({ behavior: 'smooth', block: 'center' }), 220);
});

// Mensaje final de Pago Móvil con los datos oficiales de cobro.
const reservarConDatosPago = () => {
  actualizar();
  const s = elegido('servicio'), h = elegido('hora'), n = $('nombre').value.trim();
  const falta = !s ? 'un servicio' : !elegido('chica') ? 'una especialista' : !h ? 'una hora' : !n ? 'tu nombre' : !elegido('pago') ? 'la forma de pago' : '';
  if (falta) { $('aviso').textContent = `Falta ${falta}.`; return; }
  const [anio, mes, numeroDia] = $('fecha').value.split('-').map(Number);
  const fechaElegida = new Date(Date.UTC(anio, mes - 1, numeroDia));
  const nombreDia = new Intl.DateTimeFormat('es-VE', { weekday: 'long', timeZone: 'UTC' }).format(fechaElegida);
  const dia = `${nombreDia} ${String(numeroDia).padStart(2, '0')}/${String(mes).padStart(2, '0')}/${anio}`;
  const msg = `Hola, Mi SPAcio. Soy ${n} y quiero una cita de ${s} con la ${elegido('chica').toLowerCase()} el ${dia} a las ${texto12(Number(h))}. El precio del servicio es $${INFO[s][1]}. Para solicitar la reserva pasaré el 50% ($${(INFO[s][1] / 2).toFixed(2)}) y enviaré el comprobante. Quedo pendiente de la confirmación del negocio.\n\n✅ Datos del pago móvil:\nC.I. 32407203\nMercantil\nCelular: 0412-3219804\nPasar el comprobante de pago por aquí.`;
  const final = elegido('pago') === 'Cashea' ? `${msg.split('El precio del servicio')[0]}El precio del servicio es $${INFO[s][1]} y quiero pagar con Cashea. ¿Me confirman las condiciones para apartar la cita?` : msg;
  const url = `https://wa.me/${WHATSAPP}?text=${encodeURIComponent(final)}`;
  const a = Object.assign(document.createElement('a'), { href: url, target: '_blank', rel: 'noopener' });
  document.body.append(a); a.click(); a.remove();
};

$('enviar').onclick = reservarConDatosPago;
$('f').onsubmit = e => { e.preventDefault(); reservarConDatosPago(); };

function posponerReservacion() {
  const nombre = $('nombre').value.trim();
  const servicio = elegido('servicio') || 'el servicio reservado';
  const especialista = elegido('chica') || 'la especialista asignada';
  const hora = elegido('hora') ? ` a las ${texto12(Number(elegido('hora')))}` : '';
  const fecha = $('fecha').value ? ` del ${fmt(new Date($('fecha').value + 'T12:00:00Z'), {weekday:'long', day:'numeric', month:'long'})}` : '';
  const saludo = nombre ? `Soy ${nombre}` : 'Soy una cliente';
  const mensaje = `Hola, Mi SPAcio. ${saludo}. Necesito posponer mi reservación de ${servicio} con ${especialista}${fecha}${hora}. Por favor, ayúdenme a coordinar otro día y horario disponible. Gracias.`;
  const url = `https://wa.me/${WHATSAPP}?text=${encodeURIComponent(mensaje)}`;
  const a = Object.assign(document.createElement('a'), { href: url, target: '_blank', rel: 'noopener' });
  document.body.append(a); a.click(); a.remove();
}

$('posponer').onclick = posponerReservacion;

void conectar();
