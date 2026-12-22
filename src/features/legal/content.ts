import { SYNC_PAUSED } from '@/features/sync/paused';
import type { Locale } from '@/i18n';

/**
 * The cloud sync paragraph follows the kill switch (`features/sync/paused.ts`), so the
 * claim stays true either way: while sync is paused for maintenance nothing is sent,
 * Premium or not.
 */
const SYNC_EN = SYNC_PAUSED
  ? `**Cloud sync** is a Premium feature, and it has been **paused for maintenance** since December 2026: for now it **never runs**, with or without Premium, and nothing leaves your device through it. What it copied before the pause stays with your account on our servers. When it returns it is **automatic**: your training data is copied to our servers whenever the app opens or regains connection, so your other devices can read it back. There is no button and no toggle.`
  : `**Cloud sync** is a Premium feature. Without Premium it **never runs** and nothing leaves your device. With Premium it is **automatic**: your training data is copied to our servers whenever the app opens or regains connection, so your other devices can read it back. There is no button and no toggle — a line over the tabs shows it working, and Account & sync in the menu says where it stands.`;

const SYNC_ES = SYNC_PAUSED
  ? `La **sincronización en la nube** es una función de Premium, y está **en pausa por mantenimiento** desde diciembre de 2026: por ahora **nunca se ejecuta**, con o sin Premium, y nada sale de tu dispositivo por ella. Lo que copió antes de la pausa se queda con tu cuenta en nuestros servidores. Cuando vuelva será **automática**: tus datos de entrenamiento se copian a nuestros servidores cada vez que abres la app o recuperas conexión, para que tus otros dispositivos puedan leerlos. No hay botón ni interruptor.`
  : `La **sincronización en la nube** es una función de Premium. Sin Premium **nunca se ejecuta** y nada sale de tu dispositivo. Con Premium es **automática**: tus datos de entrenamiento se copian a nuestros servidores cada vez que abres la app o recuperas conexión, para que tus otros dispositivos puedan leerlos. No hay botón ni interruptor — una línea sobre las pestañas aparece mientras sincroniza, y la opción Cuenta y sincronización del menú dice cómo va.`;

/**
 * The online features' paragraphs: metrifitness.com's "Online features in the app (optional)"
 * section (`lib/legal/content.ts` in the web repo; the owner's decision of 2026-12-21, USDA
 * through metrifitness.com with or without an account), its paragraphs 2 and 3 WORD FOR WORD,
 * then its section link. The first paragraph stays the app's own (it names Settings).
 * PROVISIONAL: the owner has not reviewed this legal copy yet. Change it on the web first, then
 * copy it here unchanged, with the consent sheet's copy (`online/features.ts`) kept to it.
 */
const ONLINE_EN = `Today there is one: online food search, which looks up foods, dishes and packaged products that are not on your lists. It sends only the words you search for and the app's language, never your food diary, your body data, your name or your email; like any website, our server also sees your phone's internet address. The words go to metrifitness.com, with or without an account, which looks in its own food library: foods from USDA, and packaged products from Open Food Facts, stored on our server. It also asks USDA FoodData Central, the US Department of Agriculture's public food database, through our server, with or without an account: metrifitness.com passes on only the words to USDA with our own key. When you pick one of its foods, the food's number goes the same way. Nothing of your search is kept with your account or your identity, and the words are never logged. A food you pick works offline afterwards; when your phone does not have it yet, it is saved there as one of your own foods. Older versions of the app also ask Open Food Facts directly from your phone, which then sees the words, your phone's internet address and the app's name and version.

The food library on this website searches USDA FoodData Central the same way for anyone, with or without an account: the words you type go to our server and on to USDA, and nothing of the search is kept with your identity. To share USDA's hourly allowance fairly, our server counts the searches from each internet address, the app's and this website's, over an hour, keeping the count at most a day, under an irreversible form of the address (a hash) and never beside the words.

[Food data: USDA FoodData Central](https://fdc.nal.usda.gov)`;

const ONLINE_ES = `Hoy hay una: la búsqueda de alimentos en línea, que busca alimentos, platillos y productos empacados que no están en tus listas. Envía solo las palabras que buscas y el idioma de la app, nunca tu diario de comidas, tus datos corporales, tu nombre ni tu correo; como cualquier sitio web, nuestro servidor también ve la dirección de internet de tu teléfono. Las palabras van a metrifitness.com, con o sin cuenta, que busca en su propia biblioteca de alimentos: alimentos del USDA y productos empacados de Open Food Facts, guardados en nuestro servidor. También consulta USDA FoodData Central, la base de datos pública de alimentos del Departamento de Agricultura de EE. UU., a través de nuestro servidor, con o sin cuenta: metrifitness.com solo reenvía las palabras al USDA con nuestra propia clave. Cuando eliges uno de sus alimentos, el número de ese alimento sigue el mismo camino. Nada de tu búsqueda se guarda con tu cuenta ni con tu identidad, y las palabras nunca se registran. Un alimento que eliges funciona después sin conexión; cuando tu teléfono todavía no lo tiene, se guarda ahí como uno de tus propios alimentos. Las versiones anteriores de la app también consultan Open Food Facts directamente desde tu teléfono, que entonces ve las palabras, la dirección de internet de tu teléfono y el nombre y la versión de la app.

La biblioteca de alimentos de este sitio web busca en USDA FoodData Central de la misma forma para cualquiera, con o sin cuenta: las palabras que escribes van a nuestro servidor y de ahí al USDA, y nada de la búsqueda se guarda con tu identidad. Para repartir con justicia el límite por hora del USDA, nuestro servidor cuenta las búsquedas de cada dirección de internet, las de la app y las de este sitio, durante una hora, guarda la cuenta como mucho un día, bajo una forma irreversible de la dirección (un hash) y nunca junto a las palabras.

[Datos de alimentos: USDA FoodData Central](https://fdc.nal.usda.gov)`;

/**
 * In-app Terms & Privacy. metri is offline-first, so the privacy story is simple:
 * data stays on the device. This is plain-language, not legal advice — review
 * with a professional before a public store launch.
 */
const EN = `# Terms & Privacy

_Last updated: December 2026._

## Privacy

metri is **free and open source**, and **no account is required**: local mode runs the full app with your data only on this phone — we store nothing about you at all. Exporting and importing your data is always available — no account, no Premium. A **free account** (email and password) is optional; it adds account security and restores your profile on reinstall. If you create one, we store your email and name to identify it. Creating an account later keeps everything you logged locally. There is no payment, no card and no trial for any of this.

With or without an account, metri is **offline-first**: everything you log is stored on this device first, in a local database and local files, and the app works with no connection. Without an account, **nothing ever leaves it** unless you turn on one of the optional online features below, and then only what that feature says. We do **not** sell your data.

If you create a free account, it mirrors your **profile** so a reinstall can restore it: display name, sex, age, height, current weight, body-fat %, activity level, your saved BMR/TDEE result, and your language, units and clock preferences, plus whether you want release emails. Nothing else is sent for a free account. Once a day, the app also asks metrifitness.com for the latest version, so it can offer the update: an anonymous request that carries no account data. Local mode never makes it.

${SYNC_EN}

What syncs: exercises, programs, routines, workouts and set logs, training days, your per-exercise defaults and custom warm-ups, your body log — weigh-ins, tape measurements and nutrition phases with their calorie and macro targets — and your food diary with its water and the foods you created. What does **not**: your progress photos and clips, your reminders, your favorites, saved meals, recipes and food barcodes (for now), the injuries and pain you record, the days you mark unknown or fasted, and your account password — those stay on this device (or, for the password, only ever with our authentication provider). To stop syncing, cancel Premium.

### Online features (optional)

metri works fully offline, and each online feature is **off until you turn it on**, after reading what it reaches and what it sends — the first time you meet it, or in Settings, where you can turn it off again. While one is off, nothing of it leaves your device.

${ONLINE_EN}

### Error reports

When the app crashes or hits an unexpected error, it sends a technical report to our error-tracking provider (Sentry) so we can find and fix the bug. A report contains the error itself, your device model and OS version, the app version, and your account id. It **never** contains your email, name, progress photos or clips, or the content of your training data. Reports are anonymous-by-default beyond that account id, and this is off in development builds.

### Emails

While metri is in beta, we email the address on your account (if you created one) about new versions. Release announcements only — no marketing, no lists, and it ends when the app reaches the store. They are on by default; turn them off any time in Profile. Local-mode users receive no emails — we do not have an address to write to.

### Permissions

- **Notifications** — used only to deliver metri's reminders and tips, each of which you can switch off, and, with an account, one notice per new version. Optional.
- **Camera / Photos** — used only to capture the progress photos and clips (up to three minutes) you choose to take or import from your gallery, to read a program's QR codes or a food package's barcode when you scan one, and to read a food's nutrition table when you scan its label (with the camera or a photo you pick). Clips are recorded without sound (metri never asks for the microphone). Your photos and clips are kept in metri's own storage on this device — never in your gallery, never synced, and never in a data export unless you turn them on: an export carries only their details (dates, poses, notes, clip lengths), never the images. One leaves the phone only when you send it yourself: a progress card you make, or a clip, through your phone's share sheet, all of them exported to a folder you pick (Android) or a zip you save (iOS), or, when you switch on "Include progress photos" in the Metrics tab's timeline export, in the zip you share from it. Scanning frames are read on the phone and never saved or sent, a label's photo is deleted as soon as it is read, and a scanned barcode is looked up in a list of packaged foods that comes with the app: the code is never sent anywhere.
- **Sharing a program by QR code** — the codes carry only the program itself (phases, splits, exercises and prescriptions, plus any custom exercise it uses), never your sessions, weights, schedule or account. They pass from screen to camera, with no server in between.
- **PDF documents** — the body report and the program sheet are made on your phone and go only where you share or print them.
- **Health Connect (Android)** — optional. If you connect it, metri reads your steps, active energy and sleep to show them on the Metrics tab. They are read on this device when you open it, never stored, synced or sent anywhere, and metri never writes to Health Connect. Weight and body fat are not read. Remove access any time in Health Connect or with Disconnect.
- **Calendar** — optional, off until you turn it on in Notifications. metri creates a calendar of its own named "metri" on this phone and writes your next four weeks of planned training days into it as all-day events; it never reads your other calendars or their events. On Android it is a local calendar that no account syncs. Turning it off deletes that calendar and everything in it.
- **Fingerprint, face or screen lock** — optional, to lock your progress photos and clips or settings. The check is your phone's own: metri only learns whether it succeeded, and never sees, stores or sends your biometrics or PIN.
- **Find near you** — some guides, the home programs and the nutrition tab link to a Google Maps search for a kind of place (gyms, stores, dietitians). metri asks for no location and sends nothing; the search and the results are between you and Google.

You can erase everything at any time by deleting the app or clearing its storage. To have your account deleted, with everything it keeps on our servers, or for any other question, write to us from the [contact page](https://metrifitness.com/contact) on metrifitness.com.

## Terms

metri is provided **"as is"**, for personal fitness tracking and educational use.

The calculators and docs are **informational and not medical advice**. Consult a qualified professional before changing your training, nutrition, or supplementation. You are responsible for the data you enter and for keeping your device secure.`;

const ES = `# Términos y privacidad

_Última actualización: diciembre de 2026._

## Privacidad

metri es **gratis y open source**, y **no requiere cuenta**: el modo local ejecuta la app completa con tus datos solo en este teléfono — no guardamos absolutamente nada sobre ti. Exportar e importar tus datos está siempre disponible — sin cuenta y sin Premium. Una **cuenta gratuita** (correo y contraseña) es opcional; agrega seguridad y restaura tu perfil al reinstalar. Si la creas, guardamos tu correo y tu nombre para identificarla. Crear la cuenta después conserva todo lo que registraste localmente. No hay pagos, ni tarjeta, ni periodo de prueba para nada de esto.

Con o sin cuenta, metri es **offline-first**: todo lo que registras se guarda primero en este dispositivo, en una base de datos y archivos locales, y la app funciona sin conexión. Sin cuenta, **nada sale de él** a menos que actives una de las funciones en línea opcionales de abajo, y entonces solo lo que esa función indica. **No** vendemos tus datos.

Si creas una cuenta gratuita, esta guarda una copia de tu **perfil** para poder restaurarlo al reinstalar: nombre, sexo, edad, estatura, peso actual, % de grasa corporal, nivel de actividad, tu resultado guardado de TMB/TDEE y tus preferencias de idioma, unidades y reloj, además de si quieres correos de nuevas versiones. Una cuenta gratuita no envía nada más. Una vez al día, la app también consulta a metrifitness.com cuál es la última versión, para ofrecerte la actualización: una petición anónima que no lleva datos de tu cuenta. El modo local nunca la hace.

${SYNC_ES}

Qué se sincroniza: ejercicios, programas, rutinas, entrenamientos y series registradas, días de entrenamiento, tus ajustes por ejercicio y calentamientos propios, tu registro corporal — pesajes, medidas con cinta y fases de nutrición con sus objetivos de calorías y macros — y tu diario de comidas con el agua que registras y los alimentos que creaste. Qué **no**: tus fotos y clips de progreso, tus recordatorios, tus favoritos, comidas guardadas, recetas y códigos de barras (por ahora), las lesiones y molestias que registres, los días que marques como desconocidos o de ayuno y tu contraseña — eso se queda en este dispositivo (o, en el caso de la contraseña, solo con nuestro proveedor de autenticación). Para dejar de sincronizar, cancela Premium.

### Funciones en línea (opcionales)

metri funciona completamente sin conexión, y cada función en línea está **apagada hasta que la activas**, después de leer a qué se conecta y qué envía — la primera vez que te la encuentras, o en Ajustes, donde puedes volver a apagarla. Mientras una está apagada, nada de ella sale de tu dispositivo.

${ONLINE_ES}

### Reportes de errores

Cuando la app falla o encuentra un error inesperado, envía un reporte técnico a nuestro proveedor de monitoreo de errores (Sentry) para poder encontrar y corregir el bug. Un reporte contiene el error, el modelo de tu dispositivo y versión del sistema, la versión de la app y el id de tu cuenta. **Nunca** contiene tu correo, tu nombre, tus fotos ni clips de progreso ni el contenido de tus datos de entrenamiento. Más allá de ese id, los reportes son anónimos, y esto está desactivado en builds de desarrollo.

### Correos

Mientras metri está en beta, te escribimos al correo de tu cuenta (si creaste una) sobre las nuevas versiones. Solo avisos de nuevas versiones — sin marketing, sin listas, y termina cuando la app llegue a la tienda. Están activados por defecto; puedes desactivarlos cuando quieras en tu Perfil. En modo local no recibes correos — no tenemos dirección a la cual escribir.

### Permisos

- **Notificaciones** — solo para enviarte los recordatorios y consejos de metri, cada uno con su propio interruptor, y, con cuenta, un aviso por cada nueva versión. Opcional.
- **Cámara / Fotos** — solo para capturar las fotos de progreso y los clips (de hasta tres minutos) que decidas tomar o importar de tu galería, para leer los códigos QR de un programa o el código de barras de un alimento empacado cuando escaneas uno y para leer la tabla nutrimental de un alimento cuando escaneas su etiqueta (con la cámara o con una foto que elijas). Los clips se graban sin sonido (metri nunca pide el micrófono). Tus fotos y clips se guardan en el almacenamiento propio de metri en este dispositivo — nunca en tu galería, nunca se sincronizan y nunca van en una exportación de datos a menos que tú las actives: una exportación solo lleva sus datos (fechas, poses, notas, duración de los clips), nunca las imágenes. Uno sale del teléfono solo cuando tú lo envías: una tarjeta de progreso que armes, o un clip, desde el menú para compartir de tu teléfono, todos exportados a una carpeta que elijas (Android) o a un zip que guardes (iOS), o, cuando activas «Incluir fotos de progreso» en la exportación de la cronología de la pestaña Métricas, en el zip que compartes desde ahí. Las imágenes del escaneo se leen en el teléfono y nunca se guardan ni se envían, la foto de una etiqueta se borra en cuanto se lee, y un código de barras escaneado se busca en una lista de alimentos empacados que viene con la app: el código nunca se envía a ningún lado.
- **Compartir un programa por código QR** — los códigos llevan solo el programa (fases, splits, ejercicios y prescripciones, más cualquier ejercicio personalizado que use), nunca tus sesiones, pesos, horario ni cuenta. Pasan de pantalla a cámara, sin ningún servidor de por medio.
- **Documentos PDF** — el informe corporal y la hoja del programa se crean en tu teléfono y solo van adonde los compartas o imprimas.
- **Health Connect (Android)** — opcional. Si lo conectas, metri lee tus pasos, energía activa y sueño para mostrarlos en la pestaña Métricas. Se leen en este dispositivo al abrirla, nunca se guardan, sincronizan ni envían, y metri nunca escribe en Health Connect. El peso y la grasa corporal no se leen. Quita el acceso cuando quieras en Health Connect o con Desconectar.
- **Calendario** — opcional, apagado hasta que lo actives en Notificaciones. metri crea un calendario propio llamado «metri» en este teléfono y escribe ahí tus días de entreno de las próximas cuatro semanas como eventos de todo el día; nunca lee tus otros calendarios ni sus eventos. En Android es un calendario local que ninguna cuenta sincroniza. Al desactivarlo se borra ese calendario con todo lo que contiene.
- **Huella, cara o bloqueo de pantalla** — opcional, para bloquear tus fotos y clips de progreso o los ajustes. La comprobación es del propio teléfono: metri solo sabe si salió bien, y nunca ve, guarda ni envía tus datos biométricos ni tu PIN.
- **Cerca de ti** — algunas guías, los programas en casa y la pestaña de nutrición enlazan a una búsqueda de Google Maps de un tipo de lugar (gimnasios, tiendas, nutriólogos). metri no pide tu ubicación ni envía nada; la búsqueda y los resultados quedan entre tú y Google.

Puedes borrar todo en cualquier momento eliminando la app o limpiando su almacenamiento. Para que eliminemos tu cuenta, con todo lo que guarda en nuestros servidores, o para cualquier otra duda, escríbenos desde la [página de contacto](https://metrifitness.com/es/contacto) de metrifitness.com.

## Términos

metri se ofrece **«tal cual»**, para seguimiento personal de fitness y uso educativo.

Las calculadoras y las guías son **informativas y no constituyen consejo médico**. Consulta a un profesional calificado antes de cambiar tu entrenamiento, nutrición o suplementación. Eres responsable de los datos que ingresas y de mantener seguro tu dispositivo.`;

export const getLegal = (locale: Locale): string => (locale === 'es' ? ES : EN);
