
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();

const LOCALES = path.join(
  ROOT,
  'apps/frontend/src/locales',
);

const OUTPUT = path.join(
  ROOT,
  'scripts/i18n-output',
);

const LANGUAGES = ['pl', 'de', 'fr', 'es'];

const WRITE = process.argv.includes('--write');

const DYNAMIC_TRANSLATIONS = {
  'Charging stop {{value0}}: {{value1}}': [
    'Postój na ładowanie {{value0}}: {{value1}}',
    'Ladestopp {{value0}}: {{value1}}',
    'Arrêt de recharge {{value0}} : {{value1}}',
    'Parada de carga {{value0}}: {{value1}}',
  ],
  'Charging time: {{value0}}': [
    'Czas ładowania: {{value0}}',
    'Ladezeit: {{value0}}',
    'Temps de recharge : {{value0}}',
    'Tiempo de carga: {{value0}}',
  ],
  'Clean energy: {{value0}}': [
    'Czysta energia: {{value0}}',
    'Saubere Energie: {{value0}}',
    'Énergie propre : {{value0}}',
    'Energía limpia: {{value0}}',
  ],
  'Current theme: {{value0}}. Switch to {{value1}} theme.': [
    'Aktualny motyw: {{value0}}. Zmień motyw na {{value1}}.',
    'Aktuelles Design: {{value0}}. Zu {{value1}} wechseln.',
    'Thème actuel : {{value0}}. Passer au thème {{value1}}.',
    'Tema actual: {{value0}}. Cambiar al tema {{value1}}.',
  ],
  'Destination: {{value0}}': [
    'Cel podróży: {{value0}}',
    'Ziel: {{value0}}',
    'Destination : {{value0}}',
    'Destino: {{value0}}',
  ],
  'Driving: {{value0}}': [
    'Jazda: {{value0}}',
    'Fahrzeit: {{value0}}',
    'Conduite : {{value0}}',
    'Conducción: {{value0}}',
  ],
  'Forecast clean energy: {{value0}}': [
    'Prognozowana czysta energia: {{value0}}',
    'Prognostizierte saubere Energie: {{value0}}',
    'Énergie propre prévue : {{value0}}',
    'Energía limpia prevista: {{value0}}',
  ],
  'Intermediate location {{value0}}': [
    'Punkt pośredni {{value0}}',
    'Zwischenziel {{value0}}',
    'Étape intermédiaire {{value0}}',
    'Ubicación intermedia {{value0}}',
  ],
  'Intermediate stop {{value0}}: {{value1}}': [
    'Postój pośredni {{value0}}: {{value1}}',
    'Zwischenstopp {{value0}}: {{value1}}',
    'Arrêt intermédiaire {{value0}} : {{value1}}',
    'Parada intermedia {{value0}}: {{value1}}',
  ],
  'Minimum reserve: {{value0}}': [
    'Minimalna rezerwa: {{value0}}',
    'Mindestreserve: {{value0}}',
    'Réserve minimale : {{value0}}',
    'Reserva mínima: {{value0}}',
  ],
  'Move stop {{value0}} down': [
    'Przesuń postój {{value0}} w dół',
    'Stopp {{value0}} nach unten verschieben',
    'Déplacer l’arrêt {{value0}} vers le bas',
    'Mover la parada {{value0}} hacia abajo',
  ],
  'Move stop {{value0}} up': [
    'Przesuń postój {{value0}} w górę',
    'Stopp {{value0}} nach oben verschieben',
    'Déplacer l’arrêt {{value0}} vers le haut',
    'Mover la parada {{value0}} hacia arriba',
  ],
  'Original route: {{value0}}': [
    'Trasa pierwotna: {{value0}}',
    'Ursprüngliche Route: {{value0}}',
    'Itinéraire initial : {{value0}}',
    'Ruta original: {{value0}}',
  ],
  'Remove preferred operator {{value0}}': [
    'Usuń preferowanego operatora {{value0}}',
    'Bevorzugten Betreiber {{value0}} entfernen',
    'Supprimer l’opérateur préféré {{value0}}',
    'Eliminar el operador preferido {{value0}}',
  ],
  'Remove stop {{value0}}': [
    'Usuń postój {{value0}}',
    'Stopp {{value0}} entfernen',
    'Supprimer l’arrêt {{value0}}',
    'Eliminar la parada {{value0}}',
  ],
  'Remove {{value0}}': [
    'Usuń {{value0}}',
    '{{value0}} entfernen',
    'Supprimer {{value0}}',
    'Eliminar {{value0}}',
  ],
  'Remove {{value0}} filter': [
    'Usuń filtr {{value0}}',
    'Filter {{value0}} entfernen',
    'Supprimer le filtre {{value0}}',
    'Eliminar el filtro {{value0}}',
  ],
  'Show all {{value0}} operators': [
    'Pokaż wszystkich operatorów ({{value0}})',
    'Alle {{value0}} Betreiber anzeigen',
    'Afficher les {{value0}} opérateurs',
    'Mostrar los {{value0}} operadores',
  ],
  'Starting point: {{value0}}': [
    'Punkt początkowy: {{value0}}',
    'Startpunkt: {{value0}}',
    'Point de départ : {{value0}}',
    'Punto de partida: {{value0}}',
  ],
  'Theme: {{value0}}': [
    'Motyw: {{value0}}',
    'Design: {{value0}}',
    'Thème : {{value0}}',
    'Tema: {{value0}}',
  ],
  'View details for {{value0}}': [
    'Wyświetl szczegóły: {{value0}}',
    'Details zu {{value0}} anzeigen',
    'Voir les détails de {{value0}}',
    'Ver detalles de {{value0}}',
  ],
  '{{value0}} charging stations found': [
    'Znalezione stacje ładowania: {{value0}}',
    '{{value0}} Ladestationen gefunden',
    '{{value0}} bornes de recharge trouvées',
    '{{value0}} estaciones de carga encontradas',
  ],
  '{{value0}} driving time': [
    'Czas jazdy: {{value0}}',
    'Fahrzeit: {{value0}}',
    'Temps de conduite : {{value0}}',
    'Tiempo de conducción: {{value0}}',
  ],
  '{{value0}} gCO₂/kWh': [
    '{{value0}} gCO₂/kWh',
    '{{value0}} gCO₂/kWh',
    '{{value0}} gCO₂/kWh',
    '{{value0}} gCO₂/kWh',
  ],
  '{{value0}} kW': [
    '{{value0}} kW',
    '{{value0}} kW',
    '{{value0}} kW',
    '{{value0}} kW',
  ],
  '{{value0}} kg CO₂': [
    '{{value0}} kg CO₂',
    '{{value0}} kg CO₂',
    '{{value0}} kg CO₂',
    '{{value0}} kg CO₂',
  ],
  '{{value0}} minutes': [
    '{{value0}} min',
    '{{value0}} Minuten',
    '{{value0}} minutes',
    '{{value0}} minutos',
  ],
  '{{value0}} of {{value1}} stations loaded': [
    'Wczytane stacje: {{value0}} z {{value1}}',
    '{{value0}} von {{value1}} Stationen geladen',
    '{{value0}} bornes chargées sur {{value1}}',
    '{{value0}} de {{value1}} estaciones cargadas',
  ],
  '{{value0}} operators selected': [
    'Wybrani operatorzy: {{value0}}',
    '{{value0}} Betreiber ausgewählt',
    '{{value0}} opérateurs sélectionnés',
    '{{value0}} operadores seleccionados',
  ],
  '{{value0}} percentage points above reserve': [
    '{{value0}} p.p. powyżej rezerwy',
    '{{value0}} Prozentpunkte über der Reserve',
    '{{value0}} points au-dessus de la réserve',
    '{{value0}} puntos porcentuales sobre la reserva',
  ],
  '{{value0}} preferred operator(s) configured.': [
    'Liczba preferowanych operatorów: {{value0}}.',
    '{{value0}} bevorzugte Betreiber konfiguriert.',
    '{{value0}} opérateurs préférés configurés.',
    '{{value0}} operadores preferidos configurados.',
  ],
  '{{value0}} selected': [
    'Wybrano: {{value0}}',
    '{{value0}} ausgewählt',
    '{{value0}} sélectionnés',
    '{{value0}} seleccionados',
  ],
  '{{value0}} stations on map': [
    'Stacje na mapie: {{value0}}',
    '{{value0}} Stationen auf der Karte',
    '{{value0}} bornes sur la carte',
    '{{value0}} estaciones en el mapa',
  ],
};

const CORRECTIONS = {
  'Charge smarter. Drive greener.': [
    'Ładuj inteligentniej. Podróżuj ekologiczniej.',
    'Intelligenter laden. Umweltfreundlicher fahren.',
    'Rechargez intelligemment. Roulez plus vert.',
    'Carga de forma inteligente. Conduce de forma sostenible.',
  ],
  'Explore stations': [
    'Przeglądaj stacje ładowania',
    'Ladestationen entdecken',
    'Explorer les bornes',
    'Explorar estaciones',
  ],
  'Explore charging stations': [
    'Przeglądaj stacje ładowania',
    'Ladestationen entdecken',
    'Explorer les bornes de recharge',
    'Explorar estaciones de carga',
  ],
  'Explore energy and emissions': [
    'Analiza energii i emisji',
    'Energie und Emissionen erkunden',
    'Explorer l’énergie et les émissions',
    'Explorar energía y emisiones',
  ],
  'charging session': [
    'sesja ładowania',
    'Ladevorgang',
    'session de recharge',
    'sesión de carga',
  ],
  'Charging session': [
    'Sesja ładowania',
    'Ladevorgang',
    'Session de recharge',
    'Sesión de carga',
  ],
  'Charging duration': [
    'Czas ładowania',
    'Ladedauer',
    'Durée de recharge',
    'Duración de carga',
  ],
  'Selected duration:': [
    'Wybrany czas ładowania:',
    'Gewählte Ladedauer:',
    'Durée sélectionnée :',
    'Duración seleccionada:',
  ],
  'Energy Mix': [
    'Miks energetyczny',
    'Energiemix',
    'Mix énergétique',
    'Mix energético',
  ],
  'Average daily electricity generation mix across the United Kingdom.': [
    'Średni dobowy miks energetyczny Wielkiej Brytanii.',
    'Durchschnittlicher täglicher Strommix im Vereinigten Königreich.',
    'Mix électrique quotidien moyen du Royaume-Uni.',
    'Mix eléctrico diario medio del Reino Unido.',
  ],
  'Discover EV charging stations across the United Kingdom and plan your next charge using the national electricity generation forecast.': [
    'Odkrywaj stacje ładowania pojazdów elektrycznych w Wielkiej Brytanii i planuj kolejne ładowanie na podstawie krajowej prognozy energetycznej.',
    'Entdecken Sie Ladestationen im Vereinigten Königreich und planen Sie Ihren nächsten Ladevorgang anhand der nationalen Stromprognose.',
    'Découvrez les bornes de recharge au Royaume-Uni et planifiez votre prochaine recharge grâce aux prévisions nationales de production électrique.',
    'Descubre estaciones de carga en el Reino Unido y planifica tu próxima recarga con la previsión nacional de generación eléctrica.',
  ],
  'Best Charging Window': [
    'Najlepszy czas ładowania',
    'Bestes Ladezeitfenster',
    'Meilleure période de recharge',
    'Mejor periodo de carga',
  ],
  'Clean Energy Today': [
    'Czysta energia dzisiaj',
    'Saubere Energie heute',
    'Énergie propre aujourd’hui',
    'Energía limpia hoy',
  ],
  'Cleanest Day': [
    'Najczystszy dzień energetycznie',
    'Tag mit dem saubersten Strommix',
    'Jour le plus propre',
    'Día con energía más limpia',
  ],
  'Estimated Carbon Intensity': [
    'Szacowana emisyjność energii',
    'Geschätzte CO₂-Intensität',
    'Intensité carbone estimée',
    'Intensidad de carbono estimada',
  ],
  'UK Charging Stations': [
    'Stacje ładowania w Wielkiej Brytanii',
    'Ladestationen im Vereinigten Königreich',
    'Bornes de recharge au Royaume-Uni',
    'Estaciones de carga del Reino Unido',
  ],
  'Three-day Energy Forecast': [
    'Trzydniowa prognoza energetyczna',
    'Drei-Tage-Energieprognose',
    'Prévisions énergétiques sur trois jours',
    'Previsión energética de tres días',
  ],
  'Smart': [
    'Smart',
    'Smart',
    'Intelligent',
    'Inteligente',
  ],
  'Plan cleaner charging': [
    'Zaplanuj bardziej ekologiczne ładowanie',
    'Umweltfreundlicheres Laden planen',
    'Planifier une recharge plus propre',
    'Planificar una carga más limpia',
  ],
  'for a greener UK': [
    'dla bardziej ekologicznej Wielkiej Brytanii',
    'für ein grüneres Großbritannien',
    'pour un Royaume-Uni plus vert',
    'por un Reino Unido más verde',
  ],
  'UK': ['UK', 'UK', 'UK', 'UK'],
};

function readJson(filePath) {
  return JSON.parse(
    fs.readFileSync(filePath, 'utf8')
      .replace(/^\uFEFF/, ''),
  );
}

function writeJson(filePath, data) {
  const sorted = Object.fromEntries(
    Object.entries(data).sort(
      ([first], [second]) =>
        first.localeCompare(second, 'en'),
    ),
  );

  fs.writeFileSync(
    filePath,
    JSON.stringify(sorted, null, 2) + '\n',
    'utf8',
  );
}

function normaliseEncoding(key) {
  return key.replaceAll('COâ‚‚', 'CO₂');
}

function placeholders(text) {
  return [
    ...text.matchAll(/\{\{[a-zA-Z0-9_]+\}\}/g),
  ].map((match) => match[0]).sort();
}

function validatePlaceholders(key, value, language) {
  const expected = placeholders(key);
  const actual = placeholders(value);

  if (
    JSON.stringify(expected) !==
    JSON.stringify(actual)
  ) {
    throw new Error(
      `Invalid placeholders in ${language}: ${key}`,
    );
  }
}

const templatePath = path.join(
  OUTPUT,
  'dictionary-template.json',
);

const template = readJson(templatePath);

const requested = readJson(
  path.join(
    OUTPUT,
    'dynamic-translation-keys.json',
  ),
);

const dynamicKeys = Object.keys(requested);

const dictionaries = Object.fromEntries(
  LANGUAGES.map((language) => [
    language,
    readJson(
      path.join(LOCALES, `${language}.json`),
    ),
  ]),
);

for (const rawKey of dynamicKeys) {
  const key = normaliseEncoding(rawKey);

  const translations = DYNAMIC_TRANSLATIONS[key];

  if (!translations) {
    throw new Error(
      `Missing dynamic translation: ${rawKey}`,
    );
  }

  if (translations.length !== LANGUAGES.length) {
    throw new Error(
      `Invalid translation count: ${key}`,
    );
  }

  template[rawKey] = '';

  LANGUAGES.forEach((language, index) => {
    const value = translations[index];

    validatePlaceholders(
      rawKey,
      value,
      language,
    );

    dictionaries[language][rawKey] = value;
  });
}

let correctionCount = 0;

for (const [key, translations] of
  Object.entries(CORRECTIONS)) {
  if (!Object.hasOwn(template, key)) continue;

  LANGUAGES.forEach((language, index) => {
    dictionaries[language][key] =
      translations[index];

    correctionCount++;
  });
}

const expectedKeys = Object.keys(template);

const report = LANGUAGES.map((language) => {
  const dictionary = dictionaries[language];

  const missing = expectedKeys.filter(
    (key) =>
      typeof dictionary[key] !== 'string' ||
      !dictionary[key].trim(),
  );

  const unexpected = Object.keys(dictionary).filter(
    (key) => !Object.hasOwn(template, key),
  );

  if (missing.length || unexpected.length) {
    throw new Error(
      `${language}: ${missing.length} missing, ` +
      `${unexpected.length} unexpected keys`,
    );
  }

  return {
    language,
    entries: Object.keys(dictionary).length,
    missing: missing.length,
    unexpected: unexpected.length,
  };
});

if (WRITE) {
  writeJson(templatePath, template);

  for (const language of LANGUAGES) {
    writeJson(
      path.join(LOCALES, `${language}.json`),
      dictionaries[language],
    );
  }
}

console.log('\nGreenChargeUK dictionary update');
console.log('--------------------------------');
console.log(`Mode: ${WRITE ? 'WRITE' : 'DRY RUN'}`);
console.log(`Dynamic keys: ${dynamicKeys.length}`);
console.log(
  `Dynamic translations: ${dynamicKeys.length * 4}`,
);
console.log(`Terminology corrections: ${correctionCount}`);
console.table(report);
console.log('Placeholder validation: PASS');
console.log('Dictionary consistency: PASS');
console.log(`Modified files: ${WRITE ? 5 : 0}`);
