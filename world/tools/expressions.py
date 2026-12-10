#!/usr/bin/env python3
"""Builds data/expressions.json: 200 everyday expressions for each place, in each language.

Each place's 200 are made of, in this order of priority:
  1. lines written for that place (ZONE, 12 each), e.g. at the station "Which platform?";
  2. place frames filled with the place itself (PLACE_FRAMES), e.g. "See you at the market!";
  3. object frames filled with the words found there (OBJ_FRAMES), e.g. "I'm looking for the scales.";
  4. everyday expressions everyone uses anywhere (GENERAL, 150): greetings, courtesy, time, weather…
until there are exactly 200. Every row is written in all four languages side by side, so the four
lists stay parallel (expression k means the same thing in en, it, fr and de).

The frames are chosen so no agreement is needed: the noun keeps its definite article and is the
object of the verb (German turns "der" into "den"), never the subject of a verb that would agree.

  python3 tools/expressions.py          # reads data/world.json, writes data/expressions.json
"""
import json, os, random

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LANGS = ['en', 'it', 'fr', 'de']
PER = 200

GENERAL = [
    ("Good morning!", "Buongiorno!", "Bonjour !", "Guten Morgen!"),
    ("Good evening!", "Buonasera!", "Bonsoir !", "Guten Abend!"),
    ("Hi, how are you?", "Ciao, come stai?", "Salut, ça va ?", "Hallo, wie geht's?"),
    ("Very well, thanks. And you?", "Molto bene, grazie. E tu?", "Très bien, merci. Et toi ?", "Sehr gut, danke. Und dir?"),
    ("Not bad, thanks.", "Non c'è male, grazie.", "Pas mal, merci.", "Nicht schlecht, danke."),
    ("Nice to meet you.", "Piacere di conoscerti.", "Enchanté.", "Freut mich."),
    ("What's your name?", "Come ti chiami?", "Comment tu t'appelles ?", "Wie heißt du?"),
    ("My name is Luca.", "Mi chiamo Luca.", "Je m'appelle Luca.", "Ich heiße Luca."),
    ("Where are you from?", "Di dove sei?", "Tu viens d'où ?", "Woher kommst du?"),
    ("I come from Italy.", "Vengo dall'Italia.", "Je viens d'Italie.", "Ich komme aus Italien."),
    ("How old are you?", "Quanti anni hai?", "Tu as quel âge ?", "Wie alt bist du?"),
    ("I'm twelve years old.", "Ho dodici anni.", "J'ai douze ans.", "Ich bin zwölf Jahre alt."),
    ("Please.", "Per favore.", "S'il vous plaît.", "Bitte."),
    ("Thank you very much!", "Grazie mille!", "Merci beaucoup !", "Vielen Dank!"),
    ("You're welcome.", "Prego.", "De rien.", "Gern geschehen."),
    ("Excuse me.", "Scusi.", "Excusez-moi.", "Entschuldigung."),
    ("Sorry!", "Scusa!", "Pardon !", "Tut mir leid!"),
    ("No problem.", "Nessun problema.", "Pas de problème.", "Kein Problem."),
    ("See you later!", "A dopo!", "À plus tard !", "Bis später!"),
    ("See you tomorrow!", "A domani!", "À demain !", "Bis morgen!"),
    ("Goodbye!", "Arrivederci!", "Au revoir !", "Auf Wiedersehen!"),
    ("Have a nice day!", "Buona giornata!", "Bonne journée !", "Schönen Tag noch!"),
    ("Have a good weekend!", "Buon fine settimana!", "Bon week-end !", "Schönes Wochenende!"),
    ("Yes, of course.", "Sì, certo.", "Oui, bien sûr.", "Ja, natürlich."),
    ("No, thank you.", "No, grazie.", "Non, merci.", "Nein, danke."),
    ("Maybe.", "Forse.", "Peut-être.", "Vielleicht."),
    ("I don't know.", "Non lo so.", "Je ne sais pas.", "Ich weiß nicht."),
    ("I don't understand.", "Non capisco.", "Je ne comprends pas.", "Ich verstehe nicht."),
    ("Can you repeat, please?", "Puoi ripetere, per favore?", "Tu peux répéter, s'il te plaît ?", "Kannst du das bitte wiederholen?"),
    ("Can you speak more slowly?", "Puoi parlare più lentamente?", "Tu peux parler plus lentement ?", "Kannst du langsamer sprechen?"),
    ("What does it mean?", "Che cosa significa?", "Qu'est-ce que ça veut dire ?", "Was bedeutet das?"),
    ("How do you say it?", "Come si dice?", "Comment on dit ?", "Wie sagt man das?"),
    ("I speak a little.", "Parlo un po'.", "Je parle un peu.", "Ich spreche ein bisschen."),
    ("I'm learning.", "Sto imparando.", "J'apprends.", "Ich lerne."),
    ("What time is it?", "Che ore sono?", "Quelle heure est-il ?", "Wie spät ist es?"),
    ("It's ten o'clock.", "Sono le dieci.", "Il est dix heures.", "Es ist zehn Uhr."),
    ("It's half past three.", "Sono le tre e mezza.", "Il est trois heures et demie.", "Es ist halb vier."),
    ("What day is it today?", "Che giorno è oggi?", "On est quel jour aujourd'hui ?", "Welcher Tag ist heute?"),
    ("Today is Monday.", "Oggi è lunedì.", "Aujourd'hui, c'est lundi.", "Heute ist Montag."),
    ("Tomorrow is Saturday.", "Domani è sabato.", "Demain, c'est samedi.", "Morgen ist Samstag."),
    ("What's the weather like?", "Che tempo fa?", "Quel temps fait-il ?", "Wie ist das Wetter?"),
    ("The sun is shining.", "C'è il sole.", "Il y a du soleil.", "Die Sonne scheint."),
    ("It's raining.", "Piove.", "Il pleut.", "Es regnet."),
    ("It's cold today.", "Oggi fa freddo.", "Il fait froid aujourd'hui.", "Heute ist es kalt."),
    ("It's very hot!", "Fa molto caldo!", "Il fait très chaud !", "Es ist sehr heiß!"),
    ("It's windy.", "C'è vento.", "Il y a du vent.", "Es ist windig."),
    ("I'm hungry.", "Ho fame.", "J'ai faim.", "Ich habe Hunger."),
    ("I'm thirsty.", "Ho sete.", "J'ai soif.", "Ich habe Durst."),
    ("I'm sleepy.", "Ho sonno.", "J'ai sommeil.", "Ich bin müde."),
    ("I'm in a good mood!", "Sono di buon umore!", "Je suis de bonne humeur !", "Ich habe gute Laune!"),
    ("I like it a lot.", "Mi piace molto.", "Ça me plaît beaucoup.", "Das gefällt mir sehr."),
    ("I don't like it.", "Non mi piace.", "Ça ne me plaît pas.", "Das gefällt mir nicht."),
    ("How beautiful!", "Che bello!", "Que c'est beau !", "Wie schön!"),
    ("Great!", "Fantastico!", "Génial !", "Super!"),
    ("Really?", "Davvero?", "Vraiment ?", "Wirklich?"),
    ("That's right.", "È giusto.", "C'est juste.", "Das stimmt."),
    ("Wait a moment, please.", "Aspetta un momento, per favore.", "Attends un moment, s'il te plaît.", "Warte bitte einen Moment."),
    ("Let's go!", "Andiamo!", "Allons-y !", "Los geht's!"),
    ("Come with me!", "Vieni con me!", "Viens avec moi !", "Komm mit!"),
    ("Where are we?", "Dove siamo?", "Où sommes-nous ?", "Wo sind wir?"),
    ("Where is the exit?", "Dov'è l'uscita?", "Où est la sortie ?", "Wo ist der Ausgang?"),
    ("Where is the toilet?", "Dov'è il bagno?", "Où sont les toilettes ?", "Wo ist die Toilette?"),
    ("Is it far?", "È lontano?", "C'est loin ?", "Ist es weit?"),
    ("It's near here.", "È qui vicino.", "C'est tout près.", "Es ist hier in der Nähe."),
    ("Go straight on.", "Vai sempre dritto.", "Va tout droit.", "Geh geradeaus."),
    ("Turn left.", "Gira a sinistra.", "Tourne à gauche.", "Bieg links ab."),
    ("Turn right.", "Gira a destra.", "Tourne à droite.", "Bieg rechts ab."),
    ("It's on the left.", "È a sinistra.", "C'est à gauche.", "Es ist links."),
    ("It's on the right.", "È a destra.", "C'est à droite.", "Es ist rechts."),
    ("Can you help me?", "Mi puoi aiutare?", "Tu peux m'aider ?", "Kannst du mir helfen?"),
    ("I can't find the way.", "Non trovo la strada.", "Je ne trouve pas le chemin.", "Ich finde den Weg nicht."),
    ("How much is it?", "Quanto costa?", "Combien ça coûte ?", "Wie viel kostet das?"),
    ("It's too expensive.", "È troppo caro.", "C'est trop cher.", "Das ist zu teuer."),
    ("It's cheap.", "È economico.", "Ce n'est pas cher.", "Das ist billig."),
    ("Can I pay by card?", "Posso pagare con la carta?", "Je peux payer par carte ?", "Kann ich mit Karte zahlen?"),
    ("Here you are.", "Ecco a te.", "Voilà.", "Bitte schön."),
    ("What would you like?", "Che cosa vuoi?", "Qu'est-ce que tu veux ?", "Was möchtest du?"),
    ("I'd like a glass of water.", "Vorrei un bicchiere d'acqua.", "Je voudrais un verre d'eau.", "Ich möchte ein Glas Wasser."),
    ("What is this?", "Che cos'è?", "Qu'est-ce que c'est ?", "Was ist das?"),
    ("Who is it?", "Chi è?", "Qui est-ce ?", "Wer ist das?"),
    ("Why?", "Perché?", "Pourquoi ?", "Warum?"),
    ("Because it's late.", "Perché è tardi.", "Parce qu'il est tard.", "Weil es spät ist."),
    ("When do we meet?", "Quando ci vediamo?", "On se voit quand ?", "Wann treffen wir uns?"),
    ("At five o'clock.", "Alle cinque.", "À cinq heures.", "Um fünf Uhr."),
    ("I'm on my way.", "Sto arrivando.", "J'arrive.", "Ich komme gleich."),
    ("Sorry I'm late.", "Scusa il ritardo.", "Pardon pour le retard.", "Entschuldige die Verspätung."),
    ("Do you have a minute?", "Hai un minuto?", "Tu as une minute ?", "Hast du eine Minute?"),
    ("What are you doing?", "Che cosa fai?", "Qu'est-ce que tu fais ?", "Was machst du?"),
    ("I'm going for a walk.", "Faccio una passeggiata.", "Je fais une promenade.", "Ich gehe spazieren."),
    ("Do you want to come?", "Vuoi venire?", "Tu veux venir ?", "Willst du mitkommen?"),
    ("Good idea!", "Buona idea!", "Bonne idée !", "Gute Idee!"),
    ("I agree.", "Sono d'accordo.", "Je suis d'accord.", "Ich bin einverstanden."),
    ("I don't agree.", "Non sono d'accordo.", "Je ne suis pas d'accord.", "Ich bin nicht einverstanden."),
    ("Have fun!", "Divertiti!", "Amuse-toi bien !", "Viel Spaß!"),
    ("Good luck!", "Buona fortuna!", "Bonne chance !", "Viel Glück!"),
    ("Happy birthday!", "Buon compleanno!", "Joyeux anniversaire !", "Alles Gute zum Geburtstag!"),
    ("Congratulations!", "Complimenti!", "Félicitations !", "Herzlichen Glückwunsch!"),
    ("Enjoy your meal!", "Buon appetito!", "Bon appétit !", "Guten Appetit!"),
    ("Cheers!", "Cin cin!", "Santé !", "Prost!"),
    ("Bless you!", "Salute!", "À tes souhaits !", "Gesundheit!"),
    ("Be careful!", "Attenzione!", "Attention !", "Vorsicht!"),
    ("Hurry up!", "Sbrigati!", "Dépêche-toi !", "Beeil dich!"),
    ("Slowly, please.", "Piano, per favore.", "Doucement, s'il te plaît.", "Langsam, bitte."),
    ("I'm here!", "Ci sono!", "Je suis là !", "Ich bin da!"),
    ("Can we go?", "Possiamo andare?", "On peut y aller ?", "Können wir gehen?"),
    ("Look!", "Guarda!", "Regarde !", "Schau mal!"),
    ("Listen!", "Ascolta!", "Écoute !", "Hör mal!"),
    ("Do you have a pen?", "Hai una penna?", "Tu as un stylo ?", "Hast du einen Stift?"),
    ("Can I come in?", "Posso entrare?", "Je peux entrer ?", "Darf ich reinkommen?"),
    ("Come in!", "Avanti!", "Entrez !", "Herein!"),
    ("Sit down, please.", "Siediti, per favore.", "Assieds-toi, s'il te plaît.", "Setz dich bitte."),
    ("Open the door, please.", "Apri la porta, per favore.", "Ouvre la porte, s'il te plaît.", "Mach bitte die Tür auf."),
    ("Close the window, please.", "Chiudi la finestra, per favore.", "Ferme la fenêtre, s'il te plaît.", "Mach bitte das Fenster zu."),
    ("It's my turn.", "Tocca a me.", "C'est mon tour.", "Ich bin dran."),
    ("It's your turn.", "Tocca a te.", "C'est ton tour.", "Du bist dran."),
    ("One moment!", "Un attimo!", "Un instant !", "Einen Moment!"),
    ("I have a question.", "Ho una domanda.", "J'ai une question.", "Ich habe eine Frage."),
    ("What do you think?", "Che ne pensi?", "Qu'est-ce que tu en penses ?", "Was meinst du?"),
    ("I think so.", "Penso di sì.", "Je pense que oui.", "Ich glaube schon."),
    ("I don't think so.", "Penso di no.", "Je ne pense pas.", "Ich glaube nicht."),
    ("It doesn't matter.", "Non importa.", "Ce n'est pas grave.", "Das macht nichts."),
    ("It's easy.", "È facile.", "C'est facile.", "Das ist leicht."),
    ("It's difficult.", "È difficile.", "C'est difficile.", "Das ist schwierig."),
    ("I have an idea.", "Ho un'idea.", "J'ai une idée.", "Ich habe eine Idee."),
    ("What a pity!", "Che peccato!", "Dommage !", "Schade!"),
    ("Everything is fine.", "Va tutto bene.", "Tout va bien.", "Alles ist gut."),
    ("Where do you live?", "Dove abiti?", "Tu habites où ?", "Wo wohnst du?"),
    ("I live in a small town.", "Abito in una piccola città.", "J'habite dans une petite ville.", "Ich wohne in einer kleinen Stadt."),
    ("Do you have brothers or sisters?", "Hai fratelli o sorelle?", "Tu as des frères et sœurs ?", "Hast du Geschwister?"),
    ("I have a sister.", "Ho una sorella.", "J'ai une sœur.", "Ich habe eine Schwester."),
    ("What's your phone number?", "Qual è il tuo numero di telefono?", "Quel est ton numéro de téléphone ?", "Wie ist deine Telefonnummer?"),
    ("What do you like doing?", "Che cosa ti piace fare?", "Qu'est-ce que tu aimes faire ?", "Was machst du gern?"),
    ("I like reading.", "Mi piace leggere.", "J'aime lire.", "Ich lese gern."),
    ("I like playing football.", "Mi piace giocare a calcio.", "J'aime jouer au foot.", "Ich spiele gern Fußball."),
    ("My favourite colour is blue.", "Il mio colore preferito è il blu.", "Ma couleur préférée est le bleu.", "Meine Lieblingsfarbe ist Blau."),
    ("Let's take a photo!", "Facciamo una foto!", "On prend une photo !", "Machen wir ein Foto!"),
    ("Smile!", "Sorridi!", "Souris !", "Lächeln!"),
    ("It's time to go.", "È ora di andare.", "Il est temps de partir.", "Es ist Zeit zu gehen."),
    ("I'll be right back.", "Torno subito.", "Je reviens tout de suite.", "Ich bin gleich zurück."),
    ("What's new?", "Che c'è di nuovo?", "Quoi de neuf ?", "Was gibt's Neues?"),
    ("Just a little.", "Solo un po'.", "Juste un peu.", "Nur ein bisschen."),
    ("Not now.", "Non adesso.", "Pas maintenant.", "Nicht jetzt."),
    ("Here it is!", "Eccolo!", "Le voilà !", "Da ist es!"),
    ("What's happening?", "Che succede?", "Qu'est-ce qui se passe ?", "Was ist los?"),
    ("I'm cold.", "Ho freddo.", "J'ai froid.", "Mir ist kalt."),
    ("I'm hot.", "Ho caldo.", "J'ai chaud.", "Mir ist warm."),
    ("Me too!", "Anch'io!", "Moi aussi !", "Ich auch!"),
    ("Let's start!", "Cominciamo!", "On commence !", "Fangen wir an!"),
    ("Welcome!", "Benvenuti!", "Bienvenue !", "Willkommen!"),
]

ZONE = {
    'forest': [
        ("Let's walk in the woods.", "Facciamo una passeggiata nel bosco.", "On se promène dans la forêt.", "Wir gehen im Wald spazieren."),
        ("Listen to the birds!", "Ascolta gli uccelli!", "Écoute les oiseaux !", "Hör mal die Vögel!"),
        ("The trees are very tall.", "Gli alberi sono altissimi.", "Les arbres sont très grands.", "Die Bäume sind sehr hoch."),
        ("Don't pick the mushrooms!", "Non raccogliere i funghi!", "Ne cueille pas les champignons !", "Pflück die Pilze nicht!"),
        ("Where does this path go?", "Dove va questo sentiero?", "Où va ce chemin ?", "Wohin führt dieser Weg?"),
        ("It smells of pine here.", "Qui c'è profumo di pino.", "Ça sent le pin ici.", "Hier riecht es nach Kiefern."),
        ("I can see a squirrel!", "Vedo uno scoiattolo!", "Je vois un écureuil !", "Ich sehe ein Eichhörnchen!"),
        ("It's cool in the shade.", "All'ombra fa fresco.", "Il fait frais à l'ombre.", "Im Schatten ist es kühl."),
        ("Let's follow the path.", "Seguiamo il sentiero.", "Suivons le sentier.", "Folgen wir dem Weg."),
        ("Quiet, there's a deer!", "Silenzio, c'è un cervo!", "Silence, il y a un cerf !", "Leise, da ist ein Hirsch!"),
        ("The leaves are green and yellow.", "Le foglie sono verdi e gialle.", "Les feuilles sont vertes et jaunes.", "Die Blätter sind grün und gelb."),
        ("Let's have a picnic here.", "Facciamo un picnic qui.", "On fait un pique-nique ici.", "Machen wir hier ein Picknick."),
    ],
    'park': [
        ("Let's sit on the bench.", "Sediamoci sulla panchina.", "Asseyons-nous sur le banc.", "Setzen wir uns auf die Bank."),
        ("The children are playing.", "I bambini giocano.", "Les enfants jouent.", "Die Kinder spielen."),
        ("Can I play too?", "Posso giocare anch'io?", "Je peux jouer aussi ?", "Darf ich mitspielen?"),
        ("Throw me the ball!", "Lanciami la palla!", "Lance-moi le ballon !", "Wirf mir den Ball zu!"),
        ("The flowers are beautiful.", "I fiori sono bellissimi.", "Les fleurs sont très belles.", "Die Blumen sind wunderschön."),
        ("Don't walk on the grass.", "Non camminare sull'erba.", "Ne marche pas sur la pelouse.", "Nicht auf dem Rasen laufen."),
        ("The park opens at eight.", "Il parco apre alle otto.", "Le parc ouvre à huit heures.", "Der Park öffnet um acht Uhr."),
        ("Let's feed the ducks.", "Diamo da mangiare alle anatre.", "On donne à manger aux canards.", "Wir füttern die Enten."),
        ("I'm going on the swing.", "Vado sull'altalena.", "Je vais sur la balançoire.", "Ich gehe auf die Schaukel."),
        ("Let's meet at the fountain.", "Ci vediamo alla fontana.", "On se retrouve à la fontaine.", "Wir treffen uns am Brunnen."),
        ("My dog loves this park.", "Il mio cane adora questo parco.", "Mon chien adore ce parc.", "Mein Hund liebt diesen Park."),
        ("Shall we have a race?", "Facciamo una gara?", "On fait la course ?", "Machen wir ein Wettrennen?"),
    ],
    'beach': [
        ("The water is warm!", "L'acqua è calda!", "L'eau est chaude !", "Das Wasser ist warm!"),
        ("Let's go for a swim.", "Andiamo a fare il bagno.", "Allons nous baigner.", "Gehen wir schwimmen."),
        ("Put some sun cream on!", "Metti la crema solare!", "Mets de la crème solaire !", "Nimm Sonnencreme!"),
        ("I'm building a sandcastle.", "Faccio un castello di sabbia.", "Je fais un château de sable.", "Ich baue eine Sandburg."),
        ("The sand is very hot.", "La sabbia scotta.", "Le sable est brûlant.", "Der Sand ist sehr heiß."),
        ("Can we rent a beach umbrella?", "Possiamo noleggiare un ombrellone?", "On peut louer un parasol ?", "Können wir einen Sonnenschirm mieten?"),
        ("Look at the waves!", "Guarda le onde!", "Regarde les vagues !", "Schau dir die Wellen an!"),
        ("I've found a shell.", "Ho trovato una conchiglia.", "J'ai trouvé un coquillage.", "Ich habe eine Muschel gefunden."),
        ("Let's have an ice cream.", "Prendiamo un gelato.", "On prend une glace.", "Wir essen ein Eis."),
        ("Don't swim too far!", "Non nuotare troppo lontano!", "Ne nage pas trop loin !", "Schwimm nicht zu weit raus!"),
        ("The sea is calm today.", "Oggi il mare è calmo.", "La mer est calme aujourd'hui.", "Das Meer ist heute ruhig."),
        ("Where's my towel?", "Dov'è il mio asciugamano?", "Où est ma serviette ?", "Wo ist mein Handtuch?"),
    ],
    'hill': [
        ("What a view!", "Che panorama!", "Quelle vue !", "Was für eine Aussicht!"),
        ("The climb is steep.", "La salita è ripida.", "La montée est raide.", "Der Aufstieg ist steil."),
        ("I can see the whole village.", "Vedo tutto il paese.", "Je vois tout le village.", "Ich sehe das ganze Dorf."),
        ("Let's rest for a moment.", "Riposiamo un momento.", "Reposons-nous un moment.", "Ruhen wir uns kurz aus."),
        ("The windmill is turning.", "Il mulino gira.", "Le moulin tourne.", "Die Windmühle dreht sich."),
        ("It's windy up here.", "Quassù c'è vento.", "Il y a du vent là-haut.", "Hier oben ist es windig."),
        ("How high is the hill?", "Quanto è alta la collina?", "Quelle est la hauteur de la colline ?", "Wie hoch ist der Hügel?"),
        ("Look, the sea is over there!", "Guarda, laggiù c'è il mare!", "Regarde, la mer est là-bas !", "Schau, da hinten ist das Meer!"),
        ("My legs are tired.", "Ho le gambe stanche.", "J'ai mal aux jambes.", "Meine Beine sind müde."),
        ("We're almost at the top.", "Siamo quasi in cima.", "On est presque au sommet.", "Wir sind fast oben."),
        ("Let's take a photo from here.", "Facciamo una foto da qui.", "On prend une photo d'ici.", "Machen wir von hier ein Foto."),
        ("The sunset is beautiful.", "Il tramonto è bellissimo.", "Le coucher de soleil est magnifique.", "Der Sonnenuntergang ist wunderschön."),
    ],
    'river': [
        ("The water is clear.", "L'acqua è limpida.", "L'eau est claire.", "Das Wasser ist klar."),
        ("Let's cross the bridge.", "Attraversiamo il ponte.", "Traversons le pont.", "Gehen wir über die Brücke."),
        ("There are fish in the river.", "Ci sono pesci nel fiume.", "Il y a des poissons dans la rivière.", "Im Fluss gibt es Fische."),
        ("Can we go by boat?", "Possiamo andare in barca?", "On peut y aller en bateau ?", "Können wir mit dem Boot fahren?"),
        ("The current is strong.", "La corrente è forte.", "Le courant est fort.", "Die Strömung ist stark."),
        ("Don't lean out too far!", "Non sporgerti!", "Ne te penche pas !", "Lehn dich nicht so weit vor!"),
        ("Let's walk along the river.", "Camminiamo lungo il fiume.", "Marchons le long de la rivière.", "Gehen wir am Fluss entlang."),
        ("Where does the river go?", "Dove va il fiume?", "Où va la rivière ?", "Wohin fließt der Fluss?"),
        ("It flows into the sea.", "Sfocia nel mare.", "Elle se jette dans la mer.", "Er fließt ins Meer."),
        ("I can hear the water.", "Sento l'acqua.", "J'entends l'eau.", "Ich höre das Wasser."),
        ("There's a duck on the water.", "C'è un'anatra sull'acqua.", "Il y a un canard sur l'eau.", "Da ist eine Ente auf dem Wasser."),
        ("Can I fish here?", "Posso pescare qui?", "Je peux pêcher ici ?", "Darf ich hier angeln?"),
    ],
    'city': [
        ("Excuse me, where's the main square?", "Scusi, dov'è la piazza principale?", "Excusez-moi, où est la place principale ?", "Entschuldigung, wo ist der Hauptplatz?"),
        ("Let's meet in the square.", "Ci vediamo in piazza.", "On se retrouve sur la place.", "Wir treffen uns auf dem Platz."),
        ("Is there a bank near here?", "C'è una banca qui vicino?", "Il y a une banque près d'ici ?", "Gibt es hier in der Nähe eine Bank?"),
        ("The shops close at seven.", "I negozi chiudono alle sette.", "Les magasins ferment à sept heures.", "Die Geschäfte schließen um sieben Uhr."),
        ("Shall we have a coffee?", "Prendiamo un caffè?", "On prend un café ?", "Trinken wir einen Kaffee?"),
        ("Wait for the green light.", "Aspetta il verde.", "Attends le feu vert.", "Warte auf Grün."),
        ("Cross at the zebra crossing.", "Attraversa sulle strisce.", "Traverse au passage piéton.", "Geh über den Zebrastreifen."),
        ("Which bus goes to the beach?", "Quale autobus va alla spiaggia?", "Quel bus va à la plage ?", "Welcher Bus fährt zum Strand?"),
        ("There's a lot of traffic.", "C'è molto traffico.", "Il y a beaucoup de circulation.", "Es gibt viel Verkehr."),
        ("The post office is over there.", "L'ufficio postale è lì.", "La poste est là-bas.", "Die Post ist dort drüben."),
        ("I'm going shopping.", "Vado a fare spese.", "Je vais faire du shopping.", "Ich gehe einkaufen."),
        ("What a beautiful church!", "Che bella chiesa!", "Quelle belle église !", "Was für eine schöne Kirche!"),
    ],
    'station': [
        ("A ticket to Milan, please.", "Un biglietto per Milano, per favore.", "Un billet pour Milan, s'il vous plaît.", "Eine Fahrkarte nach Mailand, bitte."),
        ("Single or return?", "Solo andata o andata e ritorno?", "Aller simple ou aller-retour ?", "Einfach oder hin und zurück?"),
        ("What time does the train leave?", "A che ora parte il treno?", "Le train part à quelle heure ?", "Wann fährt der Zug ab?"),
        ("Which platform?", "Da quale binario?", "Quel quai ?", "Welches Gleis?"),
        ("The train is late.", "Il treno è in ritardo.", "Le train est en retard.", "Der Zug hat Verspätung."),
        ("Validate your ticket!", "Convalida il biglietto!", "Composte ton billet !", "Entwerte deine Fahrkarte!"),
        ("Is this seat free?", "È libero questo posto?", "Cette place est libre ?", "Ist dieser Platz frei?"),
        ("Where's the waiting room?", "Dov'è la sala d'attesa?", "Où est la salle d'attente ?", "Wo ist der Wartesaal?"),
        ("The train arrives at platform two.", "Il treno arriva al binario due.", "Le train arrive quai deux.", "Der Zug kommt auf Gleis zwei an."),
        ("Do I have to change trains?", "Devo cambiare treno?", "Je dois changer de train ?", "Muss ich umsteigen?"),
        ("How long is the journey?", "Quanto dura il viaggio?", "Le voyage dure combien de temps ?", "Wie lange dauert die Fahrt?"),
        ("Have a good trip!", "Buon viaggio!", "Bon voyage !", "Gute Reise!"),
    ],
    'restaurant': [
        ("A table for two, please.", "Un tavolo per due, per favore.", "Une table pour deux, s'il vous plaît.", "Einen Tisch für zwei, bitte."),
        ("Can I see the menu?", "Posso vedere il menù?", "Je peux voir la carte ?", "Kann ich die Speisekarte sehen?"),
        ("What do you recommend?", "Che cosa mi consiglia?", "Qu'est-ce que vous me conseillez ?", "Was empfehlen Sie?"),
        ("I'd like a pizza margherita.", "Vorrei una pizza margherita.", "Je voudrais une pizza margherita.", "Ich möchte eine Pizza Margherita."),
        ("The pasta for me.", "Per me, la pasta.", "Pour moi, les pâtes.", "Für mich die Nudeln."),
        ("A bottle of water, please.", "Una bottiglia d'acqua, per favore.", "Une bouteille d'eau, s'il vous plaît.", "Eine Flasche Wasser, bitte."),
        ("Still or sparkling?", "Naturale o frizzante?", "Plate ou gazeuse ?", "Still oder mit Kohlensäure?"),
        ("It's delicious!", "È buonissimo!", "C'est délicieux !", "Das ist lecker!"),
        ("The bill, please.", "Il conto, per favore.", "L'addition, s'il vous plaît.", "Die Rechnung, bitte."),
        ("Is service included?", "Il servizio è incluso?", "Le service est compris ?", "Ist die Bedienung inbegriffen?"),
        ("I have a nut allergy.", "Ho un'allergia alle noci.", "J'ai une allergie aux noix.", "Ich habe eine Nussallergie."),
        ("Do you have a vegetarian dish?", "Avete un piatto vegetariano?", "Vous avez un plat végétarien ?", "Haben Sie ein vegetarisches Gericht?"),
    ],
    'supermarket': [
        ("Where's the bread?", "Dov'è il pane?", "Où est le pain ?", "Wo ist das Brot?"),
        ("I need a trolley.", "Mi serve un carrello.", "Il me faut un chariot.", "Ich brauche einen Einkaufswagen."),
        ("The milk is in aisle three.", "Il latte è nella corsia tre.", "Le lait est au rayon trois.", "Die Milch ist in Gang drei."),
        ("Is it on special offer?", "È in offerta?", "C'est en promotion ?", "Ist das im Angebot?"),
        ("Do you need a bag?", "Le serve una borsa?", "Vous voulez un sac ?", "Brauchen Sie eine Tüte?"),
        ("I'll pay at the checkout.", "Pago alla cassa.", "Je paie à la caisse.", "Ich zahle an der Kasse."),
        ("We need eggs and butter.", "Ci servono uova e burro.", "Il nous faut des œufs et du beurre.", "Wir brauchen Eier und Butter."),
        ("Here's the shopping list.", "Ecco la lista della spesa.", "Voici la liste de courses.", "Hier ist die Einkaufsliste."),
        ("Take a packet of pasta.", "Prendi un pacco di pasta.", "Prends un paquet de pâtes.", "Nimm eine Packung Nudeln."),
        ("How much is it per kilo?", "Quanto costa al chilo?", "Ça coûte combien le kilo ?", "Was kostet das Kilo?"),
        ("The frozen food is over there.", "I surgelati sono lì.", "Les surgelés sont là-bas.", "Die Tiefkühlkost ist dort."),
        ("Do you have a loyalty card?", "Ha la tessera fedeltà?", "Vous avez une carte de fidélité ?", "Haben Sie eine Kundenkarte?"),
    ],
    'market': [
        ("A kilo of tomatoes, please.", "Un chilo di pomodori, per favore.", "Un kilo de tomates, s'il vous plaît.", "Ein Kilo Tomaten, bitte."),
        ("How much are the apples?", "Quanto costano le mele?", "Combien coûtent les pommes ?", "Was kosten die Äpfel?"),
        ("Two euros a kilo.", "Due euro al chilo.", "Deux euros le kilo.", "Zwei Euro das Kilo."),
        ("Half a kilo is enough.", "Basta mezzo chilo.", "Un demi-kilo, ça suffit.", "Ein halbes Kilo reicht."),
        ("Anything else?", "Altro?", "Et avec ceci ?", "Sonst noch etwas?"),
        ("That's all, thanks.", "Basta così, grazie.", "C'est tout, merci.", "Das ist alles, danke."),
        ("Are the strawberries fresh?", "Sono fresche le fragole?", "Les fraises sont fraîches ?", "Sind die Erdbeeren frisch?"),
        ("Can I taste?", "Posso assaggiare?", "Je peux goûter ?", "Darf ich probieren?"),
        ("Three lemons, please.", "Tre limoni, per favore.", "Trois citrons, s'il vous plaît.", "Drei Zitronen, bitte."),
        ("A bunch of basil.", "Un mazzetto di basilico.", "Un bouquet de basilic.", "Ein Bund Basilikum."),
        ("The market is on Saturdays.", "Il mercato è il sabato.", "Le marché a lieu le samedi.", "Der Markt ist samstags."),
        ("Keep the change!", "Tenga il resto!", "Gardez la monnaie !", "Stimmt so!"),
    ],
    'museum': [
        ("How much is a ticket?", "Quanto costa un biglietto?", "Combien coûte un billet ?", "Was kostet eine Eintrittskarte?"),
        ("Is there a student discount?", "C'è uno sconto per studenti?", "Il y a une réduction pour les étudiants ?", "Gibt es eine Ermäßigung für Schüler?"),
        ("Who painted this picture?", "Chi ha dipinto questo quadro?", "Qui a peint ce tableau ?", "Wer hat dieses Bild gemalt?"),
        ("No photos, please.", "Niente foto, per favore.", "Pas de photos, s'il vous plaît.", "Bitte keine Fotos."),
        ("I like this painting.", "Mi piace questo dipinto.", "J'aime ce tableau.", "Dieses Gemälde gefällt mir."),
        ("The statue is made of marble.", "La statua è di marmo.", "La statue est en marbre.", "Die Statue ist aus Marmor."),
        ("Where's the cloakroom?", "Dov'è il guardaroba?", "Où est le vestiaire ?", "Wo ist die Garderobe?"),
        ("Don't touch the artworks.", "Non toccare le opere.", "Ne touche pas aux œuvres.", "Fass die Kunstwerke nicht an."),
        ("The museum closes at six.", "Il museo chiude alle sei.", "Le musée ferme à dix-huit heures.", "Das Museum schließt um sechs Uhr."),
        ("Is there an audio guide?", "C'è un'audioguida?", "Il y a un audioguide ?", "Gibt es einen Audioguide?"),
        ("What colours can you see?", "Che colori vedi?", "Quelles couleurs tu vois ?", "Welche Farben siehst du?"),
        ("It's a very old picture.", "È un quadro molto antico.", "C'est un tableau très ancien.", "Das ist ein sehr altes Bild."),
    ],
    'science': [
        ("How does it work?", "Come funziona?", "Comment ça marche ?", "Wie funktioniert das?"),
        ("Press the button!", "Premi il pulsante!", "Appuie sur le bouton !", "Drück den Knopf!"),
        ("Look through the telescope.", "Guarda nel telescopio.", "Regarde dans le télescope.", "Schau durch das Teleskop."),
        ("The planets go round the sun.", "I pianeti girano intorno al sole.", "Les planètes tournent autour du soleil.", "Die Planeten kreisen um die Sonne."),
        ("This is a dinosaur skeleton.", "Questo è lo scheletro di un dinosauro.", "C'est le squelette d'un dinosaure.", "Das ist ein Dinosaurierskelett."),
        ("Let's do an experiment.", "Facciamo un esperimento.", "Faisons une expérience.", "Machen wir ein Experiment."),
        ("What's inside the robot?", "Che cosa c'è dentro il robot?", "Qu'est-ce qu'il y a dans le robot ?", "Was ist im Roboter?"),
        ("The magnet attracts metal.", "La calamita attira il metallo.", "L'aimant attire le métal.", "Der Magnet zieht Metall an."),
        ("Water boils at a hundred degrees.", "L'acqua bolle a cento gradi.", "L'eau bout à cent degrés.", "Wasser kocht bei hundert Grad."),
        ("Science is fascinating.", "La scienza è affascinante.", "La science, c'est passionnant.", "Wissenschaft ist spannend."),
        ("Can I try?", "Posso provare?", "Je peux essayer ?", "Darf ich es versuchen?"),
        ("The Earth is round.", "La Terra è rotonda.", "La Terre est ronde.", "Die Erde ist rund."),
    ],
    'school': [
        ("Open your books, please.", "Aprite i libri, per favore.", "Ouvrez vos livres, s'il vous plaît.", "Öffnet bitte eure Bücher."),
        ("Can I go to the toilet?", "Posso andare in bagno?", "Je peux aller aux toilettes ?", "Darf ich auf die Toilette?"),
        ("What's the homework?", "Quali sono i compiti?", "Quels sont les devoirs ?", "Was sind die Hausaufgaben?"),
        ("I've forgotten my exercise book.", "Ho dimenticato il quaderno.", "J'ai oublié mon cahier.", "Ich habe mein Heft vergessen."),
        ("Can you lend me a pencil?", "Mi presti una matita?", "Tu me prêtes un crayon ?", "Leihst du mir einen Bleistift?"),
        ("The lesson starts at eight.", "La lezione comincia alle otto.", "Le cours commence à huit heures.", "Der Unterricht beginnt um acht Uhr."),
        ("It's break time!", "È l'ora della ricreazione!", "C'est la récréation !", "Es ist Pause!"),
        ("Write the date on the board.", "Scrivi la data alla lavagna.", "Écris la date au tableau.", "Schreib das Datum an die Tafel."),
        ("Listen and repeat.", "Ascolta e ripeti.", "Écoute et répète.", "Hör zu und sprich nach."),
        ("Work in pairs.", "Lavorate in coppia.", "Travaillez à deux.", "Arbeitet zu zweit."),
        ("My favourite subject is art.", "La mia materia preferita è arte.", "Ma matière préférée, c'est le dessin.", "Mein Lieblingsfach ist Kunst."),
        ("How do you spell it?", "Come si scrive?", "Ça s'écrit comment ?", "Wie schreibt man das?"),
    ],
}

# {at} = the place's "at …" phrase
PLACE_FRAMES = [
    ("I'm {at}.", "Sono {at}.", "Je suis {at}.", "Ich bin {at}."),
    ("See you {at}!", "Ci vediamo {at}!", "On se voit {at} !", "Wir sehen uns {at}!"),
    ("I like being {at}.", "Mi piace stare {at}.", "J'aime être {at}.", "Ich bin gern {at}."),
    ("So many people {at}!", "Quanta gente {at}!", "Il y a du monde {at} !", "Viele Leute {at}!"),
    ("What can we do {at}?", "Che cosa possiamo fare {at}?", "Qu'est-ce qu'on peut faire {at} ?", "Was können wir {at} machen?"),
    ("Let's meet {at} tomorrow.", "Ci troviamo {at} domani.", "On se retrouve {at} demain.", "Wir treffen uns morgen {at}."),
]
# {n} the noun with its article, {N} the same capitalised, {a} German accusative, {b} the bare noun
OBJ_FRAMES = [
    ("{N}, please.", "{N}, per favore.", "{N}, s'il vous plaît.", "{N}, bitte."),
    ("Look: {n}!", "Guarda: {n}!", "Regarde : {n} !", "Schau mal: {n}!"),
    ("I'm looking for {n}.", "Cerco {n}.", "Je cherche {n}.", "Ich suche {a}."),
    ("I can see {n}.", "Vedo {n}.", "Je vois {n}.", "Ich sehe {a}."),
    ("I can't find {n}.", "Non trovo {n}.", "Je ne trouve pas {n}.", "Ich finde {a} nicht."),
    ("Where can I find {n}?", "Dove trovo {n}?", "Où est-ce que je trouve {n} ?", "Wo finde ich {a}?"),
    ("I found {n}!", "Ho trovato {n}!", "J'ai trouvé {n} !", "Ich habe {a} gefunden!"),
    ("I'm drawing {n}.", "Disegno {n}.", "Je dessine {n}.", "Ich zeichne {a}."),
    ("Show me {n}, please.", "Mostrami {n}, per favore.", "Montre-moi {n}, s'il te plaît.", "Zeig mir bitte {a}."),
    ("I'm taking a photo of {n}.", "Fotografo {n}.", "Je prends {n} en photo.", "Ich fotografiere {a}."),
    ("How do you spell “{b}”?", "Come si scrive «{b}»?", "Comment s'écrit « {b} » ?", "Wie schreibt man „{b}“?"),
]

# "{N}, please" only for things one asks for
ASK = {'food', 'shopping', 'tableware', 'school', 'transport', 'drink'}


def acc_de(w):
    return 'den ' + w[4:] if w.startswith('der ') else w


def fill(frame, lang, w, bare):
    return (frame.replace('{N}', w[:1].upper() + w[1:]).replace('{n}', w)
            .replace('{a}', acc_de(w) if lang == 'de' else w).replace('{b}', bare))


def main():
    world = json.load(open(os.path.join(ROOT, 'data', 'world.json'), encoding='utf-8'))
    assert all(len(r) == 4 for rows in [GENERAL, PLACE_FRAMES, OBJ_FRAMES, *ZONE.values()] for r in rows)
    out = {'about': 'Everyday expressions per place (tools/expressions.py): 200 each, parallel across languages. '
                    'Place lines, place frames, object frames with the words found there, then common expressions.',
           'per': PER, 'langs': LANGS, 'zones': {}}
    for z in world['zones']:
        zid = z['id']
        rows = [dict(zip(LANGS, r), k='place') for r in ZONE.get(zid, [])]
        at = dict(zip(LANGS, z['at'])) if isinstance(z['at'], list) else z['at']
        rows += [{l: f[i].replace('{at}', at[l]) for i, l in enumerate(LANGS)} | {'k': 'place'} for f in PLACE_FRAMES]
        ids = [k for k, w in world['words'].items() if w.get('zone') == zid and not k.startswith('zone:') and k != 'noticeboard']
        objs = []
        for fi, f in enumerate(OBJ_FRAMES):
            for vid in ids:
                if fi == 0 and world['words'][vid].get('theme') not in ASK:   # "the tree, please" is not a thing anyone says
                    continue
                w, b = world['words'][vid]['w'], world['nouns'].get(vid, {})
                objs.append({l: fill(f[i], l, w[l], b.get(l, w[l])) for i, l in enumerate(LANGS)} | {'k': 'object', 'id': vid})
        rng = random.Random('expr:' + zid)
        rng.shuffle(objs)
        rows += objs[:max(0, PER - len(rows) - 40)]              # keep at least 40 everyday ones in every place
        gen = [dict(zip(LANGS, r), k='everyday') for r in GENERAL]
        rng.shuffle(gen)
        rows += gen[:PER - len(rows)]
        assert len(rows) == PER, (zid, len(rows))
        assert len({r['it'] for r in rows}) == PER, zid      # no repeats inside a place
        out['zones'][zid] = {l: [r[l] for r in rows] for l in LANGS} | {'kind': [r['k'] for r in rows]}
    p = os.path.join(ROOT, 'data', 'expressions.json')
    json.dump(out, open(p, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    print(f'wrote {p}: {len(out["zones"])} places × {PER} expressions × {len(LANGS)} languages ({os.path.getsize(p) // 1024} KB)')


if __name__ == '__main__':
    main()
