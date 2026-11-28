(function(){

/* ══════════ SCORM 1.2 + PERSISTENCIA (usuario, tiempos, reanudación, nota parcial) ══════════
   Idéntico al motor ya usado en las lecciones HSC. Lo único nuevo: ST.events, un registro
   con forma xAPI (actor/verb/object/competency/result) que viaja EN PARALELO a suspend_data,
   sin reemplazarlo — SCORM sigue siendo lo que habla con Moodle hoy. */
function findAPI(w){var t=0;while(w&&t<10){try{if(w.API)return w.API;}catch(e){}try{if(w.opener&&w.opener.API)return w.opener.API;}catch(e){}w=w.parent;t++;}return null;}
var api=findAPI(window), LS_KEY='hsc_motor2_proto_state';
var RESTORING=false;
var ST={v:1,loc:'s20',a:{},diag:{},test:{},ref:'',tt:0,events:[],reinforced:false};
function lms(k,v){if(!api)return '';try{return v===undefined?api.LMSGetValue(k):api.LMSSetValue(k,v);}catch(e){return '';}}
var commitT=null;function commit(){if(!api)return;clearTimeout(commitT);commitT=setTimeout(function(){try{api.LMSCommit('');}catch(e){}},1500);}
var sessionStart=Date.now(), totalPrev=0;
function parseCMITime(t){if(!t)return 0;var m=String(t).match(/^(\d+):(\d+):(\d+(?:\.\d+)?)$/);return m?(+m[1])*3600+(+m[2])*60+parseFloat(m[3]):0;}
function fmtCMITime(sec){sec=Math.max(0,Math.floor(sec));var h=Math.floor(sec/3600),m=Math.floor(sec%3600/60),s2=sec%60;function p(n){return (n<10?'0':'')+n;}return p(h)+':'+p(m)+':'+p(s2)+'.00';}
function fmtClock(sec){sec=Math.floor(sec);var h=Math.floor(sec/3600),m=Math.floor(sec%3600/60),s2=sec%60;function p(n){return (n<10?'0':'')+n;}return (h?h+':':'')+(h?p(m):m)+':'+p(s2);}
function sessionSec(){return (Date.now()-sessionStart)/1000;}
function tickTime(){var t='⏱ '+fmtClock(totalPrev+sessionSec());document.getElementById('tb-time').textContent=t;var c=document.getElementById('cap-time');if(c)c.textContent=t;}
setInterval(tickTime,1000);
function flushTime(){lms('cmi.core.session_time',fmtCMITime(sessionSec()));if(!api){ST.tt=totalPrev+sessionSec();}}
setInterval(function(){flushTime();save();},60000);
var saveT=null;
function save(){clearTimeout(saveT);saveT=setTimeout(function(){
  var raw=JSON.stringify(ST);
  if(api){lms('cmi.core.lesson_location',ST.loc);lms('cmi.suspend_data',raw.length<4000?raw:JSON.stringify({v:1,loc:ST.loc,a:ST.a,diag:ST.diag,test:ST.test,ref:'',reinforced:ST.reinforced,events:ST.events.slice(-20)}));commit();}
  else{try{localStorage.setItem(LS_KEY,raw);}catch(e){}}
},250);}
function load(){var raw='';if(api){raw=lms('cmi.suspend_data');}else{try{raw=localStorage.getItem(LS_KEY)||'';}catch(e){}}
  if(!raw)return false;try{var o=JSON.parse(raw);if(o&&o.v===1){ST=o;ST.a=ST.a||{};ST.diag=ST.diag||{};ST.test=ST.test||{};ST.events=ST.events||[];return true;}}catch(e){}return false;}
function rec(screen,val,single){if(RESTORING)return;var arr=ST.a[screen]||(ST.a[screen]=[]);if(single){ST.a[screen]=[val];}else if(arr.indexOf(val)===-1)arr.push(val);save();}

/* Un LRS real recibiría esto por POST a /statements (xAPI). Sin LRS todavía: el "envío" es
   guardarlo en ST.events y mostrarlo tal cual en el Panel docente. */
var XAPI_ENDPOINT=null; // ej: 'https://lrs.hsc.edu.co/xapi/statements' — null = modo demo
function xapi(verb,object,competency,result){
  if(RESTORING)return;
  var stmt={actor:studentName||'estudiante (vista previa)',verb:verb,object:object,competency:competency||null,result:result,timestamp:new Date().toISOString()};
  ST.events.push(stmt);
  if(XAPI_ENDPOINT){ /* fetch(XAPI_ENDPOINT,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(stmt)}); */ }
  save();
}
function masteryByCompetency(){
  var agg={};
  COMPETENCIES.forEach(function(c){agg[c.id]={correct:0,total:0};});
  ST.events.forEach(function(e){
    if(e.verb!=='answered'||!e.competency||!agg[e.competency])return;
    agg[e.competency].total++;
    if(e.result&&e.result.success)agg[e.competency].correct++;
  });
  return agg;
}

function scormPartial(){if(!api)return;if(totalPts()===0)return;var m=maxPts();lms('cmi.core.score.raw',String(totalPts()));lms('cmi.core.score.max',String(m));lms('cmi.core.score.min','0');commit();}
function scormScore(r,m){if(!api)return;lms('cmi.core.score.raw',String(r));lms('cmi.core.score.max',String(m));lms('cmi.core.score.min','0');lms('cmi.core.lesson_status',(r/m*100)>=70?'passed':'failed');lms('cmi.core.exit','');commit();}
var studentName='';
if(api){
  api.LMSInitialize('');
  var st=lms('cmi.core.lesson_status');if(st==='not attempted'||st==='')lms('cmi.core.lesson_status','incomplete');
  totalPrev=parseCMITime(lms('cmi.core.total_time'));
  studentName=lms('cmi.core.student_name')||'';
  lms('cmi.core.exit','suspend');
}else{try{var o=JSON.parse(localStorage.getItem(LS_KEY)||'{}');totalPrev=o.tt||0;}catch(e){}}
if(studentName){var parts=studentName.split(',');var shown=(parts.length>1?parts[1].trim()+' '+parts[0].trim():studentName).trim();var u=document.getElementById('tb-user');u.textContent='👤 '+shown;u.title=studentName;u.style.display='';}
tickTime();
window.addEventListener('beforeunload',function(){flushTime();if(api){try{lms('cmi.core.lesson_location',ST.loc);lms('cmi.suspend_data',JSON.stringify(ST));lms('cmi.core.exit','suspend');api.LMSCommit('');api.LMSFinish('');}catch(e){}}else{try{localStorage.setItem(LS_KEY,JSON.stringify(ST));}catch(e){}}});
document.addEventListener('visibilitychange',function(){if(document.visibilityState==='hidden'){flushTime();if(api){try{lms('cmi.suspend_data',JSON.stringify(ST));api.LMSCommit('');}catch(e){}}else{try{localStorage.setItem(LS_KEY,JSON.stringify(ST));}catch(e){}}}});

/* ══════════ SPEECH (bug de Chrome: timeout obligatorio entre cancel y speak) ══════════ */
function speak(text){
  if(RESTORING)return;
  if(!('speechSynthesis' in window))return;
  window.speechSynthesis.cancel();
  setTimeout(function(){var u=new SpeechSynthesisUtterance(text);u.lang='es-ES';u.rate=0.95;window.speechSynthesis.speak(u);},60);
}
document.addEventListener('click',function(e){var b=e.target.closest('.speak');if(b&&b.dataset.say)speak(b.dataset.say);});

/* ══════════ CUERPO CENTRADO DE CADA ACTIVIDAD ══════════ */
(function(){['a1','a2','a3','a4','s20','s21'].forEach(function(id){
  var sc=document.getElementById(id);if(!sc)return;var body=document.createElement('div');body.className='abody';
  var kids=Array.prototype.slice.call(sc.children).filter(function(k){return !k.classList.contains('instr');});
  kids.forEach(function(k){body.appendChild(k);});sc.appendChild(body);
});})();

/* ══════════ COMPETENCIAS (etiqueta nueva en cada actividad — base del dominio) ══════════ */
var COMPETENCIES=[{id:'C1',label:'Idea principal'},{id:'C2',label:'Causa y efecto'},{id:'C3',label:'Argumentar con un ejemplo'}];
var COMP={a1:'C1',r1:'C1',a2:'C3',a3:'C2',a4:'C3'};
var REINFORCE={id:'r1',triggerAfter:'a1',watchCompetency:'C1',triggerIfBelow:0.5};

/* ══════════ Gancho de retroalimentación: reglas hoy, LLM mañana ══════════
   generateExplanation() es el único punto que cualquier actividad llama para explicar
   un acierto o un error. El día que haya presupuesto para generarla con un modelo,
   se reemplaza SOLO el cuerpo de esta función — ninguna actividad cambia. */
var FEEDBACK={
  a1:{ok:'✓ ¡Exacto! Esa frase resume todo el texto.',bad:'✗ Revisa qué frase explica el PARA QUÉ de las demás, no un detalle suelto.'},
  r1:{ok:'✓ ¡Esa es! De nuevo, busca la frase que resume TODO el texto.',bad:'✗ Pista: la idea principal explica para qué están las demás frases.'},
  a2:{ok:'✓ Buen ejemplo: eso es justo lo que hace fuerte un argumento.',bad:'✗ Intenta con una razón concreta y corta, no una opinión general.'},
  a3:{ok:'✓ Esa es la cadena causal completa.',bad:'✗ Revisa cuál paso tiene que pasar primero para que el siguiente ocurra.'},
  a4:{ok:'✓ Así es: el ejemplo concreto fue lo que lo hizo convincente.',bad:'✗ Vuelve a escuchar la última parte del relato.'}
};
function generateExplanation(key,success){
  // return await callLLM({activity:key, success:success, systemPrompt:'Explica en 1 frase, con el vocabulario exacto de la lección...'});
  var fb=FEEDBACK[key]||{};
  return success?(fb.ok||'✓ ¡Correcto!'):(fb.bad||'✗ Intenta de nuevo.');
}

/* ══════════ NAVEGACIÓN (mismo patrón go()/updateBar()/updateActArrows() del motor) ══════════ */
var PARENT_SCREENS=['s20','s21'];
var ACT_SEQUENCE=['a1','a2','a3','a4'];
var ACT_NAMES={a1:'Idea principal',a2:'Completar argumento',a3:'Ordenar secuencia',a4:'Escuchar y responder'};
var screens,titles;
function buildMeta(){
  screens=['s20','s21','s22','s23'].concat(ACT_SEQUENCE).concat(['s25','s26','s27']);
  titles=['🧭 Guía de acompañamiento','💡 Guía de apoyos','📖 Introducción','🧪 Radar inicial'].concat(
    ACT_SEQUENCE.map(function(id,i){return (i+1)+' · '+ACT_NAMES[id];})
  ).concat(['🏁 Resumen y Test','Final Score','📊 Panel docente']);
}
buildMeta();
var cur='s20';
var sideItems=document.querySelectorAll('.side-item');
var actHdr=document.getElementById('act-hdr');
var actDone={};
function markSideDone(id){
  if(ACT_SEQUENCE.indexOf(id)!==-1){
    actDone[id]=true;refreshSideList();
    document.getElementById('actProgress').textContent=Object.keys(actDone).length+'/'+ACT_SEQUENCE.length;
    if(Object.keys(actDone).length>=ACT_SEQUENCE.length)document.getElementById('sideActGroup').classList.add('completed');
    return;
  }
  var el=document.querySelector('.side-item[data-s="'+id+'"]');if(el)el.classList.add('completed');
}
function actArrowsReset(){actDone={};refreshSideList();document.getElementById('actProgress').textContent='0/'+ACT_SEQUENCE.length;document.getElementById('sideActGroup').classList.remove('completed');}

var FB={s20:'Lee esta guía antes de empezar.',s21:'Apoyos de este prototipo.',s22:'¿Listo para empezar?',s23:'Responde las 3 preguntas del radar.',
  a1:'Elige la frase que resume todo el texto.',r1:'Un segundo ejemplo del mismo patrón.',a2:'Escribe un ejemplo corto y concreto.',
  a3:'Usa las flechas para ordenar los pasos.',a4:'Escucha (o lee la transcripción) y responde.',s25:'Responde el test final.',s26:'',s27:''};
function go(id){
  cur=id;if(!RESTORING&&id!=='s26'){ST.loc=id;save();}
  document.body.classList.toggle('parent-view',PARENT_SCREENS.indexOf(id)!==-1);
  setFb(FB[id]||'');
  if(id==='s22'){introIdx=1;introRender();}
  if(id==='s25'){sumIdx=1;sumRender();}
  if(id==='s26')calcScore();
  if(id==='s27')renderTeacherPanel();
  document.querySelectorAll('.side-item .hsc-here').forEach(function(x){x.textContent='Estás aquí';});
  screens.forEach(function(s){var el=document.getElementById(s);if(el)el.classList.toggle('active',s===id);});
  sideItems.forEach(function(si){var isGroup=(si.id==='sideActGroup');var on=isGroup?(ACT_SEQUENCE.indexOf(id)!==-1):(si.dataset.s===id);si.classList.toggle('active',on);if(on)si.setAttribute('aria-current','page');else si.removeAttribute('aria-current');});
  actHdr.innerHTML='<div class="hdr-l"><span class="hdr-sub">🧭 Motor 2.0 · Prototipo</span><div class="hdr-t">'+titles[screens.indexOf(id)]+'</div></div><div class="hdr-r"><span class="cap time" id="cap-time">'+document.getElementById('tb-time').textContent+'</span><span class="cap cap-pts">⭐ <span class="act-pts" id="act-pts">'+totalPts()+' pts</span></span></div>';
  updateActArrows();updateBar();refreshSideList();renderMastery();
  document.getElementById('area').scrollTop=0;document.querySelectorAll('.info-wrap').forEach(function(w){w.scrollTop=0;});
}
function updateActArrows(){
  var wrap=document.getElementById('actArrows');var i=ACT_SEQUENCE.indexOf(cur);
  if(i===-1){wrap.classList.remove('show');return;}
  wrap.classList.add('show');
  document.getElementById('actArrowLeft').classList.toggle('disabled',i===0);
  document.getElementById('actArrowRight').classList.toggle('disabled',i===ACT_SEQUENCE.length-1);
}
document.getElementById('actArrowLeft').addEventListener('click',function(){var i=ACT_SEQUENCE.indexOf(cur);if(i>0)go(ACT_SEQUENCE[i-1]);});
document.getElementById('actArrowRight').addEventListener('click',function(){var i=ACT_SEQUENCE.indexOf(cur);if(i!==-1&&i<ACT_SEQUENCE.length-1)go(ACT_SEQUENCE[i+1]);});
sideItems.forEach(function(si){si.addEventListener('click',function(){go(si.dataset.s==='a1'&&ACT_SEQUENCE.indexOf(cur)!==-1?cur:si.dataset.s);if(document.getElementById('shell').classList.contains('menu-open'))menuOpen(false);});});
function fitSidebar(){
  var sb=document.getElementById('sidebar');
  if(!sb||document.getElementById('shell').classList.contains('collapsed'))return;
  if(window.matchMedia('(max-width:999px)').matches){sb.style.removeProperty('--sc');return;}
  var lo=0,hi=1,ok=0;
  sb.style.setProperty('--sc','1');
  if(sb.scrollHeight<=sb.clientHeight+1){return;}
  for(var i=0;i<12;i++){var mid=(lo+hi)/2;sb.style.setProperty('--sc',mid.toFixed(3));
    if(sb.scrollHeight<=sb.clientHeight+1){ok=mid;lo=mid;}else{hi=mid;}}
  sb.style.setProperty('--sc',ok.toFixed(3));
}
var fitT=null;function scheduleFit(){clearTimeout(fitT);fitT=setTimeout(fitSidebar,60);}
window.addEventListener('resize',scheduleFit);
if(document.fonts&&document.fonts.ready)document.fonts.ready.then(scheduleFit);
scheduleFit();setTimeout(scheduleFit,300);

function refreshSideList(){var n=Object.keys(actDone).length,N=ACT_SEQUENCE.length,p=Math.round(n/N*100);document.getElementById('progText').textContent=n+' de '+N+' actividades';document.getElementById('progBar').style.width=p+'%';document.getElementById('progPct').textContent=p+'%';var w=document.getElementById('progBarWrap');w.setAttribute('aria-valuemax',String(N));w.setAttribute('aria-valuenow',String(n));w.setAttribute('aria-valuetext',n+' de '+N+' actividades, '+p+'%');}
document.addEventListener('keydown',function(e){if((e.key==='Enter'||e.key===' ')&&e.target&&e.target.getAttribute&&e.target.getAttribute('role')==='button'){e.preventDefault();e.target.click();}});
var menuBtn=document.getElementById('menuBtn');
function menuOpen(o){var sh=document.getElementById('shell');sh.classList.toggle('menu-open',o);var cont=document.querySelector('.content');if(cont){if(o)cont.setAttribute('inert','');else cont.removeAttribute('inert');}menuBtn.setAttribute('aria-expanded',o?'true':'false');document.getElementById('sidebar').setAttribute('aria-modal',o?'true':'false');if(o){var f=document.querySelector('.sidebar .side-item[aria-current]')||document.querySelector('.sidebar .side-item');if(f)f.focus();}else{menuBtn.focus();}}
menuBtn.setAttribute('aria-controls','sidebar');menuBtn.setAttribute('aria-expanded','false');
menuBtn.addEventListener('click',function(){menuOpen(!document.getElementById('shell').classList.contains('menu-open'));});
document.getElementById('sideScrim').addEventListener('click',function(){menuOpen(false);});
document.addEventListener('keydown',function(e){if(e.key==='Escape'&&document.getElementById('shell').classList.contains('menu-open'))menuOpen(false);});
document.getElementById('sideToggle').addEventListener('click',function(){var c=document.getElementById('shell').classList.toggle('collapsed');this.setAttribute('aria-expanded',c?'false':'true');var l=c?'Expandir menú':'Contraer menú';this.setAttribute('aria-label',l);this.title=l;if(!c)scheduleFit();sideItems.forEach(function(si){if(c)si.title=si.querySelector('.hsc-label').textContent.trim();else si.removeAttribute('title');});try{localStorage.setItem('hsc_side_collapsed_m2',c?'1':'0');}catch(e){}});
try{if(localStorage.getItem('hsc_side_collapsed_m2')==='1')document.getElementById('sideToggle').click();}catch(e){}
window._goNext=function(id){go(id);};

var scores={idea:0,arg:0,causa:0,narr:0,ref:0,test:0};
var MAX={idea:1,arg:1,causa:1,narr:1,ref:1};
var KEY={a1:'idea',r1:'ref',a2:'arg',a3:'causa',a4:'narr'};
function totalPts(){var t=0;ACT_SEQUENCE.forEach(function(id){if(KEY[id])t+=scores[KEY[id]];});return t+scores.test;}
function maxPts(){var t=0;ACT_SEQUENCE.forEach(function(id){if(KEY[id])t+=MAX[KEY[id]];});return t+TEST_Q.length;}
function updateGlobalPts(){document.getElementById('g-pts').textContent=totalPts()+' pts';var ap=document.getElementById('act-pts');if(ap)ap.textContent=totalPts()+' pts';if(!RESTORING)scormPartial();renderMastery();}
function setFb(t){if(RESTORING)return;document.getElementById('g-fb').textContent=t;}
function setProg(t){document.getElementById('sbar-prog').textContent='';}
function setBtns(html){document.getElementById('sbar-btns').innerHTML=html;}
function nextBtn(id){return '<button class="b b-pri" onclick="window._goNext(\''+id+'\')">Siguiente &#8250;</button>';}
function backBtn(){
  var i=ACT_SEQUENCE.indexOf(cur);
  if(cur==='s22')return '<button class="b b-back" onclick="window._introStep(-1)" '+(introIdx===1?'disabled':'')+'>&#8249; Atrás</button>';
  if(cur==='s23')return '<button class="b b-back" onclick="window._goNext(\'s22\')">&#8249; Atrás</button>';
  if(i!==-1)return i>0?'<button class="b b-back" onclick="window._goNext(\''+ACT_SEQUENCE[i-1]+'\')">&#8249; Atrás</button>':'<button class="b b-back" onclick="window._goNext(\'s23\')">&#8249; Atrás</button>';
  if(cur==='s25')return (sumIdx>1)?'<button class="b b-back" onclick="window._sumStep(-1)">&#8249; Atrás</button>':'<button class="b b-back" onclick="window._goNext(\''+ACT_SEQUENCE[ACT_SEQUENCE.length-1]+'\')">&#8249; Atrás</button>';
  if(cur==='s26')return '<button class="b b-back" onclick="window._goNext(\'s25\')">&#8249; Atrás</button>';
  if(cur==='s27')return '<button class="b b-back" onclick="window._goNext(\'s26\')">&#8249; Atrás</button>';
  return '';
}
function updateBar(){
  var btns='';setProg('');
  var i=ACT_SEQUENCE.indexOf(cur);
  var next=(i!==-1&&i<ACT_SEQUENCE.length-1)?ACT_SEQUENCE[i+1]:'s25';
  if(KEY[cur]){setProg(scores[KEY[cur]]+'/'+MAX[KEY[cur]]);btns=nextBtn(next);}
  else if(cur==='s23'){btns=diagDone?nextBtn(ACT_SEQUENCE[0]):'<button class="b b-pri" disabled>Responde las 3 preguntas</button>';}
  else if(cur==='s25'){setProg(scores.test+'/'+TEST_Q.length);btns=(sumIdx<SUM_N)?'<button class="b b-pri" onclick="window._sumStep(1)">Siguiente &#8250;</button>':'<button class="b b-pri" onclick="window._goScore()">Ver mi puntaje final &#8250;</button>';}
  else if(cur==='s20'||cur==='s21'){document.getElementById('sbar-back').innerHTML='';setBtns('');return;}
  if(cur==='s22')btns=(introIdx<INTRO_N)?'<button class="b b-pri" onclick="window._introStep(1)">Siguiente &#8250;</button>':'<button class="b b-pri" onclick="window._goNext(\'s23\')">Empezar radar &#8250;</button>';
  document.getElementById('sbar-back').innerHTML=backBtn();
  setBtns(btns);
}
window._goScore=function(){calcScore();go('s26');};

function shuffle(a){a=a.slice();for(var i=a.length-1;i>0;i--){var j=Math.floor(Math.random()*(i+1));var t=a[i];a[i]=a[j];a[j]=t;}return a;}
function flash(el,cls){el.classList.add(cls);setTimeout(function(){el.classList.remove(cls);},450);}

/* ══════════ helper genérico de "elige 1 de N" (igual al del motor, +competencia +xapi) ══════════ */
function pick(container,answer,key,max,screenId,opts){
  var done=false;
  container.querySelectorAll(opts||'.opt').forEach(function(o){o.addEventListener('click',function(){if(done)return;
    var ok=(o.dataset.w===answer);
    o.classList.add(ok?'correct':'wrong');
    xapi('answered',screenId,COMP[screenId],{success:ok,response:o.textContent.trim()});
    if(ok){done=true;rec(screenId,container.dataset.rec||answer);container.querySelectorAll(opts||'.opt').forEach(function(x){x.classList.add('locked');});
      scores[key]=Math.min(max,scores[key]+1);setFb(generateExplanation(screenId,true));
      if(scores[key]>=max)markSideDone(screenId);}
    else{setFb(generateExplanation(screenId,false));setTimeout(function(){o.classList.remove('wrong');},450);}
    updateGlobalPts();updateBar();});});
}

/* ══════════ A1 IDEA PRINCIPAL ══════════ */
function a1Build(){
  var g=document.getElementById('a1Grid');g.innerHTML='';
  var c=document.createElement('div');c.className='prep-card';
  c.innerHTML='<div class="sent">"Dormir bien no es un lujo: durante el sueño el cerebro ordena lo aprendido en el día y lo guarda en la memoria de largo plazo." ¿Cuál es la idea principal?</div>'+
    '<div class="prep-opts"><span class="opt" data-w="El cerebro nunca descansa">El cerebro nunca descansa</span><span class="opt" data-w="Dormir ayuda a consolidar lo aprendido">Dormir ayuda a consolidar lo aprendido</span><span class="opt" data-w="Dormir es un lujo">Dormir es un lujo</span></div>';
  g.appendChild(c);
  pick(c,'Dormir ayuda a consolidar lo aprendido','idea',MAX.idea,'a1');
}
a1Build();

/* ══════════ R1 REFUERZO (se monta solo si el radar lo pide) ══════════ */
function r1Build(root){
  root.innerHTML='<div class="instr">🧩 Refuerzo: idea principal — un segundo ejemplo del mismo patrón.</div><div class="abody"><div class="prep-card">'+
    '<div class="sent">"El ajedrez no es solo un juego: enseña a planear varios movimientos antes de actuar." ¿Cuál es la idea principal?</div>'+
    '<div class="prep-opts"><span class="opt" data-w="El ajedrez tiene 64 casillas">El ajedrez tiene 64 casillas</span><span class="opt" data-w="El ajedrez enseña a planear antes de actuar">El ajedrez enseña a planear antes de actuar</span><span class="opt" data-w="El ajedrez es un juego antiguo">El ajedrez es un juego antiguo</span></div>'+
    '</div></div>';
  pick(root.querySelector('.prep-card'),'El ajedrez enseña a planear antes de actuar','ref',MAX.ref,'r1');
}

/* ══════════ A2 COMPLETA EL ARGUMENTO ══════════ */
function a2Build(){
  var g=document.getElementById('a2Grid');g.innerHTML='';
  var c=document.createElement('div');c.className='wcard';
  c.innerHTML='<div style="font-size:19px;font-weight:700;color:var(--navy);max-width:520px;">Completa con un ejemplo real: "Reciclar sí hace una diferencia: por ejemplo, ___."</div><div class="hint">escribe una razón corta, en minúscula</div>';
  var inp=document.createElement('input');inp.className='winput';inp.maxLength=40;inp.placeholder='escribe aquí…';inp.autocomplete='off';
  var ANSWERS=['ahorra agua','reduce la basura','cuida el planeta','protege el ambiente','ahorra energia','ahorra energía'];
  function checkArg(){if(inp.disabled)return;var v=inp.value.trim().toLowerCase();if(!v)return;
    if(v===inp.dataset.lastTry)return;inp.dataset.lastTry=v;
    var ok=ANSWERS.indexOf(v)!==-1;
    xapi('answered','a2',COMP.a2,{success:ok,response:v});
    if(ok){rec('a2',v);inp.classList.add('correct');inp.disabled=true;scores.arg=Math.min(MAX.arg,scores.arg+1);setFb(generateExplanation('a2',true));if(scores.arg>=MAX.arg)markSideDone('a2');}
    else{flash(inp,'wrong');setFb(generateExplanation('a2',false));}
    updateGlobalPts();updateBar();}
  inp.addEventListener('keydown',function(e){if(e.key==='Enter'){e.preventDefault();checkArg();}});
  inp.addEventListener('blur',checkArg);
  c.appendChild(inp);g.appendChild(c);
}
a2Build();

/* ══════════ A3 ORDENA LA SECUENCIA CAUSAL (reordenar con botones ▲▼, sin arrastre) ══════════ */
var A3_ITEMS=['Llueve varios días seguidos sobre la cuenca del río','El nivel del río sube por encima de lo normal','El agua se desborda sobre los terrenos cercanos','Las zonas bajas quedan inundadas'];
function a3Build(forcedOrder){
  var card=document.getElementById('a3Card');
  var order=forcedOrder||A3_ITEMS.map(function(_,i){return i;}).reverse();
  var done=!!forcedOrder;
  function paint(result){
    var h=order.map(function(origIdx,pos){
      var cls=result?(result[pos]?'ok':'no'):'';
      var mv=done?'':'<span style="margin-left:auto;display:flex;gap:4px;"><button class="b b-sec" data-p="'+pos+'" data-d="-1" aria-label="Subir" style="min-width:34px;padding:6px 10px;">▲</button><button class="b b-sec" data-p="'+pos+'" data-d="1" aria-label="Bajar" style="min-width:34px;padding:6px 10px;">▼</button></span>';
      return '<div class="reorder-row '+cls+'"><p class="sent">'+(pos+1)+'. '+A3_ITEMS[origIdx]+'</p>'+mv+'</div>';
    }).join('');
    card.innerHTML=h+(done?'':'<button class="b b-pri" id="a3Check">Comprobar orden</button>');
    if(!done){
      card.querySelectorAll('button[data-p]').forEach(function(b){b.addEventListener('click',function(){
        var p=+b.dataset.p,d=+b.dataset.d,np=p+d;if(np<0||np>=order.length)return;
        var tmp=order[p];order[p]=order[np];order[np]=tmp;paint();
      });});
      card.querySelector('#a3Check').addEventListener('click',function(){
        if(done)return;
        var result=order.map(function(origIdx,pos){return origIdx===pos;});
        var ok=result.every(Boolean);
        xapi('answered','a3',COMP.a3,{success:ok,response:order.join('>')});
        if(ok){done=true;rec('a3',order.join('>'));scores.causa=Math.min(MAX.causa,scores.causa+1);setFb(generateExplanation('a3',true));if(scores.causa>=MAX.causa)markSideDone('a3');paint(result);}
        else{setFb(generateExplanation('a3',false));paint(result);}
        updateGlobalPts();updateBar();
      });
    }
  }
  paint(done?order.map(function(){return true;}):undefined);
}
a3Build();

/* ══════════ A4 ESCUCHA Y RESPONDE (narración + subtítulos sincronizados + transcripción) ══════════
   Aquí no hay un archivo de video: la narración es texto-a-voz del navegador. En producción
   este mismo bloque envuelve un <video><track kind="captions">; lo que NO cambia es que la
   transcripción vive en el HTML desde el primer render, nunca como opción secundaria. */
var A4_LINES=[
  'Camila quería convencer a sus papás de adoptar un perro.',
  'En vez de solo pedirlo, escribió tres razones con ejemplos.',
  'Dijo: un perro ayuda a hacer ejercicio, como le pasó a su primo que empezó a caminar todos los días.',
  'Sus papás dijeron que sí, porque el argumento tenía una razón concreta, no solo un deseo.'
];
function a4Build(){
  var card=document.getElementById('a4Card');
  card.innerHTML='<div class="bubble">🎧 Narración del relato — con subtítulos y transcripción siempre disponibles.</div>'+
    '<div class="cc-row"><button class="b b-pri" id="a4Play">▶ Reproducir</button><button class="b b-sec" id="a4Cc" aria-pressed="true">CC: ON</button></div>'+
    '<div class="caption-box" id="a4Cap" aria-live="polite">Pulsa reproducir para empezar.</div>'+
    '<details class="transcript" open><summary>Transcripción completa</summary>'+A4_LINES.map(function(l,i){return '<p data-i="'+i+'">'+l+'</p>';}).join('')+'</details>'+
    '<div id="a4Q" style="margin-top:14px;"></div>';
  var cap=card.querySelector('#a4Cap'),ccOn=true,playing=false;
  card.querySelector('#a4Cc').addEventListener('click',function(){ccOn=!ccOn;this.textContent='CC: '+(ccOn?'ON':'OFF');this.setAttribute('aria-pressed',String(ccOn));cap.style.display=ccOn?'':'none';});
  function highlight(i){card.querySelectorAll('.transcript p').forEach(function(p){p.classList.toggle('active',+p.dataset.i===i);});if(ccOn)cap.textContent=A4_LINES[i]||'';}
  function speakLine(i){
    if(i>=A4_LINES.length){playing=false;showA4Question();return;}
    highlight(i);
    var estSecs=Math.max(1.4,A4_LINES[i].split(' ').length/2.6);
    /* Salvaguarda: sin voces instaladas (pasa siempre en Chromium headless, y puede pasar en
       un dispositivo real) speechSynthesis.speak() no dispara error NI 'onend' — se queda
       colgado en silencio para siempre. Nunca podemos dejar al estudiante esperando. */
    var advanced=false;function next(){if(advanced)return;advanced=true;speakLine(i+1);}
    if(!('speechSynthesis' in window)){setTimeout(next,estSecs*1000);return;}
    window.speechSynthesis.cancel();
    setTimeout(function(){var u=new SpeechSynthesisUtterance(A4_LINES[i]);u.lang='es-ES';u.rate=0.98;u.onend=next;u.onerror=next;window.speechSynthesis.speak(u);setTimeout(next,estSecs*1000+2500);},60);
  }
  card.querySelector('#a4Play').addEventListener('click',function(){if(playing)return;playing=true;speakLine(0);});
  function showA4Question(){
    var qroot=card.querySelector('#a4Q');
    qroot.innerHTML='<div class="prep-card"><div class="sent">¿Por qué funcionó el argumento de Camila?</div><div class="prep-opts">'+
      '<span class="opt" data-w="Porque insistió mucho">Porque insistió mucho</span>'+
      '<span class="opt" data-w="Porque usó una razón con un ejemplo real">Porque usó una razón con un ejemplo real</span>'+
      '<span class="opt" data-w="Porque sus papás querían un perro">Porque sus papás querían un perro</span></div></div>';
    pick(qroot.querySelector('.prep-card'),'Porque usó una razón con un ejemplo real','narr',MAX.narr,'a4');
  }
  if(ST.a.a4&&ST.a.a4.length){cap.textContent='Ya escuchaste y respondiste esta narración.';showA4Question();}
}
a4Build();

/* ══════════ S23 RADAR INICIAL (diagnóstico adaptativo, visible y explicado) ══════════ */
var DIAG_Q=[
  {q:'"Los recreos activos ayudan a concentrarse mejor en clase, porque el cuerpo libera energía antes de volver a sentarse." ¿Cuál es la idea principal?',
   opts:['Los recreos deben durar una hora','El recreo activo mejora la concentración','El cuerpo necesita energía'],ok:1,competency:'C1'},
  {q:'Si una planta no recibe luz durante varios días, ¿cuál es el efecto más probable?',
   opts:['Crece más rápido','Sus hojas pierden color','No le pasa nada'],ok:1,competency:'C2'},
  {q:'¿Cuál de estas frases usa un ejemplo para defender una idea?',
   opts:['Creo que leer es importante.','Leer es importante: mi abuela leyó toda su vida y a los 80 años recuerda todo con claridad.','A algunas personas les gusta leer.'],ok:1,competency:'C3'}
];
var diagDone=false,diagAnswered={};
function diagBuild(){
  var root=document.getElementById('diagRoot');
  var h='<p style="max-width:640px">Tres preguntas rápidas, sin calificar, para ajustar tu ruta antes de empezar.</p>';
  DIAG_Q.forEach(function(d,qi){
    h+='<div class="prep-card" data-qi="'+qi+'"><div class="sent">'+(qi+1)+'. '+d.q+'</div><div class="prep-opts">'+
      d.opts.map(function(o,oi){return '<span class="opt" data-qi="'+qi+'" data-oi="'+oi+'">'+o+'</span>';}).join('')+'</div></div>';
  });
  h+='<div class="adaptive-note" id="diagNote" style="display:none"></div>';
  root.innerHTML=h;
  root.querySelectorAll('.opt').forEach(function(o){o.addEventListener('click',function(){
    var qi=+o.dataset.qi,oi=+o.dataset.oi;
    if(diagAnswered[qi]!==undefined)return;diagAnswered[qi]=oi;
    var d=DIAG_Q[qi],ok=(oi===d.ok);
    o.classList.add(ok?'correct':'wrong');
    root.querySelectorAll('.opt[data-qi="'+qi+'"]').forEach(function(x){x.classList.add('locked');});
    xapi('answered','diag-'+qi,d.competency,{success:ok,response:d.opts[oi]});
    if(Object.keys(diagAnswered).length===DIAG_Q.length)finishDiag();
  });});
}
function finishDiag(){
  diagDone=true;
  var mastery=masteryByCompetency();
  var m=mastery[REINFORCE.watchCompetency];
  var note=document.getElementById('diagNote');
  note.style.display='';
  if(m&&m.total>0&&(m.correct/m.total)<REINFORCE.triggerIfBelow&&!ST.reinforced){
    ST.reinforced=true;
    ACT_SEQUENCE.splice(ACT_SEQUENCE.indexOf(REINFORCE.triggerAfter)+1,0,REINFORCE.id);
    ACT_NAMES[REINFORCE.id]='Refuerzo: idea principal';
    buildMeta();mountReinforcementScreen();
    document.getElementById('actProgress').textContent='0/'+ACT_SEQUENCE.length;
    document.getElementById('progBarWrap').setAttribute('aria-valuemax',String(ACT_SEQUENCE.length));
    note.innerHTML='🧭 <b>Ruta ajustada:</b> el radar mostró que conviene reforzar <b>'+competencyLabel(REINFORCE.watchCompetency)+
      '</b>, así que agregamos una actividad extra justo después de <i>'+ACT_NAMES[REINFORCE.triggerAfter]+'</i>. Puedes revisarla igual aunque te vaya bien — nunca se salta nada sin avisarte.';
  }else{
    note.innerHTML='✅ El radar no encontró vacíos grandes: seguimos con la ruta completa, sin actividades extra.';
  }
  updateBar();save();
}
function competencyLabel(id){var c=COMPETENCIES.filter(function(x){return x.id===id;})[0];return c?c.label:id;}
function mountReinforcementScreen(){
  if(document.getElementById('r1'))return;
  var after=document.getElementById(REINFORCE.triggerAfter);
  var section=document.createElement('div');section.className='screen';section.id='r1';
  after.insertAdjacentElement('afterend',section);
  r1Build(section);
}
diagBuild();

/* ══════════ DOMINIO POR COMPETENCIA EN VIVO (sidebar) ══════════ */
function renderMastery(){
  var box=document.getElementById('masteryBox');if(!box)return;
  var mastery=masteryByCompetency();
  box.innerHTML='<div class="mt">Dominio en vivo</div>'+COMPETENCIES.map(function(c){
    var m=mastery[c.id]||{correct:0,total:0};var pct=m.total?Math.round(m.correct/m.total*100):0;
    return '<div class="mastery-row"><span>'+c.label+'</span><span>'+pct+'%</span></div><div class="mastery-bar"><i style="width:'+pct+'%"></i></div>';
  }).join('');
}

/* ══════════ S27 PANEL DOCENTE (prototipo): lo que viajaría a un LRS ══════════ */
function renderTeacherPanel(){
  var root=document.getElementById('evLog');
  var evs=ST.events.slice(-12).reverse();
  root.innerHTML=evs.map(function(e){
    return '<code>{"actor":"'+e.actor+'","verb":"'+e.verb+'","object":"'+e.object+'","competency":"'+(e.competency||'—')+'","result":'+JSON.stringify(e.result)+',"timestamp":"'+e.timestamp+'"}</code>';
  }).join('')+(evs.length===0?'<p>Todavía no hay eventos registrados.</p>':'');
}

/* ══════════ S25 RESUMEN: carrusel ══════════ */
var sumIdx=1,SUM_N=document.querySelectorAll('.sum-slide').length;
function sumRender(){
  document.getElementById('sumTrack').style.transform='translateX(-'+((sumIdx-1)*100)+'%)';
  var dots=document.getElementById('sumDots');
  if(!dots.children.length){for(var k=1;k<=SUM_N;k++){var d=document.createElement('div');d.className='intro-dot';d.dataset.i=k;d.title=document.querySelectorAll('.sum-slide')[k-1].dataset.t;d.addEventListener('click',function(){sumIdx=+this.dataset.i;sumRender();updateBar();});dots.appendChild(d);}}
  dots.querySelectorAll('.intro-dot').forEach(function(d,i){d.classList.toggle('active',(i+1)===sumIdx);});
  document.querySelectorAll('.sum-slide').forEach(function(s){s.scrollTop=0;});
}
window._sumStep=function(dir){sumIdx=Math.max(1,Math.min(SUM_N,sumIdx+dir));sumRender();updateBar();};

/* ══════════ TEST FINAL (sub-carrusel) ══════════ */
var TEST_Q=[
 {q:'¿Qué palabra resume TODO el texto, no solo una parte?',o:['la idea principal','un detalle suelto'],ok:0},
 {q:'Si no llueve varios días seguidos, ¿qué NO pasaría?',o:['el río se desborda','el río baja de nivel'],ok:0},
 {q:'Un buen argumento se apoya en...',o:['una opinión general','un ejemplo concreto'],ok:1}
];
var testAnswered={},testCorrect={},testIdx=1,TEST_N=TEST_Q.length;
function testBuild(){
  var track=document.getElementById('testTrack'),h='';
  TEST_Q.forEach(function(item,qi){
    h+='<div class="test-slide" data-qi="'+qi+'"><div class="test-q"><div class="qt">'+(qi+1)+'. '+item.q+'</div>';
    item.o.forEach(function(opt,oi){h+='<button type="button" class="test-opt" data-qi="'+qi+'" data-oi="'+oi+'"><span>'+opt+'</span></button>';});
    h+='</div></div>';
  });
  track.innerHTML=h;
  track.querySelectorAll('.test-opt').forEach(function(btn){btn.addEventListener('click',function(){var qi=btn.dataset.qi;if(testAnswered[qi]!==undefined)return;var oi=parseInt(btn.dataset.oi,10),item=TEST_Q[qi],group=track.querySelectorAll('.test-opt[data-qi="'+qi+'"]');testAnswered[qi]=true;
    ST.test[qi]=oi;save();var ok=(oi===item.ok);xapi('answered','test-'+qi,null,{success:ok,response:item.o[oi]});
    if(ok){btn.classList.add('correct');testCorrect[qi]=true;setFb('✓ ¡Correcto!');}else{btn.classList.add('wrong');group[item.ok].classList.add('correct');setFb('✗ La respuesta correcta está resaltada.');}
    scores.test=Object.keys(testCorrect).length;if(Object.keys(testAnswered).length>=TEST_Q.length)markSideDone('s25');updateGlobalPts();updateBar();
    if(!RESTORING)setTimeout(function(){if(testIdx<TEST_N)window._testStep(1);},700);});});
  testRender();
}
function testRender(){
  document.getElementById('testTrack').style.transform='translateX(-'+((testIdx-1)*100)+'%)';
  var slide=document.querySelector('.sum-slide.sum-test');if(slide)slide.scrollTop=0;
  var dots=document.getElementById('testDots');dots.innerHTML='';
  for(var k=1;k<=TEST_N;k++){var d=document.createElement('div');d.className='intro-dot'+(k===testIdx?' active':'');d.addEventListener('click',(function(k){return function(){testIdx=k;testRender();};})(k));dots.appendChild(d);}
  document.getElementById('testPrev').disabled=(testIdx===1);
  document.getElementById('testNext').disabled=(testIdx===TEST_N);
}
window._testStep=function(d){testIdx=Math.max(1,Math.min(TEST_N,testIdx+d));testRender();};
document.getElementById('testPrev').addEventListener('click',function(){window._testStep(-1);});
document.getElementById('testNext').addEventListener('click',function(){window._testStep(1);});
testBuild();
function testReset(){testAnswered={};testCorrect={};scores.test=0;testIdx=1;testBuild();}

/* ══════════ INTRODUCCIÓN: carrusel ══════════ */
var introIdx=1,INTRO_N=document.querySelectorAll('.intro-slide').length;
function introRender(){
  document.querySelectorAll('.intro-slide').forEach(function(s){s.classList.toggle('active',+s.dataset.i===introIdx);});
  document.querySelectorAll('#introDots .intro-dot').forEach(function(d){d.classList.toggle('active',+d.dataset.i===introIdx);});
}
window._introStep=function(dir){introIdx=Math.max(1,Math.min(INTRO_N,introIdx+dir));introRender();updateBar();};
document.getElementById('introBack').addEventListener('click',function(){window._introStep(-1);});
document.getElementById('introNext').addEventListener('click',function(){window._introStep(1);});

/* ══════════ REANUDACIÓN: reconstruye la UI reproduciendo las acciones guardadas ══════════ */
function q(sel,root){return (root||document).querySelector(sel);}
function clickAll(list,fn){(list||[]).forEach(fn);}
var RESTORERS={
  a1:function(v){var o=q('#a1Grid .opt[data-w="'+v+'"]');if(o)o.click();},
  r1:function(v){var o=q('#r1 .opt[data-w="'+v+'"]');if(o)o.click();},
  a2:function(v){var i=q('#a2Grid input.winput');if(i){i.value=v;i.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter'}));}},
  a3:function(v){a3Build(v.split('>').map(Number));scores.causa=MAX.causa;markSideDone('a3');}
  /* a4 no usa este mapa: su restauración (pregunta embebida, sin repetir la narración)
     se resuelve directo dentro de restoreState(), ver más abajo. */
};
function restoreState(){
  RESTORING=true;
  try{
    if(ST.reinforced){
      ACT_SEQUENCE=['a1',REINFORCE.id,'a2','a3','a4'];ACT_NAMES[REINFORCE.id]='Refuerzo: idea principal';buildMeta();mountReinforcementScreen();
    }
    Object.keys(ST.a).forEach(function(sc){
      if(sc==='a4'){ // la pregunta embebida se restaura directo, sin reproducir la narración
        var card=document.getElementById('a4Card');
        if(card){card.querySelector('#a4Cap').textContent='Ya escuchaste y respondiste esta narración.';
          var qroot=card.querySelector('#a4Q');
          qroot.innerHTML='<div class="prep-card"><div class="sent">¿Por qué funcionó el argumento de Camila?</div><div class="prep-opts">'+
            '<span class="opt" data-w="Porque insistió mucho">Porque insistió mucho</span>'+
            '<span class="opt" data-w="Porque usó una razón con un ejemplo real">Porque usó una razón con un ejemplo real</span>'+
            '<span class="opt" data-w="Porque sus papás querían un perro">Porque sus papás querían un perro</span></div></div>';
          var opt=qroot.querySelector('.opt[data-w="Porque usó una razón con un ejemplo real"]');
          if(opt){opt.classList.add('correct','locked');qroot.querySelectorAll('.opt').forEach(function(x){x.classList.add('locked');});scores.narr=MAX.narr;}
        }
        return;
      }
      if(RESTORERS[sc])clickAll(ST.a[sc],RESTORERS[sc]);
    });
    Object.keys(ST.diag||{}).forEach(function(k){}); // el radar no restaura su estado visual (brecha conocida, ver README)
    if(Object.keys(ST.a).some(function(k){return k.indexOf('diag')===0;})||ST.events.some(function(e){return String(e.object).indexOf('diag-')===0;}))diagDone=true;
    Object.keys(ST.test||{}).forEach(function(qi){var b=q('.test-opt[data-qi="'+qi+'"][data-oi="'+ST.test[qi]+'"]');if(b)b.click();});
    if(document.getElementById('reflexBox'))document.getElementById('reflexBox').value=ST.ref||'';
  }catch(e){}
  RESTORING=false;
  updateGlobalPts();
}
function firstName(){return studentName?studentName.split(',').slice(-1)[0].trim().split(' ')[0]:'';}
(function(){
  var had=load();
  var m=document.getElementById('resumeModal');
  if(!had){
    var fn=firstName();
    document.getElementById('rm-title').textContent=(fn?'¡Hola, '+fn+'!':'¡Hola, explorador!');
    document.getElementById('rm-text').innerHTML='Bienvenido al <b>prototipo del Motor 2.0</b>. Vamos a practicar idea principal, causa y efecto, y argumentar con un ejemplo. 🧠';
    document.getElementById('rm-restart').style.display='none';
    document.getElementById('rm-go').textContent='▶ Empezar';
    m.classList.add('show');
    document.getElementById('rm-go').onclick=function(){m.classList.remove('show');};
    return;
  }
  var doneCount=Object.keys(ST.a).filter(function(k){return ACT_SEQUENCE.indexOf(k)!==-1;}).length;
  restoreState();
  var loc=(screens.indexOf(ST.loc)!==-1&&ST.loc!=='s26')?ST.loc:'s20';
  var where=ACT_SEQUENCE.indexOf(loc)!==-1?('actividad '+(ACT_SEQUENCE.indexOf(loc)+1)+' · '+ACT_NAMES[loc]):(titles[screens.indexOf(loc)]||'');
  document.getElementById('rm-restart').style.display='';
  if(PARENT_SCREENS.indexOf(loc)!==-1){
    document.getElementById('rm-title').textContent='Bienvenido de nuevo'+(studentName?', '+firstName():'')+'.';
    document.getElementById('rm-text').innerHTML='Te quedaste en <b>'+where+'</b>.'+(doneCount>0?'<br>Actividades: <b>'+doneCount+' de '+ACT_SEQUENCE.length+'</b>.':'')+'<br>¿Quieres continuar?';
    document.getElementById('rm-go').textContent='▶ Continuar';
    document.getElementById('rm-restart').textContent='↺ Empezar de nuevo';
  }else{
    document.getElementById('rm-title').textContent='Bienvenido de nuevo'+(studentName?', '+firstName():'')+'!';
    document.getElementById('rm-text').innerHTML='Tienes <b>'+totalPts()+' pts</b> y estabas en <b>'+where+'</b>.<br>¿Quieres continuar?';
    document.getElementById('rm-go').textContent='▶ Continuar';
    document.getElementById('rm-restart').textContent='↺ Empezar de nuevo';
  }
  m.classList.add('show');
  document.getElementById('rm-go').onclick=function(){m.classList.remove('show');go(loc);};
  document.getElementById('rm-restart').onclick=function(){m.classList.remove('show');document.getElementById('sc-retry').click();};
})();

/* ══════════ SCORE ══════════ */
function calcScore(){
  var rows=ACT_SEQUENCE.filter(function(id){return KEY[id];}).map(function(id){return {n:(ACT_SEQUENCE.indexOf(id)+1)+' · '+ACT_NAMES[id],k:KEY[id]};});
  var raw=0,max=0;rows.forEach(function(r){raw+=scores[r.k];max+=MAX[r.k];});raw+=scores.test;max+=TEST_Q.length;
  var pct=Math.round(raw/max*100);scormScore(raw,max);
  document.getElementById('sc-e').textContent=pct>=90?'🏆':pct>=70?'⭐':pct>=50?'👍':'💪';
  document.getElementById('sc-t').textContent=(pct>=90?'¡Excelente!':pct>=70?'¡Buen trabajo!':pct>=50?'Buen esfuerzo':'Sigue practicando')+' · '+raw+'/'+max+' ('+pct+'%)';
  var tb=document.getElementById('sc-tb');tb.innerHTML='';
  rows.forEach(function(r){tb.innerHTML+='<tr><td>'+r.n+'</td><td class="right">'+scores[r.k]+' / '+MAX[r.k]+'</td></tr>';});
  tb.innerHTML+='<tr><td>Test final</td><td class="right">'+scores.test+' / '+TEST_Q.length+'</td></tr>';
}
document.getElementById('sc-retry').onclick=function(){
  for(var k in scores)scores[k]=0;
  ACT_SEQUENCE=['a1','a2','a3','a4'];buildMeta();
  var r1el=document.getElementById('r1');if(r1el)r1el.remove();
  ST={v:1,loc:'s20',a:{},diag:{},test:{},ref:'',tt:0,events:[],reinforced:false};
  if(document.getElementById('reflexBox'))document.getElementById('reflexBox').value='';
  sessionStart=Date.now();totalPrev=0;tickTime();
  if(!api){try{localStorage.setItem(LS_KEY,JSON.stringify(ST));}catch(e){}}else{lms('cmi.suspend_data',JSON.stringify(ST));lms('cmi.core.lesson_location','s20');lms('cmi.core.lesson_status','incomplete');commit();}
  diagDone=false;diagAnswered={};diagBuild();
  a1Build();a2Build();a3Build();a4Build();testReset();
  actArrowsReset();sideItems.forEach(function(s){s.classList.remove('completed');});updateGlobalPts();renderMastery();go('s20');
};

go('s20');

})();
