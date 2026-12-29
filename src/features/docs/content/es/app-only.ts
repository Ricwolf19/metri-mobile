import { SYNC_PAUSED } from '@/features/sync/paused';

import type { DocSection, GlossaryTerm } from '../../types';

/** La fila de la línea de sincronización sigue el interruptor, como en `en/app-only.ts`. */
const SYNC = SYNC_PAUSED
  ? {
      lineRow:
        'La sincronización en la nube, con Premium. Está en pausa por mantenimiento, así que por ahora no aparece ninguna línea y la opción Cuenta y sincronización del menú dice que está en pausa.',
      lineColours:
        'Que esté en pausa no es un error: todo lo que registras se queda en este teléfono y puedes exportarlo cuando quieras.',
    }
  : {
      lineRow:
        'La sincronización en la nube, con Premium: solo aparece cuando vale la pena verla. La opción Cuenta y sincronización del menú siempre dice cómo va.',
      lineColours:
        'Una línea **azul** que recorre las pestañas es que está sincronizando ahora; una **roja** fija es que falló la última sincronización. Sin línea, todo está respaldado o no tienes conexión y tus cambios esperan. Toca Cuenta y sincronización en el menú y luego Sincronización para ver los detalles y la actividad reciente.',
    };

/**
 * Lo que solo trae la app, escrito a mano: la guía de sus iconos y señales. El
 * resto, el manual de la app incluido, se genera desde metrifitness.com
 * (`scripts/sync-docs.ts`). Mismos ids y orden que `en/app-only.ts`.
 */
export const appOnly: DocSection[] = [
  {
    id: 'app-conventions',
    category: 'getting-started',
    order: 101,
    title: 'Qué significan los iconos y enlaces',
    description:
      'Los botones, barras, colores y movimientos de la app, para que ningún toque te sorprenda.',
    tags: ['app', 'iconos', 'interfaz', 'convenciones', 'colores'],
    body: `La app usa un conjunto pequeño de señales visuales y las respeta en todas partes. Una
vez que las conoces, no tienes que adivinar qué hace un toque.

## Botones y enlaces

| Señal | Significado |
| --- | --- |
| **Botón lima** | La única acción principal de esa pantalla. Nunca hay más de una. |
| **Texto lima subrayado** | Un enlace: «Leer la guía», una fuente, una página. Lo abre. |
| **Botón rojo de mantener presionado** | Irreversible. Mantén hasta que el relleno se complete; suelta antes para cancelar. |
| **Botón con borde o gris** | Acción secundaria: cancelar, saltar, editar. |
| **+ Leer más** | El texto largo se recorta. En lima, con un más y sin subrayado: tócalo para expandirlo ahí mismo (− Leer menos lo vuelve a doblar). |

## La barra superior

| Icono | Significado |
| --- | --- |
| **Campana** | Tu buzón: avisos que tu teléfono calcula con lo que registras (días sin entrenar, un músculo con más de 20 series esta semana, calorías fuera de tu meta, los primeros pasos) y lo nuevo de la app. El número sobre ella cuenta lo que no has leído. |
| **Libro** | En una pestaña: Guías y herramientas (las respuestas rápidas, Enviar comentarios, todas las guías y calculadoras). En cualquier otra pantalla: la guía de esa pantalla. |
| **Engrane** | El menú: Ajustes; Cuenta y sincronización (cómo va la sincronización, tu Plan, el Programa beta con lo nuevo de la versión beta y, si no tienes cuenta, crear una gratuita); Notificaciones; y Términos y privacidad. |
| **Línea sobre las pestañas** | ${SYNC.lineRow} |
| **Deslizar hacia abajo desde lo alto de una pestaña** | Buscar: acciones rápidas, pantallas, ejercicios, guías y calculadoras. Suelta cuando diga «Suelta para buscar». Con un lector de pantalla, Buscar es una acción del engrane. |

${SYNC.lineColours}

## Calendario y tira semanal

| Color | Significado |
| --- | --- |
| **Lima** | Entrenaste ese día. |
| **Rojo** | Un día de entrenamiento planificado que no registraste. |
| **Gris** | Día de descanso, planificado o marcado por ti. |
| **Vacío** | Nada registrado. Los días no planificados nunca cuentan en tu contra. |

Toca cualquier día para abrir su hoja de detalle.

## Señales de diseño

| Elemento | Significado |
| --- | --- |
| **Título grande en negritas, con una línea de ayuda debajo** | Encabezado de sección. Agrupa las tarjetas de abajo. |
| **Chips** | Filtros o etiquetas: días de la semana, grupos musculares, equipamiento. Toca para alternar. |
| **Asa de arrastre en una hoja inferior** | Arrastra hacia abajo para cerrar; toca para expandir. |
| **Asa de arrastre en una fila de lista** | Mantén presionada la fila y arrastra para reordenar. |
| **Desvanecido en el borde de una lista o tira** | Hay más; desplázate para verlo. |
| **Aviso arriba** | Lo que la pantalla no puede mostrar: un error o algo que pasó fuera de la vista. Se va solo, o deslízalo hacia arriba. |

## Movimiento

Nada rebota. Los diálogos se desvanecen, las hojas suben brevemente, la respuesta al toque
es inmediata. Si algo se anima más que un parpadeo, te está pidiendo que esperes (por
ejemplo, mientras se guarda un entrenamiento).

Relacionado: [Usar la app: módulos y consejos](/docs/app-guide),
[Preguntas frecuentes](/docs/app-faq).`,
  },
];

/**
 * Terms the app's guides and screens use that metrifitness.com's glossary does not
 * define (a term both define takes the web's words). `glossaryDoc` sorts them
 * in among the web's.
 */
export const appGlossaryTerms: GlossaryTerm[] = [
  {
    term: 'Volumen (bulk)',
    meaning:
      'Fase en superávit calórico para ganar peso, idealmente 0.5–1% del peso corporal al mes',
  },
  {
    term: 'Concéntrica',
    meaning: 'La fase de subida, donde el músculo se acorta; hazla rápido',
  },
  {
    term: 'Definición (cut)',
    meaning: 'Fase en déficit calórico para perder grasa, normalmente 300–500 g por semana',
  },
  {
    term: 'Deload (descarga)',
    meaning: 'Semana ligera planificada para disipar la fatiga y ver el progreso real',
  },
  {
    term: 'Densidad',
    meaning: 'Trabajo realizado por unidad de tiempo; descansos más cortos la suben',
  },
  {
    term: 'Series descendentes',
    meaning: 'Mismo peso en todas las series, las reps bajan con la fatiga (p. ej. 8-6-4)',
  },
  {
    term: 'Pausa de dieta (diet break)',
    meaning:
      '1–2 semanas en mantenimiento dentro de una definición larga; una herramienta de adherencia, no un reinicio metabólico',
  },
  {
    term: 'Dirty bulk',
    meaning:
      'Superávit a base de procesados: más grasa, peor sensibilidad a la insulina, no más músculo',
  },
  {
    term: 'Excéntrica',
    meaning: 'La fase de bajada (~3 s)',
  },
  {
    term: 'Proteína de alto valor biológico',
    meaning:
      'Proteína con perfil completo de aminoácidos que el cuerpo aprovecha bien: huevo, lácteos, carne, pescado',
  },
  {
    term: 'Tensión mecánica',
    meaning: 'El principal motor del crecimiento muscular',
  },
  {
    term: 'NEAT',
    meaning:
      'Actividad no deportiva: pasos, escaleras, tareas. Primera palanca cuando una definición se frena',
  },
  {
    term: 'Por mano',
    meaning:
      'El peso de **una** mancuerna (el «peso por mancuerna» de la hoja): lo que registras en un ejercicio con mancuernas. Con una en cada mano, el peso movido (peso × reps) lo cuenta dos veces',
  },
  {
    term: 'Recomposición',
    meaning:
      'Perder grasa y ganar músculo con el mismo peso corporal, normalmente en mantenimiento',
  },
  {
    term: 'Prueba de repeticiones',
    meaning:
      'Una serie tope con todas las repeticiones limpias a un peso que puedas repetir; el siguiente bloque, más repeticiones con ese peso es progreso. La prueba de la semana 4 de los programas Metri Casa',
  },
  {
    term: 'Rampa de RIR',
    meaning:
      'Reducir el RIR semana a semana dentro de un bloque hasta llegar al fallo en la última',
  },
  {
    term: 'Series rectas',
    meaning:
      'Mismas reps en todas las series (p. ej. 3×8); baja el peso ~5% por serie para mantenerlas',
  },
  {
    term: 'Fallo técnico',
    meaning:
      'El punto en que la siguiente rep rompería la técnica; la señal de parar en series efectivas',
  },
];
