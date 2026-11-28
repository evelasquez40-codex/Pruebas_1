/* ==========================================================================
   BRAND — tokens de marca. Esto es TODO lo que cambia entre HSC clásico,
   AprendeLibre, Brain Community, etc. El motor (engine.js) no sabe que
   esto existe hasta que boot() se lo pasa.
   ========================================================================== */
var BRAND = {
  name: "Motor 2.0",
  subtitle: "Prototipo genérico · no es una lección real",
  mark: "🧭",
  colors: { navy: "#1f3268", navy2: "#2c4590", gold: "#c6922f" }
};

/* ==========================================================================
   LESSON — datos de una lección DEMO, deliberadamente genérica (no es
   contenido real de ninguna materia de HSC) para mostrar el patrón de datos
   que cualquier skill futuro tendría que producir para alimentar el motor.
   ========================================================================== */
var LESSON = {
  meta: { title: "Lección demo", unit: "Prototipo del motor 2.0" },

  competencies: [
    { id: "C1", label: "Idea principal" },
    { id: "C2", label: "Causa y efecto" },
    { id: "C3", label: "Argumentar con un ejemplo" }
  ],

  diagnostic: {
    intro: "Tres preguntas rápidas, sin calificar, para ajustar tu ruta antes de empezar.",
    questions: [
      {
        q: "“Los recreos activos ayudan a concentrarse mejor en clase, porque el cuerpo libera energía antes de volver a sentarse.” ¿Cuál es la idea principal?",
        opts: ["Los recreos deben durar una hora", "El recreo activo mejora la concentración", "El cuerpo necesita energía"],
        ok: 1, competency: "C1"
      },
      {
        q: "Si una planta no recibe luz durante varios días, ¿cuál es el efecto más probable?",
        opts: ["Crece más rápido", "Sus hojas pierden color", "No le pasa nada"],
        ok: 1, competency: "C2"
      },
      {
        q: "¿Cuál de estas frases usa un ejemplo para defender una idea?",
        opts: [
          "Creo que leer es importante.",
          "Leer es importante: mi abuela leyó toda su vida y a los 80 años recuerda todo con claridad.",
          "A algunas personas les gusta leer."
        ],
        ok: 1, competency: "C3"
      }
    ]
  },

  activities: [
    {
      id: "a1", type: "pick", title: "Encuentra la idea principal", icon: "🎯", competency: "C1",
      prompt: "“Dormir bien no es un lujo: durante el sueño el cerebro ordena lo aprendido en el día y lo guarda en la memoria de largo plazo.” ¿Cuál es la idea principal del texto?",
      options: ["El cerebro nunca descansa", "Dormir ayuda a consolidar lo aprendido", "Dormir es un lujo"],
      answer: 1,
      feedback: { correct: "Exacto: el texto gira alrededor de esa idea.", wrong: "Revisa qué frase resume TODO el texto, no solo una parte.", why: "La idea principal no es un detalle suelto, es la que explica para qué están los demás." }
    },
    {
      id: "a2", type: "fill", title: "Completa el argumento", icon: "✍️", competency: "C3",
      prompt: "Completa con un ejemplo real: “Reciclar sí hace una diferencia: por ejemplo, ___.” (escribe una razón corta, en minúscula)",
      answers: ["ahorra agua", "reduce la basura", "cuida el planeta", "protege el ambiente", "ahorra energia", "ahorra energía"],
      feedback: { correct: "Buen ejemplo: eso es justo lo que hace fuerte un argumento.", wrong: "Intenta con una razón concreta y corta (no una opinión general).", why: "Un argumento convence cuando se apoya en un ejemplo verificable, no solo en una opinión." }
    },
    {
      id: "a3", type: "reorder", title: "Ordena la secuencia causal", icon: "🔗", competency: "C2",
      prompt: "Ordena estos pasos de causa a efecto, del primero al último.",
      items: [
        "Llueve varios días seguidos sobre la cuenca del río",
        "El nivel del río sube por encima de lo normal",
        "El agua se desborda sobre los terrenos cercanos",
        "Las zonas bajas quedan inundadas"
      ],
      feedback: { correct: "Esa es la cadena causal completa.", wrong: "Revisa cuál paso tiene que pasar primero para que el siguiente ocurra." }
    },
    {
      id: "a4", type: "narrated", title: "Escucha y responde", icon: "🎧", competency: "C3",
      prompt: "Escucha el relato corto (con subtítulos y transcripción siempre disponibles) y responde la pregunta al final.",
      lines: [
        "Camila quería convencer a sus papás de adoptar un perro.",
        "En vez de solo pedirlo, escribió tres razones con ejemplos.",
        "Dijo: un perro ayuda a hacer ejercicio, como le pasó a su primo que empezó a caminar todos los días.",
        "Sus papás dijeron que sí, porque el argumento tenía una razón concreta, no solo un deseo."
      ],
      question: {
        prompt: "¿Por qué funcionó el argumento de Camila?",
        options: ["Porque insistió mucho", "Porque usó una razón con un ejemplo real", "Porque sus papás querían un perro"],
        answer: 1
      },
      feedback: { correct: "Así es: el ejemplo concreto fue lo que lo hizo convincente.", wrong: "Vuelve a escuchar la última línea del relato." }
    }
  ],

  reinforcement: {
    id: "r1", type: "pick", title: "Refuerzo: idea principal", icon: "🧩", competency: "C1",
    triggerAfter: "a1", watchCompetency: "C1", triggerIfBelow: 0.5,
    prompt: "“El ajedrez no es solo un juego: enseña a planear varios movimientos antes de actuar.” ¿Cuál es la idea principal?",
    options: ["El ajedrez tiene 64 casillas", "El ajedrez enseña a planear antes de actuar", "El ajedrez es un juego antiguo"],
    answer: 1,
    feedback: { correct: "¡Esa es! Fíjate que de nuevo es la frase que resume el texto completo.", wrong: "Pista: busca la frase que explica el PARA QUÉ del resto del texto.", why: "Practicar con un segundo texto ayuda a que el patrón se fije, no solo la respuesta." }
  }
};
