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
let conexionEnCurso = null;
let canalAgenda = null;
let bloqueos = new Map();
let reservasDuena = new Map();
let duenaAutenticada = false;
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
const opcionServicio = s => `<label class="op op-servicio"><input type="radio" name="servicio" value="${s}"><span><b class="servicio-titulo"><i aria-hidden="true">${INFO[s][0]}</i>${s}<em>$${INFO[s][1]}</em></b><small class="precio-nota">Precio referencial · duración por confirmar</small><small>${DESC[s]}</small><small class="servicio-guia">${GUIA_SERVICIO[s]}</small><strong class="servicio-accion">Elegir servicio <b aria-hidden="true">›</b></strong></span></label>`;
$('servicios').innerHTML = SERVICIOS.map(opcionServicio).join('');
$('anio-actual').textContent = String(new Date().getFullYear());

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
    const atributos = [];
    if (ocupada || h <= desde) atributos.push('disabled');
    if (String(h) === antes) atributos.push('checked');
    const boton = opcion('hora', h, texto12(h), atributos.join(' '));
    html += ocupada ? boton.replace('class="op"', 'class="op ocupada"') : boton;
  }
  $('horas').innerHTML = html || '<p class="nota" style="grid-column:1/-1">Elige primero una especialista para ver sus horas.</p>';
  if (!elegido('hora')) delete marcado.hora;
}

function idBloqueo(especialista, fecha, hora) {
  return `${encodeURIComponent(especialista)}_${fecha}_${String(hora).padStart(2, '0')}`;
}

function guardarBloqueos(filas) {
  const activas = filas.filter(item => !item.hold_expires_at || new Date(item.hold_expires_at).getTime() > Date.now());
  bloqueos = new Map(activas.map(item => [idBloqueo(item.especialista, item.fecha, item.hora), item]));
  const ocupadas = {};
  for (const item of bloqueos.values()) {
    ocupadas[item.especialista] ??= {};
    ocupadas[item.especialista][item.fecha] ??= [];
    ocupadas[item.especialista][item.fecha].push(Number(item.hora));
  }
  OCUPADAS = ocupadas;
  clave = '';
  actualizar();
  pintarListaBloqueos();
  pintarHorarioPublico();
  mostrarPasos();
  avisarAnticipo();
}

async function cargarBloqueos() {
  if (!supabase) {
    return;
  }
  $('agenda-publica-estado').textContent = 'Actualizando disponibilidad…';
  $('reintentar-agenda').hidden = true;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);
  try {
    const { data, error } = await supabase.from('blocked_slots')
      .select('especialista, fecha, hora, created_at, hold_expires_at')
      .abortSignal(controller.signal);
    if (error) throw error;
    guardarBloqueos(data || []);
    if (duenaAutenticada) await cargarReservasDuena();
    const actualizacion = new Intl.DateTimeFormat('es-VE', {timeZone: zona, hour:'2-digit', minute:'2-digit'}).format(new Date());
    $('agenda-publica-estado').textContent = `Disponibilidad actualizada a las ${actualizacion}`;
  } catch (error) {
    $('agenda-publica-estado').textContent = controller.signal.aborted
      ? 'La conexión tardó demasiado. Comprueba internet e inténtalo otra vez.'
      : error.message?.includes('hold_expires_at')
        ? 'Falta actualizar la estructura de la agenda en Supabase antes de consultar disponibilidad.'
      : 'No se pudo actualizar la disponibilidad. Inténtalo de nuevo más tarde.';
    $('reintentar-agenda').hidden = false;
    if ($('duena').open) $('login-mensaje').textContent = 'No se pudo sincronizar la agenda. Revisa la conexión y las políticas de Supabase.';
  } finally {
    clearTimeout(timeout);
  }
}

async function cargarReservasDuena() {
  if (!supabase || !duenaAutenticada) return;
  try {
    const { data, error } = await supabase.rpc('listar_reservas_duena', {
      p_fecha: null
    });
    if (error) throw error;
    reservasDuena = new Map((data || []).map(item => [
      idBloqueo(item.especialista, item.fecha, item.hora),
      item
    ]));
    pintarListaBloqueos();
  } catch (error) {
    $('bloqueo-mensaje').textContent = 'No se pudieron cargar los datos de las reservas. Revisa que el esquema actualizado esté aplicado en Supabase.';
  }
}

function mostrarErrorAgenda(texto) {
  $('agenda-publica-estado').textContent = texto;
  $('reintentar-agenda').hidden = false;
}

function horaExpira(texto) {
  return new Intl.DateTimeFormat('es-VE', {timeZone: zona, hour:'2-digit', minute:'2-digit'}).format(new Date(texto));
}

async function confirmarPago(item) {
  $('bloqueo-mensaje').textContent = 'Confirmando pago…';
  try {
    const { error } = await supabase.rpc('confirmar_reserva', {
      p_especialista: item.especialista,
      p_fecha: item.fecha,
      p_hora: item.hora
    });
    if (error) throw error;
    await cargarBloqueos();
    const reserva = reservasDuena.get(idBloqueo(item.especialista, item.fecha, item.hora));
    const codigo = reserva
      ? ` Código MS-${String(reserva.booking_code).replace(/-/g, '').slice(0, 8).toUpperCase()}.`
      : '';
    $('bloqueo-mensaje').textContent = `Cita confirmada; el horario quedó reservado.${codigo} Ya puedes enviarle el recordatorio por WhatsApp desde esta cita.`;
  } catch (error) {
    $('bloqueo-mensaje').textContent = 'No se pudo confirmar. Puede que la retención haya vencido; actualiza la agenda.';
  }
}

const urlWhatsApp = mensaje => `https://wa.me/${WHATSAPP}?text=${encodeURIComponent(mensaje)}`;
const numeroWhatsAppCliente = telefono => {
  const local = String(telefono || '').replace(/\D/g, '');
  return /^04\d{9}$/.test(local) ? `58${local.slice(1)}` : '';
};
const urlWhatsAppCliente = (telefono, mensaje) =>
  `https://wa.me/${numeroWhatsAppCliente(telefono)}?text=${encodeURIComponent(mensaje)}`;

async function solicitarRetencion(especialista, fecha, hora, datosReserva) {
  if (!supabase) {
    $('aviso').textContent = 'No se pudo conectar con la agenda. Inténtalo otra vez antes de continuar.';
    return;
  }
  $('aviso').textContent = 'Asegurando el horario…';
  $('enviar').disabled = true;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);
  try {
    const { data, error } = await supabase.rpc('reservar_horario', {
      p_especialista: especialista,
      p_fecha: fecha,
      p_hora: Number(hora),
      p_nombre: datosReserva.nombre,
      p_telefono: datosReserva.telefono,
      p_servicio: datosReserva.servicio,
      p_metodo_pago: datosReserva.metodoPago
    }).abortSignal(controller.signal);
    if (error) throw error;
    if (!data?.booking_code || !data?.hold_expires_at || !data?.deposit) {
      throw new Error('La base de datos no devolvió los datos de la reserva.');
    }
    $('aviso').textContent = 'Horario retenido por 15 minutos. Abriendo WhatsApp…';
    return data;
  } catch (error) {
    if (controller.signal.aborted) {
      $('aviso').textContent = 'La solicitud tardó demasiado. Actualiza la disponibilidad antes de volver a intentarlo.';
      void cargarBloqueos();
    } else if (error.code === '23505' || error.message?.includes('slot_unavailable')) {
      $('aviso').textContent = 'Alguien acaba de tomar ese horario. Actualiza la disponibilidad y elige otro.';
      await cargarBloqueos();
    } else {
      $('aviso').textContent = 'No se pudo asegurar el horario. La agenda puede necesitar la actualización de Supabase; intenta de nuevo o contacta al negocio.';
    }
    return false;
  } finally {
    clearTimeout(timeout);
    $('enviar').disabled = false;
  }
}

function pintarListaBloqueos() {
  if (!$('lista-bloqueos')) return;
  const lista = [...bloqueos.values()]
    .sort((a, b) => Number(!a.hold_expires_at) - Number(!b.hold_expires_at)
      || a.fecha.localeCompare(b.fecha)
      || a.especialista.localeCompare(b.especialista)
      || Number(a.hora) - Number(b.hora));
  const contenedor = $('lista-bloqueos');
  contenedor.replaceChildren();
  const pendientes = lista.filter(item => item.hold_expires_at).length;
  $('conteo-pendientes').textContent = String(pendientes);
  $('conteo-confirmadas').textContent = String(lista.length - pendientes);
  if (!lista.length) {
    const vacio = document.createElement('div');
    vacio.className = 'citas-vacias';
    const icono = document.createElement('span');
    icono.textContent = '✓';
    icono.setAttribute('aria-hidden', 'true');
    const texto = document.createElement('p');
    texto.textContent = 'Todo al día. Cuando llegue una solicitud aparecerá aquí.';
    vacio.append(icono, texto);
    contenedor.append(vacio);
    return;
  }
  for (const item of lista) {
    const fila = document.createElement('article');
    const reserva = reservasDuena.get(idBloqueo(item.especialista, item.fecha, item.hora));
    const pendiente = Boolean(item.hold_expires_at);
    fila.className = `bloqueo-item ${pendiente ? 'bloqueo-pendiente' : 'bloqueo-confirmado'}`;
    const fechaTexto = fmt(new Date(item.fecha + 'T12:00:00Z'), {
      weekday: 'short', day: 'numeric', month: 'short', year: 'numeric'
    });
    const encabezado = document.createElement('div');
    encabezado.className = 'bloqueo-encabezado';
    const identidad = document.createElement('div');
    identidad.className = 'bloqueo-identidad';
    const nombre = document.createElement('strong');
    nombre.textContent = reserva?.customer_name || 'Reserva sin datos de cliente';
    const fechaHora = document.createElement('span');
    fechaHora.textContent = `${fechaTexto} · ${texto12(Number(item.hora))} · ${item.especialista}`;
    identidad.append(nombre, fechaHora);
    const estado = document.createElement('span');
    estado.className = `estado-cita ${pendiente ? 'estado-cita-pendiente' : 'estado-cita-confirmada'}`;
    estado.textContent = pendiente ? `Pendiente · vence ${horaExpira(item.hold_expires_at)}` : 'Confirmada';
    encabezado.append(identidad, estado);

    const detalles = document.createElement('p');
    detalles.className = 'detalle-cita';
    detalles.textContent = reserva
      ? `${reserva.service} · ${reserva.payment_method} · Anticipo $${Number(reserva.deposit).toFixed(2)} · Celular: ${reserva.customer_phone || 'no registrado'} · Código MS-${String(reserva.booking_code).replace(/-/g, '').slice(0, 8).toUpperCase()}`
      : 'Reserva anterior sin datos del cliente.';

    const acciones = document.createElement('div');
    acciones.className = 'acciones-bloqueo';
    if (pendiente) {
      const confirmar = document.createElement('button');
      confirmar.type = 'button';
      confirmar.textContent = 'Confirmar cita';
      confirmar.className = 'accion-cita accion-confirmar';
      confirmar.onclick = () => void confirmarPago(item);
      acciones.append(confirmar);
    } else if (reserva?.customer_phone && numeroWhatsAppCliente(reserva.customer_phone)) {
      const recordar = document.createElement('a');
      const mensaje = `Hola, ${reserva.customer_name}. Te recordamos tu cita confirmada en Mi SPAcio para el ${fechaTexto} a las ${texto12(Number(item.hora))} con ${item.especialista}, servicio: ${reserva.service}. Si no puedes asistir ese día y a esa hora, avísanos por este medio con anticipación para coordinar otra fecha u horario disponible. ¡Te esperamos!`;
      recordar.href = urlWhatsAppCliente(reserva.customer_phone, mensaje);
      recordar.target = '_blank';
      recordar.rel = 'noopener noreferrer';
      recordar.className = 'accion-cita accion-recordar';
      recordar.textContent = 'Recordar por WhatsApp';
      recordar.setAttribute('aria-label', `Recordar por WhatsApp a ${reserva.customer_name}`);
      acciones.append(recordar);
    }
    const liberar = document.createElement('button');
    liberar.type = 'button';
    liberar.textContent = 'Liberar cita';
    liberar.className = 'accion-cita accion-liberar';
    liberar.onclick = async () => {
      $('bloqueo-mensaje').textContent = 'Liberando cita…';
      try {
        const { error } = await supabase.from('blocked_slots')
          .delete()
          .eq('especialista', item.especialista)
          .eq('fecha', item.fecha)
          .eq('hora', item.hora);
        if (error) throw error;
        await cargarBloqueos();
        $('bloqueo-mensaje').textContent = 'Cita liberada; la agenda se actualizó.';
      } catch (error) {
        $('bloqueo-mensaje').textContent = 'No se pudo liberar la hora. Revisa la conexión y las políticas de Supabase.';
      }
    };
    acciones.append(liberar);
    fila.append(encabezado, detalles, acciones);
    contenedor.append(fila);
  }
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
      const id = idBloqueo(especialista, fechaAgendaPublica, hora);
      const cita = bloqueos.get(id);
      const reservada = Boolean(cita);
      const pasada = hora <= desde;
      const pendiente = Boolean(cita?.hold_expires_at);
      const estado = pendiente ? 'Reserva esperando confirmación'
        : reservada ? 'Reserva confirmada' : pasada ? 'Hora pasada' : 'Disponible';
      const clase = pendiente ? 'pendiente' : reservada ? 'reservada' : pasada ? 'pasada' : 'disponible';
      horas += `<div class="agenda-hora ${clase}"><strong>${texto12(hora)}</strong><span>${estado}</span></div>`;
    }
    html += `<article class="agenda-especialista"><h4>${especialista}</h4>${horas}</article>`;
  }
  contenedor.innerHTML = html;
}

function mostrarSesion(user) {
  const esDuena = user?.email?.toLowerCase() === ownerEmail.toLowerCase();
  duenaAutenticada = Boolean(esDuena);
  $('login-duena').hidden = Boolean(esDuena);
  $('agenda-duena').hidden = !esDuena;
  if (!esDuena) {
    reservasDuena.clear();
    return;
  }
  $('sesion-duena').textContent = `Sesión iniciada como ${user.email}. Desde aquí puedes confirmar o liberar citas.`;
  pintarListaBloqueos();
  void cargarReservasDuena();
}

async function conectar() {
  if (!supabaseReady) {
    mostrarErrorAgenda('La agenda no está configurada. Contacta al negocio para consultar los horarios.');
    return;
  }
  if (conexionEnCurso) return conexionEnCurso;
  conexionEnCurso = (async () => {
    if (!supabase) {
      $('agenda-publica-estado').textContent = 'Conectando con la agenda…';
      $('reintentar-agenda').hidden = true;
      let timeout;
      try {
        const importar = import('https://esm.sh/@supabase/supabase-js@2');
        const { createClient } = await Promise.race([
          importar,
          new Promise((_, reject) => {
            timeout = setTimeout(() => reject(new Error('connection_timeout')), 12000);
          })
        ]);
        supabase = createClient(supabaseUrl, supabaseKey);
      } catch (error) {
        mostrarErrorAgenda(error.message === 'connection_timeout'
          ? 'La conexión está tardando demasiado. Comprueba internet e inténtalo de nuevo.'
          : 'No se pudo conectar con la agenda. Revisa internet e inténtalo de nuevo.');
        return;
      } finally {
        clearTimeout(timeout);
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
    }
    if (!canalAgenda) {
      canalAgenda = supabase.channel('bloqueos-en-vivo')
        .on('postgres_changes', { event: '*', schema: 'public', table: 'blocked_slots' }, () => void cargarBloqueos())
        .subscribe(status => {
          if (status === 'SUBSCRIBED') {
            $('agenda-publica-estado').textContent = 'Conectada. Los cambios de disponibilidad se actualizarán automáticamente.';
            $('reintentar-agenda').hidden = true;
          } else if (['CHANNEL_ERROR', 'TIMED_OUT', 'CLOSED'].includes(status)) {
            mostrarErrorAgenda('No hay actualización en tiempo real. Puedes reintentar o actualizar la disponibilidad manualmente.');
          }
        });
    }
    await cargarBloqueos();
  })();
  try {
    await conexionEnCurso;
  } finally {
    conexionEnCurso = null;
  }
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
  else void conectar();
};
$('reintentar-agenda').onclick = () => {
  if (supabase) {
    if (canalAgenda) {
      void supabase.removeChannel(canalAgenda);
      canalAgenda = null;
    }
    void conectar();
  }
  else void conectar();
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
  const nombre = Boolean($('nombre').value.trim());
  const telefonoValido = /^04\d{9}$/.test($('telefono').value.replace(/\D/g, ''));
  const datosCompletos = nombre && telefonoValido;
  const pasos = { chica: s, dia: c, hora: c, nombre: h, pago: h && datosCompletos };
  document.querySelectorAll('.paso[data-paso]').forEach(el => {
    if (el.dataset.paso === 'servicio') return;
    const visible = pasos[el.dataset.paso] || false;
    el.classList.toggle('paso--visible', visible);
  });

  const pago = Boolean(elegido('pago'));
  const estado = [s, c, c && (fechaManual || h), h, h && datosCompletos, h && datosCompletos && pago, false];
  const actual = !s ? 1
    : !c ? 2
    : !fechaManual && !h ? 3
    : !h ? 4
    : !datosCompletos ? 5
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
    'Elige el servicio que deseas. El precio es referencial; confirma el precio final y la duración por WhatsApp.',
    'Selecciona la especialista con quien prefieres atenderte.',
    'Elige el día de tu cita. Puedes usar las fechas que aparecen o tocar “Ver más fechas” para abrir el calendario.',
    'Selecciona una hora disponible. Las horas ocupadas aparecen en rojo.',
    'Escribe tu nombre y apellido y un celular venezolano válido (por ejemplo, 0412 1234567). Lo usaremos para recordarte la cita confirmada.',
    'Elige Pago móvil o Cashea. El anticipo es el 50% del servicio; sigue las indicaciones para enviar el comprobante.',
    'Pulsa “Reservar cita por WhatsApp”, envía el mensaje y adjunta el comprobante. La cita se confirma cuando verifiquen el pago.'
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
  const servicio = elegido('servicio');
  const metodo = elegido('pago');
  if (!servicio || !metodo) {
    $('anticipo').textContent = '';
    return;
  }
  const anticipo = (INFO[servicio][1] / 2).toFixed(2);
  $('anticipo').textContent = `Para que tu cita quede reservada, paga el 50% del servicio que escogiste ($${anticipo}) y envía el comprobante por WhatsApp para verificarlo.`;
}
avisarAnticipo();
$('f').addEventListener('click', avisarAnticipo);
$('f').addEventListener('click', () => { actualizar(); mostrarPasos(); });
$('f').oninput = () => { $('aviso').textContent = ''; mostrarPasos(); avisarAnticipo(); };

// Mantiene el campo visible cuando aparece el teclado del celular.
$('nombre').addEventListener('focus', () => {
  setTimeout(() => $('nombre').scrollIntoView({ behavior: 'smooth', block: 'center' }), 220);
});

// Retiene el horario antes de preparar el mensaje de WhatsApp.
const reservarConDatosPago = async () => {
  actualizar();
  const s = elegido('servicio'), h = elegido('hora'), n = $('nombre').value.trim();
  const telefono = $('telefono').value.replace(/\D/g, '');
  const falta = !s ? 'un servicio' : !elegido('chica') ? 'una especialista' : !h ? 'una hora' : !n ? 'tu nombre y apellido' : !telefono ? 'tu número celular' : !elegido('pago') ? 'la forma de pago' : '';
  if (falta) { $('aviso').textContent = `Falta ${falta}.`; return; }
  if (!/^04\d{9}$/.test(telefono)) {
    $('aviso').textContent = 'Escribe un celular venezolano válido (por ejemplo, 0412 1234567).';
    return;
  }
  const reserva = await solicitarRetencion(elegido('chica'), $('fecha').value, h, {
    nombre: n,
    telefono,
    servicio: s,
    metodoPago: elegido('pago')
  });
  if (!reserva) return;
  const [anio, mes, numeroDia] = $('fecha').value.split('-').map(Number);
  const fechaElegida = new Date(Date.UTC(anio, mes - 1, numeroDia));
  const nombreDia = new Intl.DateTimeFormat('es-VE', { weekday: 'long', timeZone: 'UTC' }).format(fechaElegida);
  const dia = `${nombreDia} ${String(numeroDia).padStart(2, '0')}/${String(mes).padStart(2, '0')}/${anio}`;
  const anticipo = Number(reserva.deposit).toFixed(2);
  const codigo = `MS-${String(reserva.booking_code).replace(/-/g, '').slice(0, 8).toUpperCase()}`;
  const msg = `Hola, Mi SPAcio. Soy ${n}. Mi código de reserva es ${codigo}. Solicito una cita de ${s} con la ${elegido('chica').toLowerCase()} el ${dia} a las ${texto12(Number(h))}. Método de pago: ${elegido('pago')}. Pagaré el 50% ($${anticipo}) y envío el comprobante para verificarlo. Entiendo que el horario queda apartado por 15 minutos y la cita se confirma cuando la dueña verifique el pago.`;
  window.location.assign(urlWhatsApp(msg));
};

$('enviar').onclick = reservarConDatosPago;
$('f').onsubmit = e => { e.preventDefault(); void reservarConDatosPago(); };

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
