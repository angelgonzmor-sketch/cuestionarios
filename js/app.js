(function () {
  'use strict';

  const $ = function (sel) { return document.querySelector(sel); };
  const $$ = function (sel) { return Array.from(document.querySelectorAll(sel)); };

  let datos = Store.cargar();
  let materiaActual = null;
  let unidadActual = null;
  let cuestionarioActual = null;
  let editando = null;
  let sesion = null;
let modoCambiarCorrecta = false;
  function aplicarTema(t) {
    const tema = (t === 'claro') ? 'claro' : 'oscuro';
    document.documentElement.setAttribute('data-tema', tema);
    datos.tema = tema;
    persistir();
  }

  function toggleTema() {
    const actual = document.documentElement.getAttribute('data-tema') || datos.tema || 'oscuro';
    aplicarTema(actual === 'oscuro' ? 'claro' : 'oscuro');
  }

  // ---------- borrador (autoguardado del editor) ----------
  function marcarIndicador(texto) {
    const ind = document.getElementById('indicadorGuardado');
    if (!ind) return;
    ind.textContent = texto || '';
    clearTimeout(window.__tInd);
    if (texto) window.__tInd = setTimeout(function () { ind.textContent = ''; }, 1600);
  }

  function editorVisible() {
    const v = document.getElementById('vista-editor');
    return Boolean(v && !v.classList.contains('oculto'));
  }

  function hayContenidoBorrador() {
    const t = document.getElementById('inputTitulo');
    const p = document.getElementById('inputPreguntas');
    if (!t || !p) return false;
    return Boolean(t.value.trim() || p.value.trim() || editando);
  }

  function guardarBorrador() {
    try {
      if (!editorVisible() || !hayContenidoBorrador()) return;
      const t = document.getElementById('inputTitulo');
      const p = document.getElementById('inputPreguntas');
      datos.borrador = {
        titulo: t ? t.value : '',
        preguntas: p ? p.value : '',
        materiaId: materiaActual,
        unidadId: unidadActual,
        editando: editando,
        ts: Date.now()
      };
      persistir();
      marcarIndicador('Borrador guardado');
    } catch (e) {}
  }

  function programarGuardadoBorrador() {
    clearTimeout(window.__tDraft);
    window.__tDraft = setTimeout(guardarBorrador, 500);
  }

  function limpiarBorrador() {
    clearTimeout(window.__tDraft);
    if (datos.borrador) { datos.borrador = null; persistir(); }
    marcarIndicador('');
  }

  function borradorVigente() {
    const b = datos.borrador;
    if (!b) return null;
    const tieneTexto = Boolean((b.titulo && b.titulo.trim()) || (b.preguntas && b.preguntas.trim()));
    if (!tieneTexto) return null;
    if (!materiaPorId(b.materiaId) || !unidadPorId(b.materiaId, b.unidadId)) return null;
    if (b.editando && !cuestionarioPorId(b.materiaId, b.unidadId, b.editando)) return null;
    return b;
  }

  function recuperarBorrador() {
    const b = borradorVigente();
    if (!b) return false;
    materiaActual = b.materiaId;
    unidadActual = b.unidadId;
    editando = b.editando || null;
    cuestionarioActual = b.editando || null;
    document.getElementById('tituloEditor').textContent = b.editando ? 'Editar cuestionario' : 'Nuevo cuestionario';
    document.getElementById('inputTitulo').value = b.titulo || '';
    document.getElementById('inputPreguntas').value = b.preguntas || '';
    pintarPrevia();
    ver('editor');
    marcarIndicador('Borrador recuperado');
    return true;
  }


  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  // Los textos que van a textContent o a confirm() se escriben con acentos
  // reales: las entidades HTML solo funcionan dentro de innerHTML.
  let timerAviso = null;
  function aviso(msg, esError) {
    const el = $('#aviso');
    el.textContent = msg;
    el.classList.remove('oculto');
    el.classList.toggle('error', Boolean(esError));
    clearTimeout(timerAviso);
    timerAviso = setTimeout(function () { el.classList.add('oculto'); }, esError ? 6000 : 2500);
  }

  function persistir() {
    if (!Store.guardar(datos)) aviso('No se pudo guardar en este navegador.', true);
  }

  function ver(nombre) {
    $$('.vista').forEach(function (v) { v.classList.add('oculto'); });
    $('#vista-' + nombre).classList.remove('oculto');
    window.scrollTo(0, 0);
  }

  // ----------	localizadores ----------
  function materiaPorId(mid) {
    return datos.materias.find(function (m) { return m.id === mid; }) || null;
  }

  function unidadPorId(mid, uid) {
    const m = materiaPorId(mid);
    return m ? (m.subcarpetas.find(function (u) { return u.id === uid; }) || null) : null;
  }

  function cuestionarioPorId(mid, uid, qid) {
    const u = unidadPorId(mid, uid);
    return u ? (u.cuestionarios.find(function (q) { return q.id === qid; }) || null) : null;
  }

  function plural(n, singular, pluralForma) {
    return n + ' ' + (n === 1 ? singular : (pluralForma || singular + 's'));
  }

  // ---------- migas de pan ----------
  function pintarMigas(nivel, etiquetaMateria, etiquetaUnidad) {
    const m = $('#migas');
    m.innerHTML = '';
    const partes = [{ txt: 'Materias', accion: 'materias' }];
    if (nivel !== 'materias' && etiquetaMateria) partes.push({ txt: etiquetaMateria, accion: 'unidades' });
    if (nivel === 'cuestionarios' && etiquetaUnidad) partes.push({ txt: etiquetaUnidad, accion: null });

    partes.forEach(function (p, i) {
      const s = document.createElement('span');
      s.className = 'miga' + (i === partes.length - 1 ? ' actual' : '');
      if (p.accion) {
        const b = document.createElement('button');
        b.className = 'miga-btn';
        b.textContent = p.txt;
        b.addEventListener('click', function () {
          if (p.accion === 'materias') { materiaActual = null; unidadActual = null; pintarMaterias(); ver('materias'); }
          else { unidadActual = null; pintarUnidades(); }
        });
        s.appendChild(b);
      } else {
        s.textContent = p.txt;
      }
      if (i < partes.length - 1) {
        const sep = document.createElement('span');
        sep.className = 'miga-sep';
        sep.textContent = '›';
        m.appendChild(sep);
      }
      m.appendChild(s);
    });
  }

  // ---------- MATERIAS ----------
  function pintarMaterias() {
    const cont = $('#listaMaterias');
    cont.innerHTML = '';
    pintarMigas('materias');
    if (datos.materias.length === 0) {
      cont.innerHTML = '<p class="meta">Aún no hay materias. Crea la primera arriba.</p>';
      return;
    }

    datos.materias.forEach(function (m) {
      const unidades = m.subcarpetas.length;
      const totalQ = m.subcarpetas.reduce(function (a, u) { return a + u.cuestionarios.length; }, 0);
      const totalP = m.subcarpetas.reduce(function (a, u) {
        return a + u.cuestionarios.reduce(function (b, q) { return b + q.preguntas.length; }, 0);
      }, 0);

      const div = document.createElement('div');
      div.className = 'tarjeta-materia';
      div.innerHTML =
        '<div class="cab"><h3>' + esc(m.nombre) + '</h3>' +
        '<div class="acciones">' +
        '<button class="pri" data-acc="abrir">Abrir</button>' +
        '<button class="sec" data-acc="renombrar">Renombrar</button>' +
        '<button class="sec" data-acc="eliminar">Eliminar</button>' +
        '</div></div>' +
        '<p class="meta">' + (unidades
          ? plural(unidades, 'subcarpeta') +
            (totalQ ? ' &middot; ' + plural(totalQ, 'cuestionario') : '') +
            (totalP ? ' &middot; ' + plural(totalP, 'pregunta') : '')
          : 'Sin subcarpetas') +
        '</p>';
      div.addEventListener('click', function (e) {
        const b = e.target.closest('button[data-acc]');
        if (!b) return;
        if (b.dataset.acc === 'abrir') {
          materiaActual = m.id;
          unidadActual = null;
          cuestionarioActual = null;
          pintarUnidades();
        } else if (b.dataset.acc === 'renombrar') {
          const nombre = prompt('Nuevo nombre de la materia:', m.nombre);
          if (nombre === null) return;
          const limpio = nombre.trim();
          if (!limpio) return aviso('El nombre no puede quedar vacío.', true);
          if (nombreDuplicado(datos.materias.map(function (x) { return x.nombre; }), limpio, m.id))
            return aviso('Ya existe una materia con ese nombre.', true);
          m.nombre = limpio;
          persistir();
          pintarMaterias();
        } else {
          const extra = unidades ? ' con sus ' + plural(unidades, 'subcarpeta') + ' y ' + plural(totalQ, 'cuestionario') : '';
          if (!confirm('¿Eliminar la materia "' + m.nombre + '"' + extra + '? No se puede deshacer.')) return;
          datos.materias = datos.materias.filter(function (x) { return x.id !== m.id; });
          persistir();
          pintarMaterias();
        }
      });
      cont.appendChild(div);
    });
  }

  function nombreDuplicado(lista, nombre, ignorarId) {
    const n = nombre.toLowerCase();
    return lista.some(function (x) { return x.id !== ignorarId && x.toLowerCase() === n; });
  }

  function crearMateria() {
    const input = $('#inputMateria');
    const nombre = input.value.trim();
    if (!nombre) return aviso('Escribe el nombre de la materia.', true);
    if (nombreDuplicado(datos.materias.map(function (x) { return x.nombre; }), nombre, null))
      return aviso('Ya existe una materia con ese nombre.', true);
    datos.materias.push({ id: Store.id(), nombre: nombre, subcarpetas: [] });
    input.value = '';
    persistir();
    pintarMaterias();
  }

  // ---------- SUBCARPETAS / UNIDADES ----------
  function siguienteNumeroUnidad(m) {
    let max = 0;
    m.subcarpetas.forEach(function (u) {
      const n = u.nombre.match(/^unidad\s+(\d+)$/i);
      if (n) max = Math.max(max, parseInt(n[1], 10));
    });
    return max + 1;
  }

  function pintarUnidades() {
    const m = materiaPorId(materiaActual);
    if (!m) { materiaActual = null; return pintarMaterias(); }

    $('#tituloMateria').textContent = m.nombre;
    $('#inputUnidad').value = '';
    pintarMigas('unidades', m.nombre);

    // Cambia de vista antes de la salida temprana del caso sin subcarpetas.
    ver('unidades');

    const cont = $('#listaUnidades');
    cont.innerHTML = '';
    if (m.subcarpetas.length === 0) {
      cont.innerHTML = '<p class="meta">Esta materia no tiene subcarpetas. Crea la Unidad 1, o la que necesites.</p>';
      return;
    }

    m.subcarpetas.forEach(function (u) {
      const totalP = u.cuestionarios.reduce(function (a, q) { return a + q.preguntas.length; }, 0);
      const div = document.createElement('div');
      div.className = 'tarjeta-materia';
      div.innerHTML =
        '<div class="cab"><h3>' + esc(u.nombre) + '</h3>' +
        '<div class="acciones">' +
        '<button class="pri" data-acc="abrir">Abrir</button>' +
        '<button class="sec" data-acc="renombrar">Renombrar</button>' +
        '<button class="sec" data-acc="eliminar">Eliminar</button>' +
        '</div></div>' +
        '<p class="meta">' + (u.cuestionarios.length
          ? plural(u.cuestionarios.length, 'cuestionario') + ' &middot; ' + plural(totalP, 'pregunta')
          : 'Sin cuestionarios') +
        '</p>';
      div.addEventListener('click', function (e) {
        const b = e.target.closest('button[data-acc]');
        if (!b) return;
        if (b.dataset.acc === 'abrir') {
          unidadActual = u.id;
          cuestionarioActual = null;
          pintarCuestionarios();
        } else if (b.dataset.acc === 'renombrar') {
          const nombre = prompt('Nuevo nombre de la subcarpeta:', u.nombre);
          if (nombre === null) return;
          const limpio = nombre.trim();
          if (!limpio) return aviso('El nombre no puede quedar vacío.', true);
          if (nombreDuplicado(m.subcarpetas.map(function (x) { return x.nombre; }), limpio, u.id))
            return aviso('Ya existe una subcarpeta con ese nombre en esta materia.', true);
          u.nombre = limpio;
          persistir();
          pintarUnidades();
        } else {
          const extra = u.cuestionarios.length ? ' con sus ' + plural(u.cuestionarios.length, 'cuestionario') : '';
          if (!confirm('¿Eliminar la subcarpeta "' + u.nombre + '"' + extra + '? No se puede deshacer.')) return;
          m.subcarpetas = m.subcarpetas.filter(function (x) { return x.id !== u.id; });
          persistir();
          pintarUnidades();
        }
      });
      cont.appendChild(div);
    });
  }

  function crearUnidad(nombreSugerido) {
    const m = materiaPorId(materiaActual);
    if (!m) return aviso('No hay materia seleccionada.', true);

    const input = $('#inputUnidad');
    const nombre = (nombreSugerido !== undefined ? nombreSugerido : input.value).trim();
    if (!nombre) return aviso('Escribe el nombre de la subcarpeta.', true);
    if (nombreDuplicado(m.subcarpetas.map(function (x) { return x.nombre; }), nombre, null))
      return aviso('Ya existe una subcarpeta con ese nombre en esta materia.', true);

    m.subcarpetas.push({ id: Store.id(), nombre: nombre, cuestionarios: [] });
    input.value = '';
    persistir();
    pintarUnidades();
    aviso('Subcarpeta "' + nombre + '" creada.');
  }

  // ---------- CUESTIONARIOS ----------
  function pintarCuestionarios() {
    const u = unidadPorId(materiaActual, unidadActual);
    if (!u) { unidadActual = null; return pintarUnidades(); }
    const m = materiaPorId(materiaActual);

    $('#tituloUnidad').textContent = m.nombre + ' › ' + u.nombre;
    pintarMigas('cuestionarios', m.nombre, u.nombre);

    const cont = $('#listaCuestionarios');
    cont.innerHTML = '';
    if (u.cuestionarios.length === 0) {
      cont.innerHTML = '<p class="meta">Esta subcarpeta no tiene cuestionarios. Crea el primero.</p>';
    }

    u.cuestionarios.forEach(function (q) {
      const div = document.createElement('div');
      div.className = 'tarjeta-cuestionario';
      const prog = Store.cargarProgreso(materiaActual, unidadActual, q.id);
      const enProgreso = Boolean(prog && prog.sesion && Array.isArray(prog.sesion.preguntas) && prog.sesion.preguntas.length);
      const pendientes = (prog && Array.isArray(prog.pendientes)) ? prog.pendientes.length : 0;
      const etiqueta = enProgreso
        ? ' ? <span class="progreso-tag">En progreso</span>'
        : (pendientes ? ' ? <span class="progreso-tag">' + pendientes + ' fallada' + (pendientes === 1 ? '' : 's') + '</span>' : '');
      const accionPrincipal = pendientes
        ? '<button class="pri" data-acc="pendientes">Repasar falladas (' + pendientes + ')</button>'
        : '<button class="pri" data-acc="resolver">' + (enProgreso ? 'Continuar' : 'Resolver') + '</button>';
      const accionReiniciar = (enProgreso || pendientes)
        ? '<button class="sec" data-acc="reiniciar">Reiniciar progreso</button>' : '';
      div.innerHTML =
        '<div class="izq"><strong>' + esc(q.titulo) + '</strong>' +
        '<span class="meta">' + plural(q.preguntas.length, 'pregunta') + etiqueta + '</span></div>' +
        '<div class="acciones">' +
        accionPrincipal +
        '<button class="sec" data-acc="marcar">Marcar falladas</button>' +
        accionReiniciar +
        '<button class="sec" data-acc="editar">Editar</button>' +
        '<button class="sec" data-acc="eliminar">Eliminar</button>' +
        '</div>';
      div.addEventListener('click', function (e) {
        const b = e.target.closest('button[data-acc]');
        if (!b) return;
        if (b.dataset.acc === 'resolver') { cuestionarioActual = q.id; presentar(enProgreso ? 'continuar' : undefined); }
        else if (b.dataset.acc === 'pendientes') { cuestionarioActual = q.id; presentar('pendientes'); }
        else if (b.dataset.acc === 'marcar') { cuestionarioActual = q.id; abrirMarcadoFalladas(); }
        else if (b.dataset.acc === 'reiniciar') {
          if (!confirm('¿Reiniciar el progreso de "' + q.titulo + '"? Se borrarán las preguntas falladas guardadas y el avance.')) return;
          Store.limpiarProgreso(materiaActual, unidadActual, q.id);
          pintarCuestionarios();
        }
        else if (b.dataset.acc === 'editar') { cuestionarioActual = q.id; abrirEditor(); }
        else {
          if (!confirm('?Eliminar el cuestionario "' + q.titulo + '"?')) return;
          u.cuestionarios = u.cuestionarios.filter(function (x) { return x.id !== q.id; });
          Store.limpiarProgreso(materiaActual, unidadActual, q.id);
          persistir();
          pintarCuestionarios();
        }
      });
      cont.appendChild(div);
    });
    ver('cuestionarios');
  }

  function nuevoCuestionario() {
    if (!unidadPorId(materiaActual, unidadActual)) return aviso('Primero abre una subcarpeta.', true);
    cuestionarioActual = null;
    editando = null;
    $('#tituloEditor').textContent = 'Nuevo cuestionario';
    $('#inputTitulo').value = '';
    $('#inputPreguntas').value = '';
    const b = datos.borrador;
    if (b && b.materiaId === materiaActual && b.unidadId === unidadActual && !b.editando &&
        ((b.titulo && b.titulo.trim()) || (b.preguntas && b.preguntas.trim()))) {
      $('#inputTitulo').value = b.titulo || '';
      $('#inputPreguntas').value = b.preguntas || '';
      aviso('Se recuperó un borrador sin guardar.');
    }
    pintarPrevia();
    ver('editor');
    $('#inputTitulo').focus();
  }

  // ---------- EDITOR ----------
  function abrirEditor() {
    const q = cuestionarioPorId(materiaActual, unidadActual, cuestionarioActual);
    if (!q) return;
    editando = q.id;
    $('#tituloEditor').textContent = 'Editar cuestionario';
    $('#inputTitulo').value = q.titulo;
    $('#inputPreguntas').value = aTexto(q.preguntas);
    pintarPrevia();
    ver('editor');
  }

  function aTexto(preguntas) {
    return preguntas.map(function (p, i) {
      const ops = p.opciones.map(function (o, j) {
        return (o.correcta ? '*' : '') + String.fromCharCode(97 + j) + ') ' + o.texto;
      });
      return (i + 1) + ') ' + p.texto + '\n' + ops.join('\n');
    }).join('\n\n');
  }

  function pintarPrevia() {
    const r = Parser.parse($('#inputPreguntas').value);
    const cont = $('#vistaPrevia');
    cont.innerHTML = '';
    if (r.preguntas.length === 0 && r.errores.length === 0) {
      cont.innerHTML = '<p class="meta">Aquí aparecerá la vista previa de las preguntas.</p>';
    }
    r.preguntas.forEach(function (p) {
      const d = document.createElement('div');
      d.className = 'preg-prev';
      const ops = p.opciones.map(function (o) {
        return '<div class="op-prev ' + (o.correcta ? 'correcta' : 'incorrecta') + '">' +
          (o.correcta ? '&#10003; ' : '&times; ') + esc(o.texto) + '</div>';
      }).join('');
      d.innerHTML = '<div class="tit">' + esc(p.texto) + '</div><div class="ops">' + ops + '</div>';
      cont.appendChild(d);
    });
    if (r.errores.length) {
      const d = document.createElement('div');
      d.className = 'op-prev incorrecta';
      d.innerHTML = '<strong>Problemas encontrados (' + r.errores.length + '):</strong>' +
        r.errores.map(function (e) { return '<div>Línea ' + e.linea + ': ' + esc(e.msg) + '</div>'; }).join('');
      cont.appendChild(d);
    }
    return r;
  }

  function guardarCuestionario() {
    const titulo = $('#inputTitulo').value.trim();
    if (!titulo) return aviso('Ponle un título al cuestionario.', true);
    const r = pintarPrevia();
    if (r.preguntas.length === 0) return aviso('No se detectó ninguna pregunta válida.', true);
    if (r.errores.length && !confirm('Hay ' + r.errores.length + ' problema(s) en el texto. Se guardarán solo las ' +
      plural(r.preguntas.length, 'pregunta') + ' válida(s). ¿Continuar?')) return;

    const u = unidadPorId(materiaActual, unidadActual);
    if (!u) return aviso('No hay subcarpeta seleccionada.', true);

    const obj = {
      titulo: titulo,
      preguntas: r.preguntas.map(function (p) {
        return {
          texto: p.texto,
          opciones: p.opciones.map(function (o) { return { texto: o.texto, correcta: o.correcta }; })
        };
      })
    };

    if (editando) {
      const q = cuestionarioPorId(materiaActual, unidadActual, editando);
      if (q) Object.assign(q, obj);
      Store.limpiarProgreso(materiaActual, unidadActual, editando);
    } else {
      const nuevo = Object.assign({ id: Store.id() }, obj);
      u.cuestionarios.push(nuevo);
      cuestionarioActual = nuevo.id;
    }
    persistir();
    pintarCuestionarios();
    aviso('Cuestionario guardado.');
  }

  // ---------- PRESENTAR ----------
        function barajar(a) {
    var arr = Array.isArray(a) ? a.slice() : [];
    for (var i = arr.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = arr[i]; arr[i] = arr[j]; arr[j] = t;
    }
    return arr;
  }

function indiceFuente(s, fuente) {
    const idx = [];
    for (let i = 0; i < s.preguntas.length; i++) {
      const real = s.respuestas[i] === s.preguntas[i].correcta;
      const forzada = Boolean(s.forzadas[i]);
      if (fuente === 'forzadas') { if (forzada) idx.push(i); }
      else if (fuente === 'falladas') { if (!real || forzada) idx.push(i); }
    }
    return idx;
  }

  function firmaPregunta(p) {
    return JSON.stringify({
      texto: p && p.texto,
      opciones: ((p && p.opciones) || []).map(function (o) { return { texto: o.texto, correcta: !!o.correcta }; })
    });
  }

  function guardarProgSesion() {
    if (!sesion) return;
    if (cuestionarioActual === null || cuestionarioActual === undefined) return;
    try {
      const prev = Store.cargarProgreso(materiaActual, unidadActual, cuestionarioActual);
      const payload = { sesion: sesion, ts: Date.now() };
      if (prev && Array.isArray(prev.pendientes) && prev.pendientes.length) payload.pendientes = prev.pendientes;
      Store.guardarProgreso(materiaActual, unidadActual, cuestionarioActual, payload);
    } catch (e) {}
  }

  function eliminarPreguntaActual() {
    if (!sesion) return;
    const p = sesion.preguntas[sesion.indice];
    if (!p) return;
    if (!confirm('?Eliminar esta pregunta definitivamente del cuestionario? No se puede deshacer.')) return;

    const firma = p._firma || firmaPregunta(p);
    const misma = function (x) { return (x && x._firma ? x._firma : firmaPregunta(x)) === firma; };
    const q = cuestionarioPorId(materiaActual, unidadActual, cuestionarioActual);
    let borradaBanco = false;
    if (q && Array.isArray(q.preguntas)) {
      const antes = q.preguntas.length;
      q.preguntas = q.preguntas.filter(function (x) { return !misma(x); });
      borradaBanco = q.preguntas.length !== antes;
      if (borradaBanco) persistir();
    }

    const prog = Store.cargarProgreso(materiaActual, unidadActual, cuestionarioActual);
    if (prog && Array.isArray(prog.pendientes)) {
      const antesP = prog.pendientes.length;
      prog.pendientes = prog.pendientes.filter(function (x) { return !misma(x); });
      if (prog.pendientes.length !== antesP) {
        if (prog.pendientes.length) Store.guardarProgreso(materiaActual, unidadActual, cuestionarioActual, { pendientes: prog.pendientes, ts: Date.now() });
        else Store.limpiarProgreso(materiaActual, unidadActual, cuestionarioActual);
      }
    }

    sesion.preguntas.splice(sesion.indice, 1);
    sesion.respuestas.splice(sesion.indice, 1);
    sesion.forzadas.splice(sesion.indice, 1);
    if (sesion.indice >= sesion.preguntas.length) sesion.indice = Math.max(0, sesion.preguntas.length - 1);

    if (!sesion.preguntas.length) {
      Store.limpiarProgreso(materiaActual, unidadActual, cuestionarioActual);
      sesion = null;
      aviso('Pregunta eliminada' + (borradaBanco ? ' del cuestionario.' : '.'));
      $('#panelResultado').classList.add('oculto');
      $('#areaPresentar').classList.remove('oculto');
      pintarCuestionarios();
      return;
    }

    pintarPregunta();
    guardarProgSesion();
    aviso('Pregunta eliminada' + (borradaBanco ? ' del cuestionario.' : ' de esta sesi?n.'));
  }

  function presentar(fuente) {
    try {
      const q = cuestionarioPorId(materiaActual, unidadActual, cuestionarioActual);
      if (!q) return aviso('No se encontr? el cuestionario.', true);
      if (!q.preguntas || !q.preguntas.length) return aviso('Este cuestionario no tiene preguntas.', true);

      if (!fuente || fuente === 'continuar') {
        const prog = Store.cargarProgreso(materiaActual, unidadActual, cuestionarioActual);
        const ses = prog && prog.sesion;
        if (ses && Array.isArray(ses.preguntas) && ses.preguntas.length) {
          const quiereContinuar = (fuente === 'continuar')
            ? true
            : confirm('Hay un progreso guardado de este cuestionario. ?Deseas continuar donde lo dejaste?');
          if (quiereContinuar) {
            sesion = ses;
            if (!Array.isArray(sesion.respuestas) || sesion.respuestas.length !== sesion.preguntas.length) {
              const prev = Array.isArray(sesion.respuestas) ? sesion.respuestas : [];
              sesion.respuestas = sesion.preguntas.map(function (_, i) { return i < prev.length ? prev[i] : null; });
            }
            if (!Array.isArray(sesion.forzadas) || sesion.forzadas.length !== sesion.preguntas.length) {
              const prevF = Array.isArray(sesion.forzadas) ? sesion.forzadas : [];
              sesion.forzadas = sesion.preguntas.map(function (_, i) { return i < prevF.length ? !!prevF[i] : false; });
            }
            if (typeof sesion.indice !== 'number' || sesion.indice < 0 || sesion.indice >= sesion.preguntas.length) sesion.indice = 0;
            modoCambiarCorrecta = false;
            $('#tituloPresentar').textContent = q.titulo;
            $('#panelResultado').classList.add('oculto');
            $('#areaPresentar').classList.remove('oculto');
            pintarPregunta();
            ver('presentar');
            guardarProgSesion();
            return;
          }
          Store.limpiarProgreso(materiaActual, unidadActual, cuestionarioActual);
        } else if (fuente === 'continuar') {
          if (prog && Array.isArray(prog.pendientes) && prog.pendientes.length) {
            fuente = 'pendientes';
          } else {
            aviso('No se encontr? un progreso para continuar. Se iniciar? desde el principio.');
            fuente = undefined;
          }
        } else if (!fuente && prog && Array.isArray(prog.pendientes) && prog.pendientes.length) {
          fuente = 'pendientes';
        }
        if (fuente === 'continuar') fuente = undefined;
      }

      let base;
      if (fuente === 'pendientes') {
        const prog = Store.cargarProgreso(materiaActual, unidadActual, cuestionarioActual);
        if (!prog || !Array.isArray(prog.pendientes) || !prog.pendientes.length) {
          return aviso('No hay preguntas pendientes de repaso.', true);
        }
        base = prog.pendientes;
      } else if (!fuente || fuente === 'todo') {
        base = q.preguntas;
      } else {
        if (!sesion) return;
        const idx = indiceFuente(sesion, fuente);
        if (!idx.length) return aviso('No hay preguntas para repetir con ese criterio.', true);
        base = idx.map(function (i) { return sesion.preguntas[i]; });
      }

      const preguntas = barajar((base || []).filter(Boolean)).map(function (p) {
        const ops = barajar((p.opciones || []).filter(Boolean)).map(function (o) {
          return { texto: o.texto || '', correcta: !!o.correcta };
        });
        let correcta = ops.findIndex(function (o) { return o.correcta; });
        if (correcta < 0 && ops.length) { correcta = 0; ops[0].correcta = true; }
        return {
          texto: p.texto || '',
          opciones: ops,
          correcta: correcta,
          _firma: firmaPregunta({ texto: p.texto || '', opciones: (p.opciones || []) })
        };
      }).filter(function (p) { return p.texto && p.opciones.length; });

      if (!preguntas.length) return aviso('No hay preguntas v?lidas para resolver.', true);

      modoCambiarCorrecta = false;
      sesion = {
        origen: fuente || 'todo',
        preguntas: preguntas,
        indice: 0,
        respuestas: new Array(preguntas.length).fill(null),
        forzadas: new Array(preguntas.length).fill(false)
      };
      $('#tituloPresentar').textContent = q.titulo + (fuente && fuente !== 'todo' ? ' ? repaso' : '');
      $('#panelResultado').classList.add('oculto');
      $('#areaPresentar').classList.remove('oculto');
      pintarPregunta();
      ver('presentar');
      guardarProgSesion();
    } catch (e) {
      console.error('Error al presentar cuestionario:', e);
      aviso('No se pudo abrir el cuestionario: ' + ((e && e.message) || e), true);
    }
  }

  function pintarPregunta() {
    const s = sesion;
    if (!s || !Array.isArray(s.preguntas) || !s.preguntas.length) {
      return aviso('No hay una sesi?n activa para mostrar.', true);
    }
    if (typeof s.indice !== 'number' || s.indice < 0 || s.indice >= s.preguntas.length) s.indice = 0;
    const p = s.preguntas[s.indice];
    if (!p || !Array.isArray(p.opciones)) {
      return aviso('La pregunta actual no es v?lida.', true);
    }
    const elegida = (Array.isArray(s.respuestas) ? s.respuestas[s.indice] : null);
    const forzada = Boolean(Array.isArray(s.forzadas) && s.forzadas[s.indice]);
    $('#contadorPregunta').textContent = 'Pregunta ' + (s.indice + 1) + ' de ' + s.preguntas.length;
    $('#barraRelleno').style.width = ((s.indice + 1) / s.preguntas.length * 100) + '%';

    const ops = p.opciones.map(function (o, i) {
      let cls = 'opcion';
      if (modoCambiarCorrecta) {
        if (i === p.correcta) cls += ' correcta';
      } else if (elegida !== null) {
        cls += ' desactivada';
        if (i === p.correcta) cls += ' correcta';
        else if (i === elegida) cls += ' incorrecta';
      }
      if (!modoCambiarCorrecta && forzada && i === p.correcta) cls += ' forzada';
      const marca = (!modoCambiarCorrecta && elegida !== null) ? (i === p.correcta ? '&#10003; ' : (i === elegida ? '&times; ' : '')) : '';
      return '<button class="' + cls + '" data-i="' + i + '">' + marca + esc(o.texto) + '</button>';
    }).join('');

    $('#panelPregunta').innerHTML =
      '<div class="pregunta-texto">' + esc(p.texto) + '</div>' +
      (modoCambiarCorrecta ? '<p class="nota">Toca la opci?n que debe ser la correcta. Se guardar? en el cuestionario.</p>' : '') +
      '<div class="opciones">' + ops + '</div>';

    $$('#panelPregunta .opcion').forEach(function (b) {
      b.addEventListener('click', function () {
        const i = Number(b.dataset.i);
        if (modoCambiarCorrecta) aplicarCorrecta(i);
        else responder(i);
      });
    });

    const btnForzar = $('#btnForzar');
    if (btnForzar) {
      btnForzar.classList.remove('oculto');
      btnForzar.classList.toggle('activo', forzada);
      btnForzar.textContent = forzada ? 'Quitar forzada' : 'Marcar como incorrecta (forzada)';
    }
    const btnCambiar = $('#btnCambiarCorrecta');
    if (btnCambiar) {
      btnCambiar.disabled = !sesion || !s.preguntas.length;
      btnCambiar.classList.toggle('activo', modoCambiarCorrecta);
      btnCambiar.textContent = modoCambiarCorrecta ? 'Cancelar cambio' : 'Cambiar correcta';
    }
    const btnEliminar = $('#btnEliminarPregunta');
    if (btnEliminar) btnEliminar.disabled = !sesion || !s.preguntas.length;

    $('#btnAnterior').disabled = s.indice === 0;
    const ultima = s.indice === s.preguntas.length - 1;
    $('#btnSiguiente').classList.toggle('oculto', ultima);
    $('#btnTerminar').classList.toggle('oculto', !ultima);
    $('#btnTerminar').disabled = elegida === null;
  }

  function responder(i) {
    sesion.respuestas[sesion.indice] = i;
    pintarPregunta();
    guardarProgSesion();
  }

  function forzarIncorrecta() {
    if (!sesion) return;
    sesion.forzadas[sesion.indice] = !sesion.forzadas[sesion.indice];
    pintarPregunta();
    guardarProgSesion();
  }

  function toggleCambiarCorrecta() {
    if (!sesion) return;
    modoCambiarCorrecta = !modoCambiarCorrecta;
    pintarPregunta();
  }

  function aplicarCorrecta(nuevoIndice) {
    if (!sesion) return;
    const p = sesion.preguntas[sesion.indice];
    if (!p) return;
    if (nuevoIndice === p.correcta) {
      modoCambiarCorrecta = false;
      pintarPregunta();
      return aviso('Esa opci?n ya es la correcta.');
    }
    const opcion = p.opciones[nuevoIndice];
    if (!opcion) return;
    if (!confirm('?Marcar "' + opcion.texto + '" como la respuesta correcta? Se guardar? en el cuestionario.')) return;

    const firmaAnterior = p._firma || firmaPregunta(p);
    const textoCorrecto = opcion.texto;
    let guardadaBanco = false;

    const q = cuestionarioPorId(materiaActual, unidadActual, cuestionarioActual);
    if (q && Array.isArray(q.preguntas)) {
      const objetivo = q.preguntas.find(function (x) { return (x && x._firma ? x._firma : firmaPregunta(x)) === firmaAnterior; });
      if (objetivo && Array.isArray(objetivo.opciones)) {
        const tiene = objetivo.opciones.some(function (o) { return o.texto === textoCorrecto; });
        if (tiene) {
          objetivo.opciones.forEach(function (o) { o.correcta = (o.texto === textoCorrecto); });
          persistir();
          guardadaBanco = true;
        }
      }
    }

    const prog = Store.cargarProgreso(materiaActual, unidadActual, cuestionarioActual);
    if (prog && Array.isArray(prog.pendientes)) {
      let cambioPend = false;
      prog.pendientes.forEach(function (x) {
        if ((x && x._firma ? x._firma : firmaPregunta(x)) === firmaAnterior && Array.isArray(x.opciones)) {
          const tiene = x.opciones.some(function (o) { return o.texto === textoCorrecto; });
          if (tiene) {
            x.opciones.forEach(function (o) { o.correcta = (o.texto === textoCorrecto); });
            cambioPend = true;
          }
        }
      });
      if (cambioPend) {
        Store.guardarProgreso(materiaActual, unidadActual, cuestionarioActual, { pendientes: prog.pendientes, ts: Date.now() });
      }
    }

    p.opciones.forEach(function (o, idx) { o.correcta = (idx === nuevoIndice); });
    p.correcta = nuevoIndice;
    p._firma = firmaPregunta(p);
    modoCambiarCorrecta = false;
    pintarPregunta();
    guardarProgSesion();
    aviso(guardadaBanco ? 'Respuesta correcta actualizada en el cuestionario.' : 'Respuesta correcta actualizada en esta sesi?n.');
  }

  function siguiente() {
    if (sesion.indice === sesion.preguntas.length - 1) return;
    sesion.indice++;
    pintarPregunta();
    guardarProgSesion();
  }

  function anterior() {
    if (sesion.indice === 0) return;
    sesion.indice--;
    pintarPregunta();
    guardarProgSesion();
  }

  function salirPresentar() {
    sesion = null;
    modoCambiarCorrecta = false;
    $('#panelResultado').classList.add('oculto');
    $('#areaPresentar').classList.remove('oculto');
    pintarCuestionarios();
  }

  function abrirMarcadoFalladas() {
    try {
      const q = cuestionarioPorId(materiaActual, unidadActual, cuestionarioActual);
      const m = materiaPorId(materiaActual);
      const u = unidadPorId(materiaActual, unidadActual);
      if (!q) return aviso('No se encontr? el cuestionario.', true);
      if (!q.preguntas || !q.preguntas.length) return aviso('Este cuestionario no tiene preguntas.', true);

      const prog = Store.cargarProgreso(materiaActual, unidadActual, cuestionarioActual);
      const pendientes = (prog && Array.isArray(prog.pendientes)) ? prog.pendientes : [];
      const setFalladas = {};
      pendientes.forEach(function (p) { setFalladas[firmaPregunta(p)] = true; });

      $('#tituloMarcar').textContent = q.titulo;
      $('#metaMarcar').textContent = (m ? m.nombre + ' > ' : '') + (u ? u.nombre + ' ? ' : '') + 'Marca las preguntas que quieres dejar como falladas para repaso.';
      pintarMigas('cuestionarios', m ? m.nombre : undefined, u ? u.nombre : undefined);

      const cont = $('#listaMarcar');
      cont.innerHTML = q.preguntas.map(function (p, i) {
        const marcada = !!setFalladas[firmaPregunta(p)];
        const ops = (p.opciones || []).map(function (o) {
          const cls = 'op-res' + (o.correcta ? ' ok correcta' : '');
          return '<div class="' + cls + '">' + (o.correcta ? '&#10003; ' : '') + esc(o.texto) + '</div>';
        }).join('');
        return '<div class="item-res' + (marcada ? ' forzada' : '') + '" data-i="' + i + '">' +
          '<div class="preg">' + (i + 1) + '. ' + esc(p.texto) + ' ' +
          (marcada ? '<span class="marca err">marcada como fallada</span>' : '<span class="marca ok">no marcada</span>') + '</div>' +
          '<div class="ops-res">' + ops + '</div>' +
          '<div class="fila" style="margin-top:.5rem">' +
          '<button class="sec" data-accion="toggle-fallada" data-i="' + i + '">' + (marcada ? 'Quitar de falladas' : 'Marcar como fallada') + '</button>' +
          '</div></div>';
      }).join('');

      $$('#listaMarcar [data-accion="toggle-fallada"]').forEach(function (b) {
        b.addEventListener('click', function () {
          const i = Number(b.getAttribute('data-i'));
          const item = cont.querySelector('.item-res[data-i="' + i + '"]');
          if (!item) return;
          const ahoraMarcada = item.classList.toggle('forzada');
          b.textContent = ahoraMarcada ? 'Quitar de falladas' : 'Marcar como fallada';
          const marca = item.querySelector('.marca');
          if (marca) {
            marca.className = 'marca ' + (ahoraMarcada ? 'err' : 'ok');
            marca.textContent = ahoraMarcada ? 'marcada como fallada' : 'no marcada';
          }
        });
      });

      ver('marcar');
    } catch (e) {
      console.error('Error al abrir marcado de falladas:', e);
      aviso('No se pudo abrir el marcado: ' + ((e && e.message) || e), true);
    }
  }

  function guardarMarcadasFalladas() {
    try {
      const q = cuestionarioPorId(materiaActual, unidadActual, cuestionarioActual);
      if (!q) return;
      const seleccionadas = [];
      $$('#listaMarcar .item-res').forEach(function (el) {
      if (!el.classList.contains('forzada')) return;
      const i = Number(el.getAttribute('data-i'));
      const p = q.preguntas[i];
      if (p) seleccionadas.push(p);
    });

    const prev = Store.cargarProgreso(materiaActual, unidadActual, cuestionarioActual);
    if (seleccionadas.length) {
      const payload = { pendientes: seleccionadas, ts: Date.now() };
      if (prev && prev.sesion) payload.sesion = prev.sesion;
      Store.guardarProgreso(materiaActual, unidadActual, cuestionarioActual, payload);
      aviso('Guardadas ' + plural(seleccionadas.length, 'pregunta') + ' como falladas para repaso.');
    } else {
      if (prev && prev.sesion) {
        Store.guardarProgreso(materiaActual, unidadActual, cuestionarioActual, { sesion: prev.sesion, ts: Date.now() });
        aviso('No qued? ninguna pregunta marcada como fallada. Se conserv? el progreso en curso.');
      } else {
        Store.limpiarProgreso(materiaActual, unidadActual, cuestionarioActual);
        aviso('No qued? ninguna pregunta marcada como fallada.');
      }
    }
    pintarCuestionarios();
    } catch (e) {
      console.error('Error al guardar marcadas:', e);
      aviso('No se pudieron guardar las marcadas: ' + ((e && e.message) || e), true);
    }
  }

  function renderResultado() {
    const s = sesion;
    if (!s) return;

    let acertadas = 0;
    let repasables = 0;
    let forzadas = 0;
    const items = s.preguntas.map(function (p, i) {
      const r = s.respuestas[i];
      const forzada = Boolean(s.forzadas[i]);
      const real = r === p.correcta;
      const ok = real && !forzada;
      if (ok) acertadas++;
      if (!real || forzada) repasables++;
      if (forzada) forzadas++;
      return { p: p, elegida: r, ok: ok, forzada: forzada, indice: i };
    });

    const pendientes = items.filter(function (it) { return !it.ok; }).map(function (it) { return it.p; });
    if (pendientes.length) {
      Store.guardarProgreso(materiaActual, unidadActual, cuestionarioActual, { pendientes: pendientes, ts: Date.now() });
    } else {
      Store.limpiarProgreso(materiaActual, unidadActual, cuestionarioActual);
    }

    const total = s.preguntas.length;
    const noForzadas = total - forzadas;
    const pctCon = total ? Math.round(acertadas / total * 100) : 0;
    const pctSin = noForzadas > 0 ? Math.round(acertadas / noForzadas * 100) : null;

    $('#areaPresentar').classList.add('oculto');
    const res = $('#panelResultado');
    res.classList.remove('oculto');
    res.innerHTML =
      '<div class="resultado-cab">' +
      '<h2>Resultado</h2>' +
      '<div class="puntajes">' +
      '<div class="puntaje-bloque"><div class="puntaje-etq">Incluyendo forzadas</div><div class="puntaje">' + pctCon + '%</div></div>' +
      '<div class="puntaje-bloque"><div class="puntaje-etq">Sin forzadas</div><div class="puntaje">' + (pctSin === null ? '&mdash;' : pctSin + '%') + '</div></div>' +
      '</div>' +
      '<div class="resumen">' + acertadas + ' acertadas &middot; ' + (total - acertadas) +
      ' erradas &middot; ' + total + ' en total' +
      (forzadas ? ' &middot; ' + forzadas + ' marcadas para repaso' : '') + '</div>' +
      '<div class="fila centro">' +
      '<button class="pri" id="btnRepetirTodo">Repetir todo</button>' +
      (repasables ? '<button class="sec" id="btnRepetirFalladas">Repetir falladas (' + repasables + ')</button>' : '') +
      (forzadas ? '<button class="sec" id="btnRepetirForzadas">Repetir forzadas (' + forzadas + ')</button>' : '') +
      (repasables ? '<button class="sec" id="btnExportarFalladasSesion">Exportar falladas</button>' : '') +
      (acertadas ? '<button class="sec" id="btnExportarCorrectasSesion">Exportar correctas (' + acertadas + ')</button>' : '') +
      '<button class="sec" id="btnReiniciarProgreso">Reiniciar progreso</button>' +
      '<button class="sec" id="btnVolverLista">Volver a cuestionarios</button>' +
      '</div></div>' +
      '<div class="lista-resultado">' + items.map(function (it, i) {
        const ops = it.p.opciones.map(function (o, j) {
          let cls = 'op-res';
          if (j === it.p.correcta) cls += ' ok correcta';
          else if (j === it.elegida) cls += ' err';
          return '<div class="' + cls + '">' + (j === it.p.correcta ? '&#10003; ' : (j === it.elegida ? '&times; ' : '')) + esc(o.texto) + '</div>';
        }).join('');
        return '<div class="item-res' + (it.forzada ? ' forzada' : '') + '">' +
          '<div class="preg">' + (i + 1) + '. ' + esc(it.p.texto) + ' ' +
          (it.ok ? '<span class="marca ok">&#10003;</span>' : '<span class="marca err">&times;</span>') +
          (it.forzada ? ' <span class="marca forzada">forzada</span>' : '') + '</div>' +
          '<div class="ops-res">' + ops + '</div>' +
          '<div class="fila" style="margin-top:.5rem"><button class="sec" data-accion="forzar-res" data-i="' + i + '">' + (it.forzada ? 'Quitar forzada' : 'Marcar como incorrecta (forzada)') + '</button></div>' +
          '</div>';
      }).join('') + '</div>';

    $('#btnRepetirTodo').addEventListener('click', function () { presentar('todo'); });
    if ($('#btnRepetirFalladas')) $('#btnRepetirFalladas').addEventListener('click', function () { presentar('falladas'); });
    if ($('#btnRepetirForzadas')) $('#btnRepetirForzadas').addEventListener('click', function () { presentar('forzadas'); });
    if ($('#btnExportarFalladasSesion')) $('#btnExportarFalladasSesion').addEventListener('click', function () {
      const falladas = items.filter(function (it) { return !it.ok; }).map(function (it) {
        return {
          texto: it.p.texto,
          opciones: it.p.opciones,
          respuestaCorrecta: it.p.opciones[it.p.correcta] ? it.p.opciones[it.p.correcta].texto : '',
          respuestaElegida: (it.elegida !== null && it.p.opciones[it.elegida]) ? it.p.opciones[it.elegida].texto : '(sin responder)',
          forzada: it.forzada
        };
      });
      const q = cuestionarioPorId(materiaActual, unidadActual, cuestionarioActual);
      const m = materiaPorId(materiaActual);
      const u = unidadPorId(materiaActual, unidadActual);
      descargarJson({
        version: 2, tipo: 'falladas', generadoEn: new Date().toISOString(),
        materia: m ? m.nombre : '', unidad: u ? u.nombre : '', cuestionario: q ? q.titulo : '',
        preguntas: falladas
      }, nombreArchivo('falladas-' + (q ? q.titulo : 'cuestionario')));
      aviso('Exportadas ' + plural(falladas.length, 'pregunta') + ' fallada' + (falladas.length === 1 ? '' : 's') + '.');
    });
    if ($('#btnExportarCorrectasSesion')) $('#btnExportarCorrectasSesion').addEventListener('click', function () {
      const correctas = items.filter(function (it) { return it.ok; }).map(function (it) {
        return {
          texto: it.p.texto,
          opciones: it.p.opciones,
          respuestaCorrecta: it.p.opciones[it.p.correcta] ? it.p.opciones[it.p.correcta].texto : '',
          respuestaElegida: (it.elegida !== null && it.p.opciones[it.elegida]) ? it.p.opciones[it.elegida].texto : ''
        };
      });
      const q = cuestionarioPorId(materiaActual, unidadActual, cuestionarioActual);
      const m = materiaPorId(materiaActual);
      const u = unidadPorId(materiaActual, unidadActual);
      descargarJson({
        version: 2, tipo: 'correctas', generadoEn: new Date().toISOString(),
        materia: m ? m.nombre : '', unidad: u ? u.nombre : '', cuestionario: q ? q.titulo : '',
        preguntas: correctas
      }, nombreArchivo('correctas-' + (q ? q.titulo : 'cuestionario')));
      aviso('Exportadas ' + plural(correctas.length, 'pregunta') + ' correcta' + (correctas.length === 1 ? '' : 's') + '.');
    });
    $$('#panelResultado [data-accion="forzar-res"]').forEach(function (b) {
      b.addEventListener('click', function () {
        const i = Number(b.getAttribute('data-i'));
        if (!sesion || !Array.isArray(sesion.forzadas) || i < 0 || i >= sesion.forzadas.length) return;
        sesion.forzadas[i] = !sesion.forzadas[i];
        renderResultado();
      });
    });
    $('#btnReiniciarProgreso').addEventListener('click', function () {
      if (!confirm('?Reiniciar el progreso de este cuestionario? Se borrar?n las preguntas falladas guardadas y el avance.')) return;
      Store.limpiarProgreso(materiaActual, unidadActual, cuestionarioActual);
      salirPresentar();
    });
    $('#btnVolverLista').addEventListener('click', salirPresentar);
  }

  function terminar() {
    modoCambiarCorrecta = false;
    const s = sesion;
    if (!s) return;
    const sinResponder = s.respuestas.filter(function (r) { return r === null; }).length;
    if (sinResponder && !confirm('Quedan ' + plural(sinResponder, 'pregunta') + ' sin responder. ?Ver el resultado?')) return;
    renderResultado();
  }

  function descargarJson(objeto, nombre) {
    const blob = new Blob([JSON.stringify(objeto, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.download = nombre;
    a.href = url;
    a.click();
    URL.revokeObjectURL(url);
  }

  function nombreArchivo(base) {
    const limpio = (base || 'cuestionarios')
      .toLowerCase()
      .replace(/[^a-z0-9\u00e1\u00e9\u00ed\u00f3\u00fa\u00f1]+/gi, '-')
      .replace(/^-+|-+$/g, '') || 'cuestionarios';
    return limpio + '-' + new Date().toISOString().slice(0, 10) + '.json';
  }

  // ---------- IMPORTAR / EXPORTAR ----------
  function exportar() {
    const c = Store.contar(datos);
    descargarJson(datos, nombreArchivo('cuestionarios'));
    aviso('Exportado: ' + plural(c.materias, 'materia') + ', ' + plural(c.cuestionarios, 'cuestionario') + '.');
  }

  function exportarFalladas() {
    const salida = { version: 2, tipo: 'falladas', generadoEn: new Date().toISOString(), materias: [] };
    let total = 0;
    datos.materias.forEach(function (m) {
      const mOut = { nombre: m.nombre, subcarpetas: [] };
      m.subcarpetas.forEach(function (u) {
        const uOut = { nombre: u.nombre, cuestionarios: [] };
        u.cuestionarios.forEach(function (q) {
          const prog = Store.cargarProgreso(m.id, u.id, q.id);
          const pendientes = (prog && Array.isArray(prog.pendientes)) ? prog.pendientes : [];
          if (pendientes.length) {
            uOut.cuestionarios.push({
              titulo: q.titulo,
              pendientes: pendientes.length,
              preguntas: pendientes
            });
            total += pendientes.length;
          }
        });
        if (uOut.cuestionarios.length) mOut.subcarpetas.push(uOut);
      });
      if (mOut.subcarpetas.length) salida.materias.push(mOut);
    });
    if (!total) return aviso('No hay preguntas falladas guardadas.', true);
    descargarJson(salida, nombreArchivo('preguntas-falladas'));
    aviso('Exportadas ' + plural(total, 'pregunta') + ' fallada' + (total === 1 ? '' : 's') + '.');
  }

  function importar(archivo) {
    const lector = new FileReader();
    lector.onload = function () {
      let json;
      try {
        json = JSON.parse(lector.result);
      } catch (e) {
        return aviso('El archivo no es un JSON válido.', true);
      }
      const limpio = Store.normalizar(json);
      if (!limpio) return aviso('El archivo no tiene la estructura de cuestionarios.', true);

      const c = Store.contar(limpio);
      if (!confirm('Se importarán ' + plural(c.materias, 'materia') + ', ' +
        plural(c.subcarpetas, 'subcarpeta') + ' y ' + plural(c.cuestionarios, 'cuestionario') +
        ', y se reemplazarán los datos actuales. ¿Continuar?')) return;

      datos = limpio;
      materiaActual = null;
      unidadActual = null;
      cuestionarioActual = null;
      Store.limpiarTodosProgresos();
      persistir();
      pintarMaterias();
      limpiarBorrador();
      ver('materias');
      aviso('Importado: ' + plural(c.materias, 'materia') + ', ' +
        plural(c.subcarpetas, 'subcarpeta') + ', ' + plural(c.cuestionarios, 'cuestionario') + '.');
    };
    lector.readAsText(archivo);
  }

  // ---------- ARRANQUE ----------
  $('#btnTema').addEventListener('click', toggleTema);
  $('#btnCrearMateria').addEventListener('click', crearMateria);
  $('#inputMateria').addEventListener('keydown', function (e) { if (e.key === 'Enter') crearMateria(); });
  $('#btnVolverMaterias').addEventListener('click', function () {
    materiaActual = null; unidadActual = null; pintarMaterias(); ver('materias');
  });

  $('#btnCrearUnidad').addEventListener('click', function () { crearUnidad(); });
  $('#inputUnidad').addEventListener('keydown', function (e) { if (e.key === 'Enter') crearUnidad(); });
  $('#btnNuevaUnidadRapida').addEventListener('click', function () {
    const m = materiaPorId(materiaActual);
    if (!m) return;
    crearUnidad('Unidad ' + siguienteNumeroUnidad(m));
  });
  $('#btnVolverUnidades').addEventListener('click', function () {
    unidadActual = null; cuestionarioActual = null; pintarUnidades();
  });

  $('#btnNuevoCuestionario').addEventListener('click', nuevoCuestionario);
  $('#btnVolverCuestionarios').addEventListener('click', function () { pintarCuestionarios(); });
  $('#btnParsear').addEventListener('click', pintarPrevia);
  $('#btnGuardar').addEventListener('click', guardarCuestionario);
  $('#btnCancelarEditor').addEventListener('click', function () { limpiarBorrador(); pintarCuestionarios(); });
  $('#btnVolverMarcar').addEventListener('click', pintarCuestionarios);
  $('#btnGuardarMarcadas').addEventListener('click', guardarMarcadasFalladas);
  $('#inputTitulo').addEventListener('input', programarGuardadoBorrador);
  $('#inputPreguntas').addEventListener('input', function () {
    clearTimeout(window.__tPrev);
    window.__tPrev = setTimeout(pintarPrevia, 350);
    programarGuardadoBorrador();
  });
  $('#btnSalirPresentar').addEventListener('click', salirPresentar);
  $('#btnAnterior').addEventListener('click', anterior);
  $('#btnSiguiente').addEventListener('click', siguiente);
  $('#btnForzar').addEventListener('click', forzarIncorrecta);
  $('#btnCambiarCorrecta').addEventListener('click', toggleCambiarCorrecta);
  $('#btnEliminarPregunta').addEventListener('click', eliminarPreguntaActual);
  $('#btnTerminar').addEventListener('click', terminar);
  $('#btnExportar').addEventListener('click', exportar);
  $('#btnExportarFalladas').addEventListener('click', exportarFalladas);
  $('#btnImportar').addEventListener('click', function () { $('#inputImportar').click(); });
  $('#inputImportar').addEventListener('change', function (e) {
    if (e.target.files[0]) importar(e.target.files[0]);
    e.target.value = '';
  });

  window.addEventListener('beforeunload', function () {
    clearTimeout(window.__tDraft);
    if (editorVisible()) guardarBorrador();
  });

  // Recarga los datos desde el almacenamiento (usado por js/sync.js cuando
  // llega una version nueva desde otro dispositivo) y repinta la vista actual.
  window.AppSync = {
    refrescar: function () {
      datos = Store.cargar();
      if (!$('#vista-unidades').classList.contains('oculto')) pintarUnidades();
      else if (!$('#vista-cuestionarios').classList.contains('oculto')) pintarCuestionarios();
      else if (!$('#vista-materias').classList.contains('oculto')) pintarMaterias();
    }
  };

  aplicarTema(datos.tema || 'oscuro');
  limpiarBorrador();
  pintarMaterias();
  ver('materias');
})();