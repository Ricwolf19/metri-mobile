import type { Locale } from '@/i18n';

import { FOODS_FILE_VERSION } from './food-import';

/** LLM prompt that turns a recipe, or a list of products with their labels, into the foods and
 * recipes file the Nutrition tab imports (`food-import.ts`, the fourth shape) — or edits the one
 * `foods-export.ts` wrote. It asks what a piece weighs before it guesses: "5 tortillas" is only as
 * right as the tortilla. Out of the i18n dictionaries like the other prompts (`food-prompt.ts`,
 * `plan/import-prompt.ts`). The keys stay English in both languages: they are the file's, and the
 * importer reads them. */

/** The file the prompt ends on — a real one (a test imports it): a packaged food with its serving,
 * and a recipe with an ingredient counted in pieces of that food (its values come from the food)
 * and others in grams with their own. */
export const FOODS_EXAMPLE = JSON.stringify(
  {
    metri: 'foods',
    version: FOODS_FILE_VERSION,
    foods: [
      {
        name: 'Corn tortillas',
        serving_g: 30,
        kcal_100g: 218,
        protein_100g: 5.7,
        carbs_100g: 44.6,
        fat_100g: 2.9,
        fiber_100g: 6.3,
      },
    ],
    recipes: [
      {
        name: 'Turkey tacos',
        servings: 2,
        ingredients: [
          { food: 'Corn tortillas', count: 5, unit_g: 30 },
          {
            food: 'Turkey breast, raw',
            grams: 300,
            kcal_100g: 114,
            protein_100g: 23.7,
            carbs_100g: 0.1,
            fat_100g: 1.5,
            fiber_100g: 0,
          },
          {
            food: 'Eggs',
            count: 2,
            unit_g: 50,
            kcal_100g: 143,
            protein_100g: 12.6,
            carbs_100g: 0.7,
            fat_100g: 9.5,
            fiber_100g: 0,
          },
        ],
      },
    ],
  },
  null,
  2,
);

const RULES_EN = `Rules:
- Output ONLY the JSON, no prose, no markdown fences. If you can create files, give me one named metri-foods.json.
- The top level is exactly {"metri": "foods", "version": ${FOODS_FILE_VERSION}, "foods": [...], "recipes": [...]}; either list may be empty.
- Every value is PER 100 g: kcal_100g, protein_100g, carbs_100g, fat_100g, fiber_100g. Never write totals.
- foods: one per product or single food I list: name, serving_g (the label's serving or portion in grams; 100 when there is none) and its values, as a label's 100 g column prints them.
- recipes: one per dish: name, servings (how many portions the whole dish makes, a whole number), cooked_g (what the whole dish weighs once cooked; only when I tell you, otherwise leave it out), ingredients.
- ingredients: one per ingredient of the WHOLE dish: food (a short name), its amount and its values. An ingredient that is also in "foods" uses the exact same name and leaves its values out.
- An amount is said ONE way: grams, or count and unit_g for anything I count in pieces, cups or spoons (5 tortillas of 30 g is "count": 5, "unit_g": 30).
- Before you write the JSON, list every piece, cup or spoon I gave without a weight, with the grams you would use for one, and ask me to confirm or correct them. Ask also how many portions the dish makes if I didn't say.
- If I give you a file metri exported, change only what I ask and keep every "id" and "food_id" as they are: metri uses them to update what I have. What you leave out of the file stays as it is in metri.
- Numbers are plain numbers with a dot for decimals and no thousands separator.
- When a label or a recipe leaves a value out, estimate it from standard nutrition tables. Never add a food or an ingredient I did not mention.`;

const RULES_ES = `Reglas:
- Devuelve SOLO el JSON, sin prosa ni bloques markdown. Si puedes crear archivos, dame uno llamado metri-foods.json.
- El nivel superior es exactamente {"metri": "foods", "version": ${FOODS_FILE_VERSION}, "foods": [...], "recipes": [...]}; cualquiera de las dos listas puede ir vacía. Las claves van en inglés; los nombres de los alimentos, en español.
- Todos los valores van POR 100 g: kcal_100g, protein_100g, carbs_100g, fat_100g, fiber_100g. Nunca escribas totales.
- foods: uno por cada producto o alimento suelto que te dé: name, serving_g (la porción de la etiqueta en gramos; 100 si no trae) y sus valores, como los imprime la columna de 100 g de la etiqueta.
- recipes: una por platillo: name, servings (cuántas porciones rinde el platillo completo, un número entero), cooked_g (lo que pesa el platillo completo ya cocinado; solo si te lo digo, si no, omítelo), ingredients.
- ingredients: uno por ingrediente del platillo COMPLETO: food (un nombre corto), su cantidad y sus valores. Un ingrediente que también esté en "foods" usa exactamente el mismo nombre y no lleva valores.
- La cantidad se dice de UNA sola forma: grams, o count y unit_g para lo que cuento en piezas, tazas o cucharadas (5 tortillas de 30 g es "count": 5, "unit_g": 30).
- Antes de escribir el JSON, haz una lista de cada pieza, taza o cucharada que te di sin peso, con los gramos que usarías para una, y pídeme confirmarlos o corregirlos. Pregunta también cuántas porciones rinde el platillo si no lo dije.
- Si te doy un archivo que exportó metri, cambia solo lo que te pida y deja cada "id" y "food_id" como están: con ellos metri actualiza lo que ya tengo. Lo que no incluyas en el archivo se queda igual en metri.
- Los números van sin formato: punto decimal y sin separador de miles.
- Si la etiqueta o la receta no trae algún valor, estímalo con tablas de nutrición estándar. Nunca agregues un alimento o un ingrediente que no te haya mencionado.`;

export const buildFoodsPrompt = (locale: Locale): string =>
  locale === 'es'
    ? `Eres un asistente que genera un archivo de alimentos y recetas para metri (una app de entrenamiento y nutrición). Te voy a pegar una receta (o varias), una lista de productos con su etiqueta nutrimental o un archivo que exportó metri para cambiarle algo. Si no te doy nada de eso, pídemelo primero. Luego genera el JSON siguiendo exactamente estas reglas y este ejemplo.\n\n${RULES_ES}\n\nEjemplo:\n${FOODS_EXAMPLE}`
    : `You are an assistant that writes a file of foods and recipes for metri (a training and nutrition app). I will paste a recipe (or several), a list of products with their nutrition labels, or a file metri exported for you to change. If I give you none of them, ask me first. Then produce the JSON following exactly these rules and this example.\n\n${RULES_EN}\n\nExample:\n${FOODS_EXAMPLE}`;
