# Motor 2.0 — prototipo sobre el motor real de HSC

**Importante:** la primera versión de este prototipo (eliminada) construía un motor visual nuevo desde cero. Eso estaba mal — abandonaba todo el sistema ya construido (sidebar navy con HSC brand, tarjetas, carrusel, persistencia). Esta versión parte directamente del motor de `lecciones/unit3-thats-my-family/build/` (el mismo `engine-style.css` reutilizado tal cual, y `script.js` siguiendo exactamente los mismos patrones: `go()`, `updateBar()`, `pick()`, `gapFill()`, `rec()`, sidebar HSC) y le agrega SOLO las capas nuevas encima.

Contenido de demo genérico (idea principal, causa-efecto, argumentar) — no es una lección real de ninguna materia.

**Cómo verlo:** abre `hsc-style/index.html` en un navegador (mejor servido por HTTP para que la reanudación funcione). El SCORM listo para Moodle está en `Motor2.0-HSC-Prototipo-SCORM.zip`.

## Qué es exactamente lo mismo que ya teníamos

- `engine-style.css` — sin ningún cambio, copiado del motor de la lección "That's My Family".
- Sidebar: `hsc-brand-row`, `hsc-adventure`, `hsc-progress`, grupos "PARA LOS PADRES" / "PARA LOS ESTUDIANTES", pill nav con flecha y badge.
- `act-header` + flechas circulares (`act-arrows`), carrusel de introducción (`cover-wrap`/`intro-slide`), tarjetas (`prep-card`, `wcard`, `info-card`), `sum-track` + test anidado, `sc-wrap` de puntaje final.
- Persistencia SCORM 1.2 (`cmi.suspend_data`, `cmi.core.score.raw`, reanudación con modal de bienvenida) — el mismo código, carácter por carácter donde no había que tocarlo.

## Qué es nuevo (las 4 capas de la hoja de ruta 2.0)

| Capa nueva | Dónde vive | Cómo se ve |
|---|---|---|
| **xAPI en paralelo a SCORM** | `xapi()` en `script.js`, llamada desde cada mecánica junto a `rec()` | Pantalla nueva **"Panel docente (prototipo)"** en el sidebar, que muestra las sentencias tal cual |
| **Dominio por competencia** | `COMP` (etiqueta por actividad) + `masteryByCompetency()` + `renderMastery()` | Caja **"Dominio en vivo"** nueva, debajo de "Tu progreso" en el sidebar — mismo estilo visual |
| **Ruta adaptativa visible** | `s23` (Radar inicial, nuevo) + `finishDiag()` + `mountReinforcementScreen()` | 3 preguntas sin nota; si falla una, inserta `r1` después de la actividad relacionada y lo explica en una nota — nunca una caja negra |
| **Retroalimentación: reglas hoy, LLM mañana** | `generateExplanation()`, un único punto que toda actividad llama | Hoy usa `FEEDBACK{}` (plantillas); el comentario en el código marca dónde iría la llamada a un modelo |
| **Subtítulos nunca opcionales** | Actividad `a4` ("Escucha y responde") | Caption sincronizado + transcripción siempre visible + botón CC real. Sin archivo de video de verdad, la narración es TTS del navegador — en producción el mismo bloque envolvería un `<video><track kind="captions">` |

## Bugs reales encontrados probándolo (otra vez, con Playwright)

1. **El puntaje no se repintaba al reanudar** — mismo bug que ya habíamos visto en el prototipo anterior; se arregló llamando `updateGlobalPts()` dentro de `go()`, no solo cuando se responde algo.
2. **El refuerzo (`r1`) se restauraba visualmente bien al reabrir la lección, pero nunca volvía a sumar el punto al puntaje total.** `RESTORERS.a3` reconstruía la vista con `a3Build(ordenGuardado)` pero esa función nunca toca `scores`. Se corrigió sumando `scores.causa=MAX.causa` y llamando `markSideDone('a3')` dentro del propio restaurador — el mismo patrón que ya usan `a1`/`r1` (que sí funcionaban bien porque restauran disparando un `.click()` real, que pasa por el camino normal de puntaje).

Verificado de punta a punta: radar con rama adaptativa disparada a propósito, las 5 actividades (incluida la de refuerzo), test final, tabla de puntaje, panel docente con las sentencias reales, y una recarga a mitad de lección que restaura puntaje (4/4), pantalla y estado visual exactos en las cuatro mecánicas.

## Qué NO resuelve (a propósito, igual que antes)

- No hay LRS real ni POST a un endpoint xAPI (`XAPI_ENDPOINT` sigue en `null`).
- El Radar inicial no restaura su propio estado visual al volver atrás después de reanudar (sí conserva si disparó o no el refuerzo).
- Solo hay una marca probada sobre este motor (HSC). Portar una segunda marca encima del mismo `engine-style.css` + `script.js` sigue siendo la prueba de fuego pendiente de la separación motor/marca.
