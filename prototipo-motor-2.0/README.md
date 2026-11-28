# Motor 2.0 — prototipo genérico

Prototipo funcional (no una lección real, ningún contenido de HSC) que materializa los puntos P0/P1 de la nota [«De la Generación 1 a la 2.0»](../) sobre el único artefacto que analizamos: `L_G06_U01_L03`. Sirve como semilla para una skill nueva, no para reemplazar las que ya existen — el "Motor 1.x" sigue siendo lo correcto para producir lecciones reales hoy.

**Cómo verlo:** abre `demo/index.html` en un navegador (sin servidor, pero se prueba mejor servido por HTTP para que la reanudación funcione — `python3 -m http.server` dentro de `demo/`).

## Qué demuestra, y dónde vive en el código

| Punto de la hoja de ruta | Qué hace el prototipo | Dónde |
|---|---|---|
| **Motor único, marca y datos separados** | `engine.js` no conoce ningún texto de la lección; todo el contenido vive en `BRAND` (tokens de marca) y `LESSON` (datos) en `lesson.demo.js`. Cambiar de marca es cambiar un objeto, no tocar el motor. | `demo/engine.js` (motor) vs. `demo/lesson.demo.js` (datos) |
| **SCORM como envoltorio, xAPI por debajo** | `rec()` escribe cada intento como una sentencia con forma xAPI (`actor/verb/object/result/competency/timestamp`) en `STATE.events`. SCORM 1.2 sigue funcionando igual (`cmi.suspend_data`, `cmi.core.score.raw`) para Moodle hoy; `sendXAPIStatement()` es el único punto que habría que cambiar para POSTear a un LRS real — hoy `XAPI_ENDPOINT` es `null` a propósito (modo demo, sin LRS todavía). | `engine.js` → sección 1 |
| **Dominio por competencia, no solo 0-100** | Cada actividad declara `competency: 'C1'…'C3'`. `masteryByCompetency()` agrega el registro de eventos por competencia y alimenta la barra lateral en vivo + la tabla de "Resumen". | `engine.js` → secciones 2 y 7, pantalla **Resumen y dominio** |
| **Rama adaptativa visible, nunca una caja negra** | El "Radar inicial" (3 preguntas sin nota) mide dominio por competencia; si una queda por debajo del umbral, el motor inserta una actividad de refuerzo **y lo explica en pantalla** ("Ruta ajustada: …"). El estudiante puede revisar el refuerzo igual aunque le haya ido bien. | `engine.js` → sección 6, función `finishDiagnostic()` |
| **Retroalimentación: reglas hoy, LLM mañana** | `generateExplanation()` es el único punto que cualquier actividad llama para explicar un acierto/error. Hoy usa plantillas (`activity.feedback`). El día que haya presupuesto para generarla con un modelo, se reemplaza el cuerpo de esa función — ninguna actividad cambia. | `engine.js` → sección 4 |
| **Accesibilidad de video: subtítulos nunca opcionales** | La actividad "Escucha y responde" tiene narración + una caja de subtítulo sincronizado (`aria-live`) + transcripción completa siempre visible, con un botón CC real. Como el prototipo no trae un archivo de video, la narración es texto-a-voz del navegador — en producción el mismo bloque envuelve un `<video><track kind="captions">` real; lo que no cambia es que la transcripción vive en el HTML desde el primer render, no como opción secundaria. | `engine.js` → `renderNarrated()` |
| **Panel docente / preview del LRS** | Una pantalla nueva ("Panel docente") renderiza las últimas sentencias xAPI tal cual quedarían en el registro — para que el equipo vea hoy, sin esperar a construir el LRS, qué datos ya está generando el motor. | `engine.js` → `renderTeacher()` |

## Bug real que encontramos probándolo (vale la pena anotarlo)

Al construir la rama adaptativa, insertar la actividad de refuerzo en la secuencia de navegación (`buildSequence()`) **no creaba su `<section>` en el DOM** — el motor generaba el id, el sidebar lo mostraba, pero la pantalla no existía y `go('r1')` nunca encontraba nada que activar. Se corrigió con `mountReinforcementScreen()`, que inserta quirúrgicamente solo esa sección en el lugar correcto, sin volver a montar (y perder el estado de) las pantallas ya resueltas. Puro ejemplo de por qué una rama dinámica necesita una prueba real en navegador, no solo revisar el código.

También se encontró y corrigió: el puntaje visible (`#tbPts`) nunca se refrescaba al reanudar una sesión guardada (solo se actualizaba al responder algo nuevo), y el diagnóstico —que no debe calificar— se estaba colando en el puntaje total.

## Qué NO intenta resolver este prototipo (a propósito)

- No incluye contenido real de ninguna lección de HSC — los textos del demo (recreos, plantas, un río que se desborda, Camila y el perro) son genéricos, inventados para esta prueba.
- No implementa un LRS real ni el POST a un endpoint xAPI — eso es la siguiente pieza de infraestructura, no algo que un prototipo de frontend deba resolver.
- La restauración visual al reanudar cubre las tres mecánicas que trae (elegir, completar, ordenar) y la pregunta embebida en la narración; el **diagnóstico** no restaura visualmente sus respuestas al volver atrás (aunque el resultado ya aplicado —si disparó o no el refuerzo— sí se conserva). Es la brecha conocida más visible si se sigue construyendo sobre esto.
- No hay generación de imágenes ni ilustraciones — mismo límite señalado en el resto de skills de HSC.

## Siguiente paso natural

Si esto se convierte en skill: lo primero es portar al menos **dos tipos de marca reales** (no solo HSC) sobre el mismo `engine.js` sin tocarlo, para probar de verdad que la separación motor/marca aguanta. Después, conectar `XAPI_ENDPOINT` a un LRS de prueba (hay opciones open-source como Learning Locker) para que el "Panel docente" deje de ser una simulación y sea el primer cliente real de esos datos.
