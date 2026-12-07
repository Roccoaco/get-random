/* ============ Interface words in English and in the four target languages ============
   The world itself is always in the target language. The interface can follow it (immersion) or stay in English. */
'use strict';
const UI = {
  en: {
    title: 'Open World', sub: 'Walk a city and learn its language from what is around you.', enter: 'Enter the city', city: 'City', language: 'Language', level: 'Level',
    levels: ['Primary · pre-A1–A1', 'Lower secondary · A1–A2', 'Upper secondary · A2–B1, B2'], focus: 'Focus',
    focuses: {vocab: 'Words', grammar: 'Grammar', culture: 'Culture', reading: 'Reading'}, themes: 'Themes', all: 'All', none: 'None', zones: 'Places',
    ui: 'Interface', uiEn: 'English', uiTarget: 'Same as the language', autoSpeak: 'Speak each new label', painter: 'Painterly view', cats: 'Show labels for',
    keys: 'WASD walk · mouse look · Shift run · Space jump · E use · R say it · K sketch · J journal · Tab settings · M map', listen: 'Listen', slow: 'Slowly', say: 'Say it',
    heard: 'Heard', correct: 'Well said!', again: 'Not quite. Listen and try again.', noMic: 'Speech recognition is not available in this browser.', collect: 'E · keep this word',
    kept: 'Kept in your journal', station: 'Learning station', read: 'Read or listen', question: 'Question', practice: 'Try the language', task: 'Your turn', review: 'Read it again', culture: 'Between languages and cultures',
    show: 'Show a possible answer', answer: 'A possible answer', check: 'Check', right: 'Right!', wrong: 'Not this one.', sketch: 'Sketch', draw: 'Draw', clear: 'Clear', save: 'Save to journal', saved: 'Saved',
    journal: 'Journal', words: 'Words', sketches: 'Sketches', done: 'Stations done', riddle: {listen: 'Listen and find it', find: 'Read and find it', say: 'Look and say it'},
    riddleHint: {listen: 'Press E when you are looking at it.', find: 'Press E when you are looking at it.', say: 'Press R and say the word.'}, solved: 'Solved!', next: 'Next stop', arrived: 'You are here',
    mix: 'Made with', target: 'target', measured: 'built', close: 'Close', write: 'Write here…', none2: 'Nothing yet.', loading: 'Building the city…', resume: 'Click to walk',
    riddlesLeft: 'riddles', quests: 'Quests', newQuest: 'New quest', homage: 'In the manner of', open: 'Use', stop: 'Stop'
  },
  it: {
    title: 'Mondo aperto', sub: 'Cammina in città e impara la lingua da ciò che ti circonda.', enter: 'Entra in città', city: 'Città', language: 'Lingua', level: 'Livello',
    levels: ['Primaria · pre-A1–A1', 'Secondaria di primo grado · A1–A2', 'Secondaria di secondo grado · A2–B1, B2'], focus: 'Obiettivo',
    focuses: {vocab: 'Parole', grammar: 'Grammatica', culture: 'Cultura', reading: 'Lettura'}, themes: 'Temi', all: 'Tutti', none: 'Nessuno', zones: 'Luoghi',
    ui: 'Interfaccia', uiEn: 'Inglese', uiTarget: 'Come la lingua', autoSpeak: 'Leggi ad alta voce ogni etichetta', painter: 'Vista pittorica', cats: 'Etichette per',
    keys: 'WASD cammina · mouse guarda · Maiusc corri · Spazio salta · E usa · R dillo · K schizzo · J diario · Tab impostazioni · M mappa', listen: 'Ascolta', slow: 'Piano', say: 'Dillo tu',
    heard: 'Ho sentito', correct: 'Detto bene!', again: 'Quasi. Ascolta e riprova.', noMic: 'Il riconoscimento vocale non è disponibile in questo browser.', collect: 'E · tieni questa parola',
    kept: 'Salvata nel diario', station: 'Postazione', read: 'Leggi o ascolta', question: 'Domanda', practice: 'Prova la lingua', task: 'Ora tocca a te', review: 'Rileggi o riascolta', culture: 'Tra lingue e culture',
    show: 'Mostra una risposta possibile', answer: 'Una risposta possibile', check: 'Verifica', right: 'Giusto!', wrong: 'Non è questa.', sketch: 'Schizzo', draw: 'Disegna', clear: 'Cancella', save: 'Salva nel diario', saved: 'Salvato',
    journal: 'Diario', words: 'Parole', sketches: 'Schizzi', done: 'Postazioni completate', riddle: {listen: 'Ascolta e trova', find: 'Leggi e trova', say: 'Guarda e di’'},
    riddleHint: {listen: 'Premi E quando lo guardi.', find: 'Premi E quando lo guardi.', say: 'Premi R e di’ la parola.'}, solved: 'Risolto!', next: 'Prossima tappa', arrived: 'Sei arrivato',
    mix: 'Fatto con', target: 'obiettivo', measured: 'costruito', close: 'Chiudi', write: 'Scrivi qui…', none2: 'Ancora niente.', loading: 'Costruisco la città…', resume: 'Clicca per camminare',
    riddlesLeft: 'indovinelli', quests: 'Percorsi', newQuest: 'Nuovo percorso', homage: 'Omaggio a', open: 'Usa', stop: 'Stop'
  },
  fr: {
    title: 'Monde ouvert', sub: 'Marche dans la ville et apprends la langue de ce qui t’entoure.', enter: 'Entrer dans la ville', city: 'Ville', language: 'Langue', level: 'Niveau',
    levels: ['École primaire · pré-A1–A1', 'Secondaire, premier cycle · A1–A2', 'Secondaire, second cycle · A2–B1, B2'], focus: 'Objectif',
    focuses: {vocab: 'Mots', grammar: 'Grammaire', culture: 'Culture', reading: 'Lecture'}, themes: 'Thèmes', all: 'Tous', none: 'Aucun', zones: 'Lieux',
    ui: 'Interface', uiEn: 'Anglais', uiTarget: 'Comme la langue', autoSpeak: 'Lire chaque nouvelle étiquette', painter: 'Vue de peintre', cats: 'Étiquettes pour',
    keys: 'WASD marcher · souris regarder · Maj courir · Espace sauter · E utiliser · R dis-le · K croquis · J journal · Tab réglages · M carte', listen: 'Écouter', slow: 'Lentement', say: 'Dis-le',
    heard: 'J’ai entendu', correct: 'Bien dit !', again: 'Presque. Écoute et réessaie.', noMic: 'La reconnaissance vocale n’est pas disponible dans ce navigateur.', collect: 'E · garder ce mot',
    kept: 'Gardé dans ton journal', station: 'Poste d’apprentissage', read: 'Lis ou écoute', question: 'Question', practice: 'Entraîne-toi', task: 'À toi de jouer', review: 'Relis ou réécoute', culture: 'Entre langues et cultures',
    show: 'Voir une réponse possible', answer: 'Une réponse possible', check: 'Vérifier', right: 'Juste !', wrong: 'Pas celle-ci.', sketch: 'Croquis', draw: 'Dessine', clear: 'Effacer', save: 'Garder dans le journal', saved: 'Gardé',
    journal: 'Journal', words: 'Mots', sketches: 'Croquis', done: 'Postes terminés', riddle: {listen: 'Écoute et trouve', find: 'Lis et trouve', say: 'Regarde et dis'},
    riddleHint: {listen: 'Appuie sur E quand tu le regardes.', find: 'Appuie sur E quand tu le regardes.', say: 'Appuie sur R et dis le mot.'}, solved: 'Résolu !', next: 'Prochaine étape', arrived: 'Tu es arrivé',
    mix: 'Fait avec', target: 'cible', measured: 'construit', close: 'Fermer', write: 'Écris ici…', none2: 'Rien pour l’instant.', loading: 'Je construis la ville…', resume: 'Clique pour marcher',
    riddlesLeft: 'énigmes', quests: 'Parcours', newQuest: 'Nouveau parcours', homage: 'Hommage à', open: 'Utiliser', stop: 'Stop'
  },
  es: {
    title: 'Mundo abierto', sub: 'Camina por la ciudad y aprende la lengua de lo que te rodea.', enter: 'Entrar en la ciudad', city: 'Ciudad', language: 'Lengua', level: 'Nivel',
    levels: ['Primaria · pre-A1–A1', 'Secundaria inicial · A1–A2', 'Secundaria superior · A2–B1, B2'], focus: 'Objetivo',
    focuses: {vocab: 'Palabras', grammar: 'Gramática', culture: 'Cultura', reading: 'Lectura'}, themes: 'Temas', all: 'Todos', none: 'Ninguno', zones: 'Lugares',
    ui: 'Interfaz', uiEn: 'Inglés', uiTarget: 'Como la lengua', autoSpeak: 'Leer en voz alta cada etiqueta', painter: 'Vista de pintor', cats: 'Etiquetas de',
    keys: 'WASD caminar · ratón mirar · Mayús correr · Espacio saltar · E usar · R dilo · K boceto · J diario · Tab ajustes · M mapa', listen: 'Escuchar', slow: 'Despacio', say: 'Dilo tú',
    heard: 'He oído', correct: '¡Bien dicho!', again: 'Casi. Escucha y vuelve a intentarlo.', noMic: 'El reconocimiento de voz no está disponible en este navegador.', collect: 'E · guardar esta palabra',
    kept: 'Guardada en tu diario', station: 'Punto de aprendizaje', read: 'Lee o escucha', question: 'Pregunta', practice: 'Practica la lengua', task: 'Ahora te toca', review: 'Vuelve a leer', culture: 'Entre lenguas y culturas',
    show: 'Ver una respuesta posible', answer: 'Una respuesta posible', check: 'Comprobar', right: '¡Correcto!', wrong: 'Esta no.', sketch: 'Boceto', draw: 'Dibuja', clear: 'Borrar', save: 'Guardar en el diario', saved: 'Guardado',
    journal: 'Diario', words: 'Palabras', sketches: 'Bocetos', done: 'Puntos completados', riddle: {listen: 'Escucha y encuentra', find: 'Lee y encuentra', say: 'Mira y di'},
    riddleHint: {listen: 'Pulsa E cuando lo estés mirando.', find: 'Pulsa E cuando lo estés mirando.', say: 'Pulsa R y di la palabra.'}, solved: '¡Resuelto!', next: 'Próxima parada', arrived: 'Has llegado',
    mix: 'Hecho con', target: 'objetivo', measured: 'construido', close: 'Cerrar', write: 'Escribe aquí…', none2: 'Todavía nada.', loading: 'Construyendo la ciudad…', resume: 'Haz clic para caminar',
    riddlesLeft: 'adivinanzas', quests: 'Recorridos', newQuest: 'Nuevo recorrido', homage: 'Homenaje a', open: 'Usar', stop: 'Parar'
  },
  de: {
    title: 'Offene Welt', sub: 'Geh durch die Stadt und lerne die Sprache von allem, was dich umgibt.', enter: 'In die Stadt', city: 'Stadt', language: 'Sprache', level: 'Niveau',
    levels: ['Grundschule · vor A1–A1', 'Sekundarstufe I · A1–A2', 'Sekundarstufe II · A2–B1, B2'], focus: 'Schwerpunkt',
    focuses: {vocab: 'Wörter', grammar: 'Grammatik', culture: 'Kultur', reading: 'Lesen'}, themes: 'Themen', all: 'Alle', none: 'Keine', zones: 'Orte',
    ui: 'Oberfläche', uiEn: 'Englisch', uiTarget: 'Wie die Sprache', autoSpeak: 'Jedes neue Schild vorlesen', painter: 'Malerische Ansicht', cats: 'Schilder für',
    keys: 'WASD gehen · Maus schauen · Umschalt rennen · Leertaste springen · E benutzen · R sag es · K Skizze · J Tagebuch · Tab Einstellungen · M Karte', listen: 'Anhören', slow: 'Langsam', say: 'Sag es',
    heard: 'Gehört', correct: 'Gut gesagt!', again: 'Fast. Hör zu und versuch es noch einmal.', noMic: 'Spracherkennung gibt es in diesem Browser nicht.', collect: 'E · Wort behalten',
    kept: 'Im Tagebuch gespeichert', station: 'Lernstation', read: 'Lies oder hör zu', question: 'Frage', practice: 'Übe die Sprache', task: 'Jetzt bist du dran', review: 'Lies noch einmal', culture: 'Zwischen Sprachen und Kulturen',
    show: 'Mögliche Antwort zeigen', answer: 'Eine mögliche Antwort', check: 'Prüfen', right: 'Richtig!', wrong: 'Das ist es nicht.', sketch: 'Skizze', draw: 'Zeichne', clear: 'Löschen', save: 'Im Tagebuch speichern', saved: 'Gespeichert',
    journal: 'Tagebuch', words: 'Wörter', sketches: 'Skizzen', done: 'Erledigte Stationen', riddle: {listen: 'Hör zu und finde es', find: 'Lies und finde es', say: 'Schau und sag es'},
    riddleHint: {listen: 'Drück E, wenn du es anschaust.', find: 'Drück E, wenn du es anschaust.', say: 'Drück R und sag das Wort.'}, solved: 'Gelöst!', next: 'Nächster Halt', arrived: 'Du bist da',
    mix: 'Gemacht mit', target: 'Ziel', measured: 'gebaut', close: 'Schließen', write: 'Schreib hier…', none2: 'Noch nichts.', loading: 'Die Stadt wird gebaut…', resume: 'Klicken zum Gehen',
    riddlesLeft: 'Rätsel', quests: 'Wege', newQuest: 'Neuer Weg', homage: 'Hommage an', open: 'Benutzen', stop: 'Stopp'
  }
};

/* the world's own words: signs, directions, numbers. Always in the target language. */
const WORLD = {
  it: {dirs: ['nord', 'nord-est', 'est', 'sud-est', 'sud', 'sud-ovest', 'ovest', 'nord-ovest'], turn: {left: 'gira a sinistra', right: 'gira a destra', ahead: 'vai dritto', back: 'torna indietro'},
       go: (place, dir, m) => `Vai verso ${place}: ${dir}, ${m} metri`, here: place => `Eccoti: ${place}!`, menu: 'Menù', specials: 'Piatti del giorno', timetable: 'Partenze', to: 'Destinazione', at: 'Ora', plat: 'Binario',
       kg: 'al kg', each: 'cad.', offers: 'Offerte', ingredients: 'Ingredienti', recipe: 'Ricetta', aisle: 'Corsia', festival: 'Festa di quartiere', form: 'Modulo di richiesta', services: 'Servizi al cittadino', pharmacy: 'Orari: 8.30–19.30',
       school: 'Orario delle lezioni', days: ['lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì'], subjects: ['italiano', 'matematica', 'scienze', 'storia', 'arte', 'musica'], welcome: 'Benvenuti', bill: 'Il conto, per favore'},
  fr: {dirs: ['nord', 'nord-est', 'est', 'sud-est', 'sud', 'sud-ouest', 'ouest', 'nord-ouest'], turn: {left: 'tourne à gauche', right: 'tourne à droite', ahead: 'va tout droit', back: 'fais demi-tour'},
       go: (place, dir, m) => `Va vers ${place} : ${dir}, ${m} mètres`, here: place => `Te voilà : ${place} !`, menu: 'Carte', specials: 'Plats du jour', timetable: 'Départs', to: 'Destination', at: 'Heure', plat: 'Voie',
       kg: 'le kg', each: 'pièce', offers: 'Promotions', ingredients: 'Ingrédients', recipe: 'Recette', aisle: 'Rayon', festival: 'Fête de quartier', form: 'Formulaire de demande', services: 'Services aux habitants', pharmacy: 'Horaires : 8 h 30–19 h 30',
       school: 'Emploi du temps', days: ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi'], subjects: ['français', 'mathématiques', 'sciences', 'histoire', 'arts', 'musique'], welcome: 'Bienvenue', bill: 'L’addition, s’il vous plaît'},
  es: {dirs: ['norte', 'noreste', 'este', 'sureste', 'sur', 'suroeste', 'oeste', 'noroeste'], turn: {left: 'gira a la izquierda', right: 'gira a la derecha', ahead: 'sigue recto', back: 'da la vuelta'},
       go: (place, dir, m) => `Ve hacia ${place}: ${dir}, ${m} metros`, here: place => `¡Ya has llegado: ${place}!`, menu: 'Carta', specials: 'Menú del día', timetable: 'Salidas', to: 'Destino', at: 'Hora', plat: 'Andén',
       kg: 'el kg', each: 'unidad', offers: 'Ofertas', ingredients: 'Ingredientes', recipe: 'Receta', aisle: 'Pasillo', festival: 'Fiesta del barrio', form: 'Formulario de solicitud', services: 'Servicios a la ciudadanía', pharmacy: 'Horario: 8:30–19:30',
       school: 'Horario de clases', days: ['lunes', 'martes', 'miércoles', 'jueves', 'viernes'], subjects: ['lengua', 'matemáticas', 'ciencias', 'historia', 'plástica', 'música'], welcome: 'Bienvenidos', bill: 'La cuenta, por favor'},
  de: {dirs: ['Norden', 'Nordosten', 'Osten', 'Südosten', 'Süden', 'Südwesten', 'Westen', 'Nordwesten'], turn: {left: 'biege links ab', right: 'biege rechts ab', ahead: 'geh geradeaus', back: 'dreh um'},
       go: (place, dir, m) => `Ziel: ${place} – Richtung ${dir}, ${m} Meter`, here: place => `Du bist da: ${place}!`, menu: 'Speisekarte', specials: 'Tagesgerichte', timetable: 'Abfahrt', to: 'Ziel', at: 'Zeit', plat: 'Gleis',
       kg: 'pro kg', each: 'Stück', offers: 'Angebote', ingredients: 'Zutaten', recipe: 'Rezept', aisle: 'Gang', festival: 'Stadtteilfest', form: 'Antragsformular', services: 'Bürgerservice', pharmacy: 'Öffnungszeiten: 8.30–19.30',
       school: 'Stundenplan', days: ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag'], subjects: ['Deutsch', 'Mathe', 'Naturkunde', 'Geschichte', 'Kunst', 'Musik'], welcome: 'Willkommen', bill: 'Die Rechnung, bitte'}
};
const LOCALE = {it: 'it-IT', fr: 'fr-FR', es: 'es-ES', de: 'de-DE'};
const RECIPES = {   // ingredients by lexicon key; the names come from the lexicon in the chosen language
  risotto: ['cheese', 'water', 'tomato'], croissant: ['bread', 'cheese'], pretzel: ['bread', 'water'], paella: ['fish', 'tomato', 'lemon', 'water'], laeckerli: ['bread', 'orange', 'lemon'],
  sachertorte: ['bread', 'orange', 'coffee'], pasta: ['tomato', 'cheese', 'water'], soup: ['tomato', 'water', 'bread'], salad: ['tomato', 'lemon', 'cheese'], icecream: ['lemon', 'orange', 'apple']
};
