/* ==========================================================================
   Motor 2.0 — prototipo genérico
   Principio: el motor NUNCA conoce el contenido de una lección en concreto.
   Todo lo específico vive en BRAND (tokens de marca) y LESSON (datos).
   Esto es la versión elevada del patrón "cascarón + datos" que ya usan los
   skills de HSC, con cuatro capas nuevas respecto a la generación 1:
     1) Persistencia doble: SCORM 1.2 (compatibilidad con Moodle hoy) +
        un registro de eventos con forma xAPI (listo para un LRS mañana).
     2) Etiquetado de competencia por actividad -> dominio por habilidad,
        no solo una nota 0-100 aislada.
     3) Una rama adaptativa visible y explicada (nunca una caja negra).
     4) Un gancho de retroalimentación generativa con una implementación
        por reglas hoy, reemplazable por una llamada a un LLM mañana sin
        tocar ninguna actividad.
   ========================================================================== */
var Engine2 = (function () {
  "use strict";

  var BRAND, LESSON, SCREENS, ACT_SEQUENCE, cur, STATE, api, RESTORING = false;
  var sessionStart = Date.now();

  /* ---------- 1) Persistencia: SCORM 1.2 + registro con forma xAPI ---------- */
  function findAPI(win) {
    var tries = 0;
    while (win.API == null && win.parent != null && win.parent != win && tries < 10) { win = win.parent; tries++; }
    return win.API || null;
  }
  function lmsGet(key) {
    if (api) { try { return api.LMSGetValue(key); } catch (e) { return ""; } }
    return localStorage.getItem("eng2_" + key) || "";
  }
  function lmsSet(key, val) {
    if (api) { try { api.LMSSetValue(key, val); api.LMSCommit(""); } catch (e) {} }
    else { localStorage.setItem("eng2_" + key, val); }
  }
  function save() {
    try { lmsSet("cmi.core.lesson_location", STATE.loc); lmsSet("cmi.suspend_data", JSON.stringify(STATE)); } catch (e) {}
  }
  function load() {
    var raw = lmsGet("cmi.suspend_data");
    if (!raw) return false;
    try { var parsed = JSON.parse(raw); if (parsed && parsed.events) { STATE = parsed; return true; } } catch (e) {}
    return false;
  }

  /* Un LRS real recibiría esto por POST a /statements (xAPI).
     Aquí no hay LRS: el "envío" es guardar el statement en STATE.events y
     en un log aparte, para poder enseñarlo tal cual en el Panel docente. */
  var XAPI_ENDPOINT = null; // ej: "https://lrs.hsc.edu.co/xapi/statements" — null = modo demo (no hay LRS todavía)
  function sendXAPIStatement(stmt) {
    STATE.events.push(stmt);
    if (XAPI_ENDPOINT) {
      // fetch(XAPI_ENDPOINT, {method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(stmt)});
    }
    save();
  }
  function rec(activityId, verb, result, competency) {
    if (RESTORING) return;
    sendXAPIStatement({
      actor: STATE.studentName || "estudiante (vista previa)",
      verb: verb,                 // "attempted" | "answered" | "completed"
      object: activityId,
      competency: competency || null,
      result: result,             // {success:true/false, response:"..."} o {score:n,max:m}
      timestamp: new Date().toISOString()
    });
    updateGlobalPts();
  }
  function updateGlobalPts() {
    var el = document.getElementById("tbPts");
    if (el) el.textContent = totalPts();
    renderMastery();
  }

  function scormScore() {
    var t = totalPts(), m = maxPts();
    lmsSet("cmi.core.score.raw", String(Math.round((t / m) * 100) || 0));
    lmsSet("cmi.core.score.max", "100");
    lmsSet("cmi.core.score.min", "0");
  }

  /* ---------- 2) Puntaje y dominio por competencia (a partir del registro) ---------- */
  function totalPts() {
    var ids = {}, pts = 0;
    STATE.events.forEach(function (e) {
      if (e.object.indexOf("diag-") === 0) return; /* el diagnóstico nunca califica */
      if (e.verb === "answered" && e.result && e.result.success && !ids[e.object]) { ids[e.object] = true; pts++; }
    });
    return pts;
  }
  function maxPts() { return LESSON.activities.length + (STATE.reinforced ? 1 : 0); }
  function masteryByCompetency() {
    var agg = {};
    LESSON.competencies.forEach(function (c) { agg[c.id] = { correct: 0, total: 0 }; });
    STATE.events.forEach(function (e) {
      if (e.verb !== "answered" || !e.competency || !agg[e.competency]) return;
      agg[e.competency].total++;
      if (e.result && e.result.success) agg[e.competency].correct++;
    });
    return agg;
  }

  /* ---------- 3) Navegación data-driven ---------- */
  function buildSequence() {
    ACT_SEQUENCE = LESSON.activities.map(function (a) { return a.id; });
    if (STATE.reinforced) {
      var idx = ACT_SEQUENCE.indexOf(LESSON.reinforcement.triggerAfter);
      ACT_SEQUENCE.splice(idx + 1, 0, LESSON.reinforcement.id);
    }
    SCREENS = ["diag"].concat(ACT_SEQUENCE, ["summary", "teacher"]);
  }

  function activityById(id) {
    if (id === LESSON.reinforcement.id) return LESSON.reinforcement;
    for (var i = 0; i < LESSON.activities.length; i++) if (LESSON.activities[i].id === id) return LESSON.activities[i];
    return null;
  }

  function go(id) {
    cur = id; STATE.loc = id; save();
    document.querySelectorAll(".screen").forEach(function (s) { s.classList.toggle("active", s.id === "scr-" + id); });
    document.querySelectorAll(".side-item[data-s]").forEach(function (si) {
      si.classList.toggle("active", si.dataset.s === id);
    });
    document.getElementById("area").scrollTop = 0;
    document.getElementById("fbText").textContent = "";
    if (id === "summary") renderSummary();
    if (id === "teacher") renderTeacher();
    updateBar();
    updateGlobalPts();
    closeDrawer();
  }

  function updateBar() {
    var i = SCREENS.indexOf(cur);
    document.getElementById("backBtn").disabled = i <= 0;
    document.getElementById("nextBtn").disabled = i >= SCREENS.length - 1;
  }
  document_ready(function () {
    document.getElementById("backBtn").addEventListener("click", function () { var i = SCREENS.indexOf(cur); if (i > 0) go(SCREENS[i - 1]); });
    document.getElementById("nextBtn").addEventListener("click", function () { var i = SCREENS.indexOf(cur); if (i < SCREENS.length - 1) go(SCREENS[i + 1]); });
  });
  function document_ready(fn) { if (document.readyState !== "loading") fn(); else document.addEventListener("DOMContentLoaded", fn); }

  function closeDrawer() { document.getElementById("sidebar").classList.remove("open"); }
  document_ready(function () {
    document.getElementById("menuBtn").addEventListener("click", function () { document.getElementById("sidebar").classList.toggle("open"); });
  });

  /* ---------- 4) Gancho de retroalimentación: reglas hoy, LLM mañana ---------- */
  /* generateExplanation() es el único punto que una actividad llama para explicar
     un acierto o un error. Hoy usa plantillas por regla (activity.feedback). El día
     que haya presupuesto/infra para generarlo con un modelo, SOLO se reemplaza el
     cuerpo de esta función — ninguna actividad ni pantalla cambia. */
  function generateExplanation(activity, success, extra) {
    // return await callLLM({activity, success, studentAnswer: extra, systemPrompt: "Explica en 1 frase, con el vocabulario exacto de la lección..."});
    var fb = activity.feedback || {};
    var text = success ? (fb.correct || "¡Correcto!") : (fb.wrong || "Intenta de nuevo.");
    if (!success && fb.why) text += " " + fb.why;
    return text;
  }

  /* ---------- 5) Mecánicas genéricas (data-driven) ---------- */
  /* Último evento "answered" con éxito para una actividad, o null.
     Es la base para restaurar el estado VISUAL al reanudar — no solo el
     puntaje — igual que el patrón RESTORERS ya probado en otros motores. */
  function priorSuccess(activityId) {
    for (var i = STATE.events.length - 1; i >= 0; i--) {
      var e = STATE.events[i];
      if (e.object === activityId && e.verb === "answered" && e.result && e.result.success) return e.result.response;
    }
    return null;
  }

  function renderPick(root, activity, onDone) {
    var done = false;
    var h = '<div class="card"><span class="tag-skill">' + competencyLabel(activity.competency) + '</span>' +
      '<p class="instr">' + activity.prompt + '</p><div class="grid" id="opts-' + activity.id + '"></div></div>';
    root.innerHTML = h;
    var wrap = root.querySelector("#opts-" + activity.id);
    activity.options.forEach(function (opt, i) {
      var b = document.createElement("button");
      b.className = "opt"; b.textContent = opt; b.dataset.i = i;
      b.addEventListener("click", function () {
        if (done) return;
        var ok = i === activity.answer;
        b.classList.add(ok ? "correct" : "wrong");
        if (ok) {
          done = true;
          wrap.querySelectorAll(".opt").forEach(function (o) { o.classList.add("locked"); });
          rec(activity.id, "answered", { success: true, response: opt }, activity.competency);
          document.getElementById("fbText").textContent = generateExplanation(activity, true);
          onDone && onDone(true);
        } else {
          rec(activity.id, "attempted", { success: false, response: opt }, activity.competency);
          document.getElementById("fbText").textContent = generateExplanation(activity, false);
          setTimeout(function () { b.classList.remove("wrong"); }, 500);
        }
      });
      wrap.appendChild(b);
    });
    var prior = priorSuccess(activity.id);
    if (prior !== null) {
      done = true;
      wrap.querySelectorAll(".opt").forEach(function (o) {
        o.classList.add("locked");
        if (o.textContent === prior) o.classList.add("correct");
      });
    }
  }

  function renderFill(root, activity, onDone) {
    var done = false;
    root.innerHTML = '<div class="card"><span class="tag-skill">' + competencyLabel(activity.competency) + '</span>' +
      '<p class="instr">' + activity.prompt + '</p><input class="fill" id="in-' + activity.id + '" placeholder="Escribe aquí…"></div>';
    var inp = root.querySelector("#in-" + activity.id);
    function check() {
      if (done) return;
      var val = inp.value.trim().toLowerCase();
      var answers = activity.answers.map(function (a) { return a.toLowerCase(); });
      if (answers.indexOf(val) !== -1) {
        done = true; inp.classList.add("correct"); inp.disabled = true;
        rec(activity.id, "answered", { success: true, response: val }, activity.competency);
        document.getElementById("fbText").textContent = generateExplanation(activity, true);
        onDone && onDone(true);
      } else if (val) {
        inp.classList.add("wrong"); setTimeout(function () { inp.classList.remove("wrong"); }, 500);
        rec(activity.id, "attempted", { success: false, response: val }, activity.competency);
        document.getElementById("fbText").textContent = generateExplanation(activity, false);
      }
    }
    inp.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); check(); } });
    inp.addEventListener("blur", check);
    var prior = priorSuccess(activity.id);
    if (prior !== null) { done = true; inp.value = prior; inp.classList.add("correct"); inp.disabled = true; }
  }

  function renderReorder(root, activity, onDone) {
    var order = activity.items.map(function (_, i) { return i; });
    // orden inicial mezclado de forma determinista (no aleatoria) para que sea reproducible en pruebas
    order = order.slice().reverse();
    var done = false;
    var priorResponse = priorSuccess(activity.id);
    if (priorResponse !== null) { done = true; order = priorResponse.split(">").map(Number); }
    function paint(result) {
      var ul = root.querySelector("#list-" + activity.id);
      ul.innerHTML = order.map(function (origIdx, pos) {
        var cls = result ? (result[pos] ? "ok" : "no") : "";
        var mv = done ? "" : '<span class="mv"><button data-p="' + pos + '" data-d="-1" aria-label="Subir">▲</button><button data-p="' + pos + '" data-d="1" aria-label="Bajar">▼</button></span>';
        return '<li class="reorder-item ' + cls + '"><span>' + (pos + 1) + '. ' + activity.items[origIdx] + '</span>' + mv + "</li>";
      }).join("");
      if (!done) {
        ul.querySelectorAll("button").forEach(function (b) {
          b.addEventListener("click", function () {
            var p = +b.dataset.p, d = +b.dataset.d, np = p + d;
            if (np < 0 || np >= order.length) return;
            var tmp = order[p]; order[p] = order[np]; order[np] = tmp;
            paint();
          });
        });
      }
    }
    root.innerHTML = '<div class="card"><span class="tag-skill">' + competencyLabel(activity.competency) + '</span>' +
      '<p class="instr">' + activity.prompt + '</p><ul class="reorder-list" id="list-' + activity.id + '"></ul>' +
      '<button class="opt" id="check-' + activity.id + '" style="background:var(--navy);color:#fff">Comprobar orden</button></div>';
    paint(done ? order.map(function () { return true; }) : undefined);
    if (done) root.querySelector("#check-" + activity.id).style.display = "none";
    root.querySelector("#check-" + activity.id).addEventListener("click", function () {
      if (done) return;
      var result = order.map(function (origIdx, pos) { return origIdx === pos; });
      var ok = result.every(Boolean);
      done = ok; // si falla, deja reintentar; si acierta, bloquea
      paint(result);
      if (ok) {
        rec(activity.id, "answered", { success: true, response: order.join(">") }, activity.competency);
        document.getElementById("fbText").textContent = generateExplanation(activity, true);
        onDone && onDone(true);
      } else {
        done = false;
        rec(activity.id, "attempted", { success: false, response: order.join(">") }, activity.competency);
        document.getElementById("fbText").textContent = generateExplanation(activity, false);
      }
    });
  }

  /* Narración accesible: hoy es TTS del navegador porque este prototipo no trae
     un archivo de video real; en producción este mismo bloque envuelve un
     <video><track kind="captions" src="...vtt"></video> real — la pista de
     subtítulos/transcripción NUNCA es opcional, es parte del componente. */
  function renderNarrated(root, activity, onDone) {
    var ccOn = true, idx = -1, playing = false;
    root.innerHTML = '<div class="card"><span class="tag-skill">' + competencyLabel(activity.competency) + '</span>' +
      '<p class="instr">' + activity.prompt + '</p>' +
      '<div class="player"><button class="play" id="play-' + activity.id + '" aria-label="Reproducir">▶</button>' +
      '<div class="meta"><b>' + activity.title + '</b><small>Narración con subtítulos (demo con voz del navegador)</small></div>' +
      '<button class="cc-toggle" id="cc-' + activity.id + '" aria-pressed="true">CC: ON</button></div>' +
      '<div class="caption-box" id="cap-' + activity.id + '" aria-live="polite">Pulsa reproducir para empezar.</div>' +
      '<details class="transcript" id="tr-' + activity.id + '" open><summary>Transcripción completa</summary>' +
      activity.lines.map(function (l, i) { return '<p data-i="' + i + '">' + l + "</p>"; }).join("") + "</details>" +
      '<div id="q-' + activity.id + '" style="margin-top:14px"></div></div>';
    var cap = root.querySelector("#cap-" + activity.id);
    var cc = root.querySelector("#cc-" + activity.id);
    cc.addEventListener("click", function () {
      ccOn = !ccOn; cc.textContent = "CC: " + (ccOn ? "ON" : "OFF"); cc.setAttribute("aria-pressed", String(ccOn));
      cap.style.display = ccOn ? "" : "none";
    });
    function highlight(i) {
      root.querySelectorAll(".transcript p").forEach(function (p) { p.classList.toggle("active", +p.dataset.i === i); });
      if (ccOn) cap.textContent = activity.lines[i] || "";
    }
    function speakLine(i) {
      if (i >= activity.lines.length) { playing = false; showQuestion(); return; }
      idx = i; highlight(i);
      var estSecs = Math.max(1.4, activity.lines[i].split(" ").length / 2.6);
      /* Salvaguarda: si no hay voces instaladas (común en navegadores/SO sin TTS, y
         siempre en Chromium headless), speechSynthesis.speak() no dispara error NI
         'onend' — se queda colgado en silencio para siempre. En producción esto
         sería <video><track kind="captions">, que no depende de voces del sistema;
         aquí, con TTS de respaldo, nunca podemos dejar al estudiante esperando una
         narración que no va a sonar. */
      var advanced = false;
      function next() { if (advanced) return; advanced = true; speakLine(i + 1); }
      if (!("speechSynthesis" in window)) { setTimeout(next, estSecs * 1000); return; }
      window.speechSynthesis.cancel();
      setTimeout(function () {
        var u = new SpeechSynthesisUtterance(activity.lines[i]);
        u.lang = "es-ES"; u.rate = 0.98;
        u.onend = next; u.onerror = next;
        window.speechSynthesis.speak(u);
        setTimeout(next, estSecs * 1000 + 2500); // red de seguridad si 'onend' nunca llega
      }, 60);
    }
    root.querySelector("#play-" + activity.id).addEventListener("click", function () {
      if (playing) return; playing = true;
      rec(activity.id, "attempted", { success: null, response: "play" }, activity.competency);
      speakLine(0);
    });
    function showQuestion() {
      var q = activity.question;
      var qroot = root.querySelector("#q-" + activity.id);
      renderPick(qroot, { id: activity.id, competency: activity.competency, prompt: q.prompt, options: q.options, answer: q.answer, feedback: activity.feedback }, onDone);
    }
    if (priorSuccess(activity.id) !== null) {
      cap.textContent = "Ya escuchaste y respondiste esta narración.";
      showQuestion();
    }
  }

  function competencyLabel(id) {
    var c = LESSON.competencies.filter(function (x) { return x.id === id; })[0];
    return c ? c.label : id;
  }

  function renderActivity(activity) {
    var root = document.getElementById("scr-" + activity.id);
    var done = STATE.events.some(function (e) { return e.object === activity.id && e.verb === "answered" && e.result && e.result.success; });
    function markDoneUI() { markSideDone(activity.id); }
    var onDone = function (ok) { if (ok) markDoneUI(); };
    if (activity.type === "pick") renderPick(root, activity, onDone);
    else if (activity.type === "fill") renderFill(root, activity, onDone);
    else if (activity.type === "reorder") renderReorder(root, activity, onDone);
    else if (activity.type === "narrated") renderNarrated(root, activity, onDone);
    if (done) markDoneUI();
  }

  function markSideDone(id) {
    var el = document.querySelector('.side-item[data-s="' + id + '"] .badge');
    if (el) el.textContent = "✓";
  }

  /* ---------- 6) Diagnóstico + rama adaptativa (visible, nunca una caja negra) ---------- */
  function renderDiagnostic() {
    var root = document.getElementById("scr-diag");
    var answered = {};
    var html = '<h2>🧪 Radar inicial</h2><p class="instr">' + LESSON.diagnostic.intro + "</p>";
    LESSON.diagnostic.questions.forEach(function (q, qi) {
      html += '<div class="card" data-qi="' + qi + '"><p><b>' + (qi + 1) + ". " + q.q + "</b></p><div class=\"grid\">" +
        q.opts.map(function (o, oi) { return '<button class="opt" data-qi="' + qi + '" data-oi="' + oi + '">' + o + "</button>"; }).join("") +
        "</div></div>";
    });
    html += '<div class="adaptive-note" id="diagResultNote" style="display:none"></div>';
    root.innerHTML = html;
    root.querySelectorAll(".opt").forEach(function (b) {
      b.addEventListener("click", function () {
        var qi = +b.dataset.qi, oi = +b.dataset.oi;
        if (answered[qi] !== undefined) return;
        answered[qi] = oi;
        var q = LESSON.diagnostic.questions[qi];
        var ok = oi === q.ok;
        b.classList.add(ok ? "correct" : "wrong");
        root.querySelectorAll('.opt[data-qi="' + qi + '"]').forEach(function (x) { x.classList.add("locked"); });
        rec("diag-" + qi, "answered", { success: ok, response: q.opts[oi] }, q.competency);
        if (Object.keys(answered).length === LESSON.diagnostic.questions.length) finishDiagnostic();
      });
    });
  }
  function finishDiagnostic() {
    STATE.diagnosticDone = true;
    var mastery = masteryByCompetency();
    var weak = LESSON.reinforcement.triggerIfBelow;
    var comp = LESSON.reinforcement.watchCompetency;
    var m = mastery[comp];
    var note = document.getElementById("diagResultNote");
    if (m && m.total > 0 && (m.correct / m.total) < weak && !STATE.reinforced) {
      STATE.reinforced = true;
      buildSequence();
      renderNav();
      mountReinforcementScreen();
      note.style.display = "";
      note.innerHTML = "🧭 <b>Ruta ajustada:</b> el radar mostró que conviene reforzar <b>" + competencyLabel(comp) +
        "</b>, así que agregamos una actividad extra de práctica justo después de <i>" + activityTitle(LESSON.reinforcement.triggerAfter) +
        "</i>. Puedes revisarla igual aunque te vaya bien — nunca se salta nada sin avisarte.";
    } else {
      note.style.display = "";
      note.innerHTML = "✅ El radar no encontró vacíos grandes: seguimos con la ruta completa, sin actividades extra.";
    }
    save();
  }
  function activityTitle(id) { var a = activityById(id); return a ? a.title : id; }

  /* ---------- 7) Resumen con dominio por competencia ---------- */
  function renderSummary() {
    var root = document.getElementById("scr-summary");
    var mastery = masteryByCompetency();
    var rows = LESSON.competencies.map(function (c) {
      var m = mastery[c.id] || { correct: 0, total: 0 };
      var pct = m.total ? Math.round((m.correct / m.total) * 100) : 0;
      return "<tr><td>" + c.label + "</td><td>" + m.correct + " / " + m.total + "</td><td>" + pct + "%</td></tr>";
    }).join("");
    root.innerHTML = "<h2>🏁 Resumen y dominio por competencia</h2>" +
      '<p class="instr">Esto es lo que en la Generación 1 solo existía como una nota 0-100 aislada. Aquí cada competencia se puede seguir lección a lección.</p>' +
      '<table class="rep"><tr><th>Competencia</th><th>Aciertos</th><th>Dominio</th></tr>' + rows + "</table>" +
      "<p style=\"margin-top:16px\"><b>Puntaje total:</b> " + totalPts() + " / " + maxPts() + "</p>";
  }

  /* ---------- 8) Panel docente (prototipo): lo que viajaría a un LRS ---------- */
  function renderTeacher() {
    var root = document.getElementById("scr-teacher");
    var evs = STATE.events.slice(-12).reverse();
    root.innerHTML = "<h2>📊 Panel docente (prototipo)</h2>" +
      '<p class="instr">En producción esto lo vería el acudiente/docente fuera del SCORM, alimentado por un LRS real. Aquí se muestra el mismo registro que el motor ya está generando, en forma de sentencias xAPI (actor · verbo · objeto · resultado).</p>' +
      evs.map(function (e) {
        return '<code class="ev">{"actor":"' + e.actor + '","verb":"' + e.verb + '","object":"' + e.object + '","competency":"' + (e.competency || "—") +
          '","result":' + JSON.stringify(e.result) + ',"timestamp":"' + e.timestamp + '"}</code>';
      }).join("") + (evs.length === 0 ? "<p>Todavía no hay eventos registrados.</p>" : "");
  }

  /* ---------- 9) Render de navegación + dominio en el sidebar ---------- */
  function renderNav() {
    var nav = document.getElementById("navActs");
    nav.innerHTML = ACT_SEQUENCE.map(function (id) {
      var a = activityById(id);
      var reinforced = id === LESSON.reinforcement.id;
      return '<button class="side-item' + (reinforced ? "" : "") + '" data-s="' + id + '"><span>' + a.icon + " " + a.title + "</span><span class=\"badge\"></span></button>";
    }).join("");
    nav.querySelectorAll(".side-item").forEach(function (b) { b.addEventListener("click", function () { go(b.dataset.s); }); });
  }
  function renderMastery() {
    var box = document.getElementById("masteryBox");
    var mastery = masteryByCompetency();
    box.innerHTML = "<b style=\"display:block;margin-bottom:6px\">Dominio en vivo</b>" + LESSON.competencies.map(function (c) {
      var m = mastery[c.id] || { correct: 0, total: 0 };
      var pct = m.total ? Math.round((m.correct / m.total) * 100) : 0;
      return '<div class="row"><span>' + c.label + "</span><span>" + pct + "%</span></div><div class=\"bar\"><i style=\"width:" + pct + "%\"></i></div>";
    }).join("");
  }

  /* ---------- 10) Reanudación ---------- */
  function openResumeIfNeeded(had) {
    if (!had || !STATE.loc) return;
    var modal = document.getElementById("resumeModal");
    document.getElementById("resumeTitle").textContent = "Bienvenido de nuevo";
    document.getElementById("resumeBody").innerHTML = "Tienes <b>" + totalPts() + " pts</b> y estabas en <b>" + (activityTitle(STATE.loc) || STATE.loc) + "</b>. ¿Quieres continuar?";
    modal.classList.add("show");
    document.getElementById("resumeContinue").onclick = function () { modal.classList.remove("show"); go(STATE.loc); };
    document.getElementById("resumeRestart").onclick = function () { modal.classList.remove("show"); resetAll(); };
  }
  function resetAll() {
    STATE = { loc: "diag", events: [], diagnosticDone: false, reinforced: false, studentName: STATE.studentName };
    buildSequence(); renderNav(); mountScreens(); save(); go("diag");
  }

  /* Inserta en el DOM solo la pantalla del refuerzo (si ya existe, no hace nada).
     Deliberadamente quirúrgico: NO vuelve a montar las demás pantallas, para no
     perder el estado visual de actividades ya resueltas antes de este punto. */
  function mountReinforcementScreen() {
    var id = LESSON.reinforcement.id;
    if (document.getElementById("scr-" + id)) return;
    var after = document.getElementById("scr-" + LESSON.reinforcement.triggerAfter);
    var section = document.createElement("section");
    section.className = "screen"; section.id = "scr-" + id;
    after.insertAdjacentElement("afterend", section);
    renderActivity(activityById(id));
  }

  /* ---------- 11) Montaje de pantallas (una sección por id, todas en el DOM) ---------- */
  function mountScreens() {
    var area = document.getElementById("area");
    area.innerHTML = '<section class="screen" id="scr-diag"></section>' +
      ACT_SEQUENCE.map(function (id) { return '<section class="screen" id="scr-' + id + '"></section>'; }).join("") +
      '<section class="screen" id="scr-summary"></section><section class="screen" id="scr-teacher"></section>';
    renderDiagnostic();
    ACT_SEQUENCE.forEach(function (id) { renderActivity(activityById(id)); });
  }

  /* ---------- 12) Arranque ---------- */
  function boot(brand, lesson) {
    BRAND = brand; LESSON = lesson;
    document.getElementById("brandMark").textContent = BRAND.mark;
    document.getElementById("brandName").textContent = BRAND.name;
    document.getElementById("brandSub").textContent = BRAND.subtitle;
    document.documentElement.style.setProperty("--navy", BRAND.colors.navy);
    document.documentElement.style.setProperty("--navy2", BRAND.colors.navy2);
    document.documentElement.style.setProperty("--gold", BRAND.colors.gold);

    try { api = findAPI(window); } catch (e) { api = null; }
    if (api) { try { api.LMSInitialize(""); } catch (e) {} }

    var had = load();
    if (!had) STATE = { loc: "diag", events: [], diagnosticDone: false, reinforced: false, studentName: "" };
    if (api) { var nm = lmsGet("cmi.core.student_name"); if (nm) { var p = nm.split(","); STATE.studentName = p.length > 1 ? (p[1].trim() + " " + p[0].trim()) : nm; } }
    document.getElementById("tbUser").textContent = STATE.studentName || "Estudiante (vista previa)";

    buildSequence();
    renderNav();
    mountScreens();

    if (had) {
      RESTORING = true;
      // En este prototipo el estado "vivo" (opciones bloqueadas, orden correcto) se
      // reconstruye leyendo STATE.events al montar cada actividad (ver renderActivity).
      RESTORING = false;
    }
    renderMastery();
    document.querySelectorAll(".side-item[data-s]").forEach(function (b) { if (!b._wired) { b._wired = true; b.addEventListener("click", function () { go(b.dataset.s); }); } });

    go(STATE.loc && SCREENS.indexOf(STATE.loc) !== -1 ? STATE.loc : "diag");
    openResumeIfNeeded(had);

    window.addEventListener("beforeunload", function () {
      save();
      if (api) { try { scormScore(); api.LMSFinish(""); } catch (e) {} }
    });
  }

  return { boot: boot, _debug: function () { return { STATE: STATE, LESSON: LESSON }; } };
})();
