/* Explore sites: which Blender model file belongs to each city pin (TCITY code), and the names shown over the
   landmarks. Models left out of SITE_NAMES are the streets' own houses, blocks, shops and vehicles: they fill
   the site but carry no label. */
var SITE_FILES = {mxp: 'milan', lgg: 'liege', ams: 'amsterdam', cph: 'copenhagen', ist: 'istanbul', rak: 'marrakech', ala: 'almaty',
  hnd: 'tokyo', jfk: 'nyc', syd: 'sydney', cdg: 'paris', kef: 'reykjavik', fco: 'rome', pek: 'beijing', bcn: 'barcelona', lim: 'lima',
  gru: 'saopaulo', lis: 'lisbon', vie: 'vienna', prg: 'prague', ath: 'athens', mex: 'mexico', eze: 'buenosaires', cpt: 'capetown',
  sin: 'singapore', icn: 'seoul', bkk: 'bangkok', tsr: 'timisoara', mle: 'male', cmb: 'colombo', ror: 'ngerulmud', ber: 'berlin', nsi: 'yaounde'};

var SITE_NAMES = {
  // Milan
  'mil.duomo': 'Duomo di Milano', 'mil.vitt': 'Vittorio Emanuele II monument', 'mil.galleria': 'Galleria Vittorio Emanuele II', 'mil.leo': 'Leonardo monument',
  'mil.scala': 'Teatro alla Scala', 'mil.brera': 'Pinacoteca di Brera', 'mil.castello': 'Castello Sforzesco', 'mil.arco': 'Arco della Pace',
  'mil.grazie': 'Santa Maria delle Grazie', 'mil.maurizio': 'San Maurizio al Monastero Maggiore', 'mil.ambrogio': "Sant'Ambrogio", 'mil.lorenzo': 'Colonne di San Lorenzo',
  'mil.lavandai': 'Vicolo dei Lavandai', 'mil.footbridge': 'Ponte dello Scodellino', 'mil.gae': 'Piazza Gae Aulenti', 'mil.unicredit': 'UniCredit Tower',
  'mil.bosco0': 'Bosco Verticale', 'mil.sansiro': 'Stadio San Siro', 'mil.centrale': 'Milano Centrale',
  // Liège
  'lie.lambert': 'Place Saint-Lambert', 'lie.palais': "Palais des Princes-Évêques", 'lie.perron': 'Le Perron', 'lie.violette': 'La Violette (town hall)',
  'lie.impasse': 'Impasses of Hors-Château', 'lie.walloon': 'Museum of Walloon Life', 'lie.barth': 'Saint-Barthélemy', 'lie.curtius': 'Grand Curtius',
  'lie.guill': 'Liège-Guillemins station', 'lie.belle': 'Passerelle La Belle Liégeoise', 'lie.boverie': 'La Boverie', 'lie.stpaul': 'Saint Paul’s Cathedral', 'lie.stjacques': 'Saint-Jacques',
  // Amsterdam
  'ams.oude': 'Oude Kerk', 'ams.bridge': 'Magere Brug', 'ams.wester': 'Westerkerk', 'ams.annefrank': 'Anne Frank House', 'ams.rijks': 'Rijksmuseum',
  'ams.vangogh': 'Van Gogh Museum', 'ams.stedelijk': 'Stedelijk Museum', 'ams.vondel': 'Vondelpark', 'ams.rembrandt': 'Rembrandt House', 'ams.portsyn': 'Portuguese Synagogue',
  'ams.namen': 'Namenmonument', 'ams.ndsm': 'NDSM wharf', 'ams.centraal': 'Amsterdam Centraal', 'ams.begijn': 'Begijnhof', 'ams.palace': 'Royal Palace',
  // Copenhagen
  'cph.amal': 'Amalienborg', 'cph.fred': "Frederik’s Church", 'cph.marble': 'Marble Church', 'cph.kast': 'Kastellet', 'cph.mermaid': 'The Little Mermaid',
  'cph.rosen': 'Rosenborg Castle', 'cph.garden': "King’s Garden", 'cph.chborg': 'Christiansborg Palace', 'cph.natmus': 'National Museum', 'cph.glypto': 'Ny Carlsberg Glyptotek',
  'cph.saviour': 'Church of Our Saviour', 'cph.opera': 'Copenhagen Opera House', 'cph.round': 'Round Tower', 'cph.tivoli': 'Tivoli Gardens', 'cph.ny0': 'Nyhavn',
  // Istanbul
  'ist.hippo': 'Hippodrome', 'ist.bazaar': 'Grand Bazaar', 'ist.spice': 'Spice Bazaar', 'ist.galata': 'Galata Tower', 'ist.dolma': 'Dolmabahçe Palace',
  'ist.ortakoy': 'Ortaköy Mosque', 'ist.bridge': 'Galata Bridge', 'ist.rumeli': 'Rumeli Hisarı', 'ist.maiden': "Maiden’s Tower", 'ist.cistern': 'Basilica Cistern',
  'ist.topkapi': 'Topkapı Palace', 'ist.beyler': 'Beylerbeyi Palace', 'ist.blue': 'Blue Mosque', 'ist.suley': 'Süleymaniye Mosque', 'ist.hagia': 'Hagia Sophia',
  // Marrakech
  'mar.kout': 'Koutoubia Mosque', 'mar.food': 'Jemaa el-Fnaa food stalls', 'mar.souk': 'The souks', 'mar.madrasa': 'Ben Youssef Madrasa', 'mar.photo': 'Maison de la Photographie',
  'mar.jardin': 'Le Jardin Secret', 'mar.bahia': 'Bahia Palace', 'mar.syn': 'Lazama Synagogue', 'mar.badi': 'El Badi Palace', 'mar.tombs': 'Saadian Tombs',
  'mar.majorelle': 'Jardin Majorelle', 'mar.ysl': 'Musée Yves Saint Laurent', 'mar.menara': 'Menara Gardens', 'mar.agnaou': 'Bab Agnaou',
  // Almaty
  'alm.glasshouse': 'Botanical glasshouse', 'alm.koktobe': 'Kok-Tobe tower', 'alm.medeu': 'Medeu ice rink', 'alm.shymbulak': 'Shymbulak', 'alm.zenkov': 'Zenkov Cathedral',
  'alm.ykhlas': 'Ykhlas Museum of Folk Instruments', 'alm.bazaar': 'Green Bazaar', 'alm.opera': 'Abai Opera House', 'alm.kasteyev': 'Kasteyev State Museum of Arts',
  'alm.memorial': 'Memorial of Glory', 'alm.indep': 'Independence Monument', 'alm.museum': 'Central State Museum', 'alm.palace': 'Palace of the Republic',
  // Tokyo
  'tok.kaminari': 'Kaminarimon', 'tok.naka': 'Nakamise-dōri', 'tok.hozo': 'Hōzōmon', 'tok.hondo': 'Sensō-ji main hall', 'tok.pagoda': 'Five-storey pagoda',
  'tok.incense': 'Incense burner', 'tok.skytree': 'Tokyo Skytree', 'tok.ttower': 'Tokyo Tower', 'tok.station': 'Tokyo Station', 'tok.ueno': 'Ueno Park',
  'tok.museum': 'Tokyo National Museum', 'tok.tsukiji': 'Tsukiji outer market', 'tok.hama': 'Hama-rikyū Gardens', 'tok.zojo': 'Zōjō-ji', 'tok.daiden': 'Zōjō-ji main hall',
  'tok.meiji': 'Meiji Jingū', 'tok.shibuya': 'Shibuya Crossing', 'tok.gyoen': 'Shinjuku Gyoen', 'tok.sumida': 'Sumida River', 'tok.palace': 'Imperial Palace', 'tok.sushi': 'Sushi counter',
  // New York
  'nyc.nypl': 'New York Public Library', 'nyc.empire': 'Empire State Building', 'nyc.met': 'The Met', 'nyc.highline': 'The High Line', 'nyc.ellis': 'Ellis Island',
  'nyc.brooklyn': 'Brooklyn Bridge', 'nyc.uni': 'Unisphere', 'nyc.911': '9/11 Memorial and One World Trade Center', 'nyc.gct': 'Grand Central Terminal', 'nyc.tkts': 'Times Square TKTS steps',
  'nyc.rock': 'Rockefeller Center', 'nyc.bethesda': 'Bethesda Terrace', 'nyc.liberty': 'Statue of Liberty',
  // Sydney
  'syd.opera': 'Sydney Opera House', 'syd.warehouse': 'The Rocks warehouses', 'syd.mca': 'Museum of Contemporary Art', 'syd.bridge': 'Sydney Harbour Bridge',
  'syd.observatory': 'Sydney Observatory', 'syd.chair': "Mrs Macquarie’s Chair", 'syd.agnsw': 'Art Gallery of New South Wales', 'syd.naala': 'Naala Badu', 'syd.barracks': 'Hyde Park Barracks',
  'syd.stmarys': "St Mary’s Cathedral", 'syd.qvb': 'Queen Victoria Building', 'syd.ferry': 'Circular Quay ferry', 'syd.manly': 'Manly', 'syd.bondi': 'Bondi Beach', 'syd.terrace0': 'Terrace houses',
  // Paris
  'par.notre': 'Notre-Dame de Paris', 'par.chapelle': 'Sainte-Chapelle', 'par.pontneuf': 'Pont Neuf', 'par.louvre0': 'The Louvre', 'par.pyramid': 'Louvre Pyramid',
  'par.victory': 'Winged Victory of Samothrace', 'par.tuil': 'Jardin des Tuileries', 'par.orsay': "Musée d’Orsay", 'par.panth': 'Panthéon', 'par.luxem': 'Jardin du Luxembourg',
  'par.inval': 'Les Invalides', 'par.eiffel': 'Eiffel Tower', 'par.arc': 'Arc de Triomphe', 'par.garnier': 'Palais Garnier', 'par.sacre': 'Sacré-Cœur', 'par.tertre': 'Place du Tertre',
  // Reykjavík
  'rey.hallgrims': 'Hallgrímskirkja', 'rey.einar': 'Einar Jónsson Museum', 'rey.austur': 'Austurvöllur', 'rey.settle': 'Settlement Exhibition', 'rey.cityhall': 'City Hall',
  'rey.harbour': 'Old Harbour', 'rey.harpa': 'Harpa', 'rey.sun': 'Sun Voyager', 'rey.hofdi': 'Höfði House', 'rey.natmus': 'National Museum of Iceland', 'rey.kjarval': 'Kjarvalsstaðir',
  'rey.perlan': 'Perlan', 'rey.uni': 'University of Iceland', 'rey.maritime': 'Maritime Museum',
  // Rome
  'rom.navona': 'Piazza Navona', 'rom.trevi': 'Trevi Fountain', 'rom.trinita': 'Trinità dei Monti and the Spanish Steps', 'rom.barca': 'Fontana della Barcaccia', 'rom.colos': 'Colosseum',
  'rom.foro': 'Roman Forum', 'rom.palat': 'Palatine Hill', 'rom.castel': "Castel Sant’Angelo", 'rom.ponte': "Ponte Sant’Angelo", 'rom.pietro': "St Peter’s Basilica",
  'rom.mappe': 'Bocca della Verità', 'rom.trast': 'Santa Maria in Trastevere', 'rom.borgh': 'Galleria Borghese', 'rom.pine': 'Umbrella pines', 'rom.campid': 'Piazza del Campidoglio',
  'rom.capmus': 'Capitoline Museums', 'rom.panth': 'Pantheon',
  // Beijing
  'bjg.tian': 'Tiananmen', 'bjg.palace': 'The Forbidden City', 'bjg.jing': 'Jingshan Park', 'bjg.beihai': 'Beihai Park', 'bjg.shicha': 'Shichahai', 'bjg.drum': 'Drum Tower',
  'bjg.lama': 'Lama Temple', 'bjg.confu': 'Temple of Confucius', 'bjg.heaven': 'Temple of Heaven', 'bjg.qian': 'Qianmen', 'bjg.summer': 'Summer Palace', 'bjg.yuan': 'Yuanmingyuan',
  'bjg.nest': "Bird’s Nest", 'bjg.wall': 'Great Wall', 'bjg.siheyuan0': 'Siheyuan courtyard house',
  // Barcelona
  'bcn.cated': 'Barcelona Cathedral', 'bcn.rei': 'Plaça del Rei', 'bcn.smm': 'Santa Maria del Mar', 'bcn.picasso': 'Museu Picasso', 'bcn.musica': 'Palau de la Música Catalana',
  'bcn.sagrada': 'Sagrada Família', 'bcn.santpau': 'Sant Pau', 'bcn.batllo': 'Casa Batlló', 'bcn.mila': 'Casa Milà', 'bcn.guell': 'Palau Güell', 'bcn.boq': 'La Boqueria',
  'bcn.pguell': 'Park Güell', 'bcn.mnac': 'MNAC', 'bcn.castle': 'Montjuïc Castle', 'bcn.palm': 'Palm trees',
  // Lima
  'lim.plaza': 'Plaza Mayor', 'lim.cate': 'Lima Cathedral', 'lim.sanfra': 'San Francisco Monastery', 'lim.sdom': 'Santo Domingo', 'lim.smartin': 'Plaza San Martín',
  'lim.larco': 'Museo Larco', 'lim.mali': 'MALI', 'lim.huaca': 'Huaca Pucllana', 'lim.amor': 'Parque del Amor', 'lim.malecon': 'Malecón', 'lim.susp': 'Puente de los Suspiros',
  'lim.barr': 'Barranco', 'lim.osma': 'Museo Pedro de Osma',
  // São Paulo
  'sp.japan': 'Japan House', 'sp.rosas': 'Casa das Rosas', 'sp.masp': 'MASP', 'sp.trianon': 'Parque Trianon', 'sp.se': 'Sé Cathedral', 'sp.colegio': 'Pátio do Colégio',
  'sp.bento': 'São Bento Monastery', 'sp.theatro': 'Theatro Municipal', 'sp.copan': 'Edifício Copan', 'sp.pina': 'Pinacoteca', 'sp.luz': 'Estação da Luz', 'sp.mercado': 'Mercado Municipal',
  'sp.ibira': 'Ibirapuera Park', 'sp.batman': 'Beco do Batman',
  // Lisbon
  'lis.comercio': 'Praça do Comércio', 'lis.arco': 'Arco da Rua Augusta', 'lis.rossio': 'Rossio', 'lis.justa': 'Santa Justa Lift', 'lis.carmo': 'Carmo Convent',
  'lis.se': 'Lisbon Cathedral', 'lis.luzia': 'Miradouro de Santa Luzia', 'lis.castelo': 'São Jorge Castle', 'lis.panth': 'National Pantheon', 'lis.jeron': 'Jerónimos Monastery',
  'lis.belem': 'Belém Tower', 'lis.padrao': 'Padrão dos Descobrimentos', 'lis.coach': 'National Coach Museum', 'lis.maat': 'MAAT', 'lis.tram': 'Tram 28',
  // Vienna
  'vie.stephan': "St Stephen’s Cathedral", 'vie.pest': 'Plague Column', 'vie.hofburg': 'Hofburg', 'vie.library': 'Austrian National Library', 'vie.peter': "St Peter’s Church",
  'vie.opera': 'Vienna State Opera', 'vie.khm': 'Kunsthistorisches Museum', 'vie.mq': 'MuseumsQuartier', 'vie.parl': 'Parliament', 'vie.rathaus': 'Rathaus', 'vie.karl': 'Karlskirche',
  'vie.belv': 'Belvedere', 'vie.schon': 'Schönbrunn Palace', 'vie.fiaker': 'Fiaker', 'vie.secess': 'Secession Building',
  // Prague
  'prg.tyn': 'Church of Our Lady before Týn', 'prg.orloj': 'Astronomical Clock', 'prg.powder': 'Powder Tower', 'prg.obecni': 'Municipal House', 'prg.cemet': 'Old Jewish Cemetery',
  'prg.karluv': 'Charles Bridge', 'prg.kampa': 'Kampa', 'prg.nicholas': 'St Nicholas Church', 'prg.wall': 'Lennon Wall', 'prg.hrad': 'Prague Castle', 'prg.vitus': "St Vitus Cathedral",
  'prg.golden': 'Golden Lane', 'prg.wenc': 'Wenceslas Square', 'prg.vys': 'Vyšehrad',
  // Athens
  'ath.dion': 'Theatre of Dionysus', 'ath.odeon': 'Odeon of Herodes Atticus', 'ath.amus': 'Acropolis Museum', 'ath.anaf': 'Anafiotika', 'ath.synt': 'Syntagma Square',
  'ath.stad': 'Panathenaic Stadium', 'ath.parth': 'Parthenon', 'ath.erech': 'Erechtheion', 'ath.agora': 'Ancient Agora', 'ath.roman': 'Roman Agora', 'ath.winds': 'Tower of the Winds',
  'ath.hadrian': "Hadrian’s Arch", 'ath.garden': 'National Garden', 'ath.nam': 'National Archaeological Museum',
  // Mexico City
  'mex.zocalo': 'Zócalo', 'mex.cate': 'Metropolitan Cathedral', 'mex.templo': 'Templo Mayor', 'mex.palacio': 'National Palace', 'mex.bellas': 'Palacio de Bellas Artes',
  'mex.postal': 'Palacio Postal', 'mex.chapul': 'Chapultepec Castle', 'mex.bosque': 'Bosque de Chapultepec', 'mex.azul': 'Casa Azul', 'mex.alameda': 'Alameda Central',
  'mex.angel': 'Angel of Independence', 'mex.anthro': 'National Museum of Anthropology', 'mex.coyo': 'Coyoacán', 'mex.xochi': 'Xochimilco',
  // Buenos Aires
  'ba.plaza': 'Plaza de Mayo', 'ba.rosada': 'Casa Rosada', 'ba.cate': 'Metropolitan Cathedral', 'ba.cabildo': 'Cabildo', 'ba.barolo': 'Palacio Barolo', 'ba.cong': 'National Congress',
  'ba.obel': 'Obelisco', 'ba.colon': 'Teatro Colón', 'ba.recol': 'Recoleta Cemetery', 'ba.mnba': 'Museo Nacional de Bellas Artes', 'ba.dorrego': 'Plaza Dorrego',
  'ba.caminito': 'Caminito', 'ba.rosedal': 'El Rosedal', 'ba.colectivo': 'Colectivo', 'ba.mujer': 'Puente de la Mujer',
  // Cape Town
  'cpt.garden': "Company’s Garden", 'cpt.george': "St George’s Cathedral", 'cpt.green': 'Greenmarket Square', 'cpt.bokaap': 'Bo-Kaap', 'cpt.d6': 'District Six Museum',
  'cpt.castle': 'Castle of Good Hope', 'cpt.lodge': 'Slave Lodge', 'cpt.vna': 'V&A Waterfront', 'cpt.zeitz': 'Zeitz MOCAA', 'cpt.robben': 'Robben Island', 'cpt.table': 'Table Mountain',
  'cpt.kirsten': 'Kirstenbosch', 'cpt.seapt': 'Sea Point promenade', 'cpt.camps': 'Camps Bay',
  // Singapore
  'sgp.merlion': 'Merlion', 'sgp.mbs': 'Marina Bay Sands', 'sgp.esplan': 'Esplanade', 'sgp.helix': 'Helix Bridge', 'sgp.gardens': 'Gardens by the Bay', 'sgp.boatq': 'Boat Quay',
  'sgp.gallery': 'National Gallery', 'sgp.acm': 'Asian Civilisations Museum', 'sgp.fort': 'Fort Canning', 'sgp.btooth': 'Buddha Tooth Relic Temple', 'sgp.thian': 'Thian Hock Keng',
  'sgp.sultan': 'Sultan Mosque', 'sgp.botanic': 'Botanic Gardens', 'sgp.bumboat': 'Bumboat', 'sgp.mariam': 'Sri Mariamman Temple', 'sgp.veera': 'Sri Veeramakaliamman Temple',
  // Seoul
  'sel.square': 'Gwanghwamun Square', 'sel.gyeong': 'Gyeongbokgung', 'sel.bukchon': 'Bukchon Hanok Village', 'sel.changdeok': 'Changdeokgung', 'sel.jongmyo': 'Jongmyo Shrine',
  'sel.insa': 'Insadong', 'sel.jogye': 'Jogyesa', 'sel.cheong': 'Cheonggyecheon', 'sel.deoksu': 'Deoksugung', 'sel.namdae': 'Namdaemun', 'sel.gwangjang': 'Gwangjang Market',
  'sel.ddp': 'Dongdaemun Design Plaza', 'sel.namsan': 'N Seoul Tower', 'sel.museum': 'National Museum of Korea',
  // Bangkok
  'bkk.palace': 'Grand Palace', 'bkk.kaeo': 'Wat Phra Kaew', 'bkk.pho': 'Wat Pho', 'bkk.arun': 'Wat Arun', 'bkk.museum': 'National Museum', 'bkk.sanam': 'Sanam Luang',
  'bkk.suthat': 'Wat Suthat and the Giant Swing', 'bkk.mount': 'Golden Mount', 'bkk.loha': 'Loha Prasat', 'bkk.yaow': 'Yaowarat (Chinatown)', 'bkk.traimit': 'Wat Traimit',
  'bkk.flower': 'Pak Khlong Talat flower market', 'bkk.jim': 'Jim Thompson House', 'bkk.lumphini': 'Lumphini Park', 'bkk.boat': 'Long-tail boat',
  // Timișoara
  'tim.ortodox': 'Metropolitan Cathedral', 'tim.victoriei': 'Victory Square', 'tim.opera': 'National Theatre and Opera', 'tim.libert': 'Liberty Square', 'tim.unirii': 'Union Square',
  'tim.artmus': 'National Museum of Art', 'tim.roses': 'Park of Roses', 'tim.traian': 'Traian Square', 'tim.millen': 'Millennium Church', 'tim.banat': 'Banat Village Museum',
  'tim.bastion': 'Theresia Bastion', 'tim.george': "St George’s Cathedral", 'tim.consumer': 'Consumer Cooperative Palace', 'tim.water': 'Water tower',
  // Malé
  'mle.square': 'Republic Square', 'mle.medhu': 'Medhu Ziyaaraiy', 'mle.mulee': 'Mulee-aage', 'mle.sultanp': 'Sultan Park', 'mle.museum': 'National Museum', 'mle.local': 'Local market',
  'mle.artbeach': 'Artificial Beach', 'mle.rasf': 'Rasfannu', 'mle.tsunami': 'Tsunami Monument', 'mle.vili': 'Villimalé ferry', 'mle.hulhu': 'Hulhumalé', 'mle.dhoni': 'Dhoni',
  'mle.grand': 'Grand Friday Mosque', 'mle.fish': 'Fish market', 'mle.old': 'Old Friday Mosque',
  // Colombo
  'cmb.cargills': 'Cargills building', 'cmb.khan': 'Khan Clock Tower', 'cmb.pettah': 'Pettah market', 'cmb.redm': 'Red Mosque', 'cmb.galle': 'Galle Face Green',
  'cmb.ganga': 'Gangaramaya Temple', 'cmb.vihara': 'Seema Malaka', 'cmb.townhall': 'Town Hall', 'cmb.nmus': 'National Museum', 'cmb.memorial': 'Independence Memorial Hall',
  'cmb.arcade': 'Arcade Independence Square', 'cmb.tuktuk': 'Tuk-tuk', 'cmb.hosp': 'Old Dutch Hospital', 'cmb.wolv': 'Wolvendaal Church', 'cmb.seema': 'Seema Malaka pavilion',
  // Ngerulmud
  'ngr.melek': 'Melekeok', 'ngr.ngardok': 'Lake Ngardok', 'ngr.badrul': 'Badrulchau stone monoliths', 'ngr.todai': 'Japanese lighthouse', 'ngr.ngardmau': 'Ngardmau Waterfall',
  'ngr.tabche': 'Tabche', 'ngr.terrace': 'Ancient terraces', 'ngr.airai': 'Airai Bai meeting house', 'ngr.belau': 'Belau National Museum', 'ngr.keai': 'Keai',
  'ngr.etpison': 'Etpison Museum', 'ngr.aqua': 'Palau Aquarium', 'ngr.kb': 'KB Bridge', 'ngr.capitol': 'Palau National Capitol',
  // Berlin
  'ber.reichstag': 'Reichstag', 'ber.gate': 'Brandenburg Gate', 'ber.stelae': 'Memorial to the Murdered Jews of Europe', 'ber.tranen': 'Tränenpalast', 'ber.insel': 'Museum Island',
  'ber.dom': 'Berlin Cathedral', 'ber.topo': 'Topography of Terror', 'ber.charlie': 'Checkpoint Charlie', 'ber.jmus': 'Jewish Museum', 'ber.technik': 'German Museum of Technology',
  'ber.mauer': 'Berlin Wall Memorial', 'ber.eastside': 'East Side Gallery', 'ber.charl': 'Charlottenburg Palace', 'ber.tram': 'Tram', 'ber.platte': 'Plattenbau', 'ber.weidt': 'Otto Weidt workshop',
  // Yaoundé
  'yao.cate': 'Notre-Dame des Victoires', 'yao.marche': 'Central market', 'yao.nmus': 'National Museum', 'yao.black': 'Black Pyramid', 'yao.boul': 'Boulevard du 20 Mai',
  'yao.lake': 'Municipal Lake', 'yao.bois': 'Bois Sainte-Anastasie', 'yao.mokolo': 'Mokolo market', 'yao.reunif': 'Reunification Monument', 'yao.mvolye': 'Mvolyé Basilica',
  'yao.zoo': 'Mvog-Betsi Zoo', 'yao.febe': 'Mont Fébé', 'yao.monas': 'Benedictine monastery', 'yao.congres': 'Palais des Congrès', 'yao.taxi': 'Yellow taxi',
  // the twelve canvases
  'cvs.library': 'The Library', 'cvs.island': 'The Island', 'cvs.dunes': 'The Dunes', 'cvs.ribbon': 'The Ribbon', 'cvs.arcade': 'The Arcade', 'cvs.orrery': 'The Orrery',
  'cvs.geode': 'The Geode', 'cvs.tree': 'The Tree', 'cvs.wheels': 'The Wheels', 'cvs.helix': 'The Helix', 'cvs.doors': 'The Doors', 'cvs.book': 'The Book'
};
