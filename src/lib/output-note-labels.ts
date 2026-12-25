/**
 * Engine footer / base-caption wording. Mirrors `localise_note` in
 * tensr-api `app/output_labels.py` so the Report canvas matches export.
 */

const DEFAULT_NOTE_LANGUAGE = 'en';

const NOTE_LANGUAGE_CODES = new Set(['en', 'fr', 'de', 'es', 'it', 'pt', 'nl']);

function noteLanguage(raw: unknown): string {
  const code = String(raw ?? '')
    .trim()
    .toLowerCase()
    .replace('_', '-')
    .split('-')[0];
  if (!code) return DEFAULT_NOTE_LANGUAGE;
  return NOTE_LANGUAGE_CODES.has(code) ? code : DEFAULT_NOTE_LANGUAGE;
}

/** Base / Weighted base / Unweighted base — same catalogue as output-labels. */
const BASE_LABELS: Record<string, Record<string, string>> = {
  base: { en: 'Base', fr: 'Base', de: 'Basis', es: 'Base', it: 'Base', pt: 'Base', nl: 'Basis' },
  'weighted base': {
    en: 'Weighted base',
    fr: 'Base pondérée',
    de: 'Gewichtete Basis',
    es: 'Base ponderada',
    it: 'Base ponderata',
    pt: 'Base ponderada',
    nl: 'Gewogen basis',
  },
  'unweighted base': {
    en: 'Unweighted base',
    fr: 'Base non pondérée',
    de: 'Ungewichtete Basis',
    es: 'Base sin ponderar',
    it: 'Base non ponderata',
    pt: 'Base não ponderada',
    nl: 'Ongewogen basis',
  },
};

const NOTE_LANGS = ['fr', 'de', 'es', 'it', 'pt', 'nl'] as const;
type NoteLang = (typeof NOTE_LANGS)[number];
type NoteTemplates = Record<NoteLang, string>;
type NoteSentence = { pattern: string; flags: string; templates: NoteTemplates };

const NOTE_SENTENCES: NoteSentence[] = [
  {
    pattern: 'Weighting: (?<name>.+?)(?<detail> \\([^)]*\\))?(?:\\.|$)',
    flags: 'g',
    templates: {
      fr: 'Pondération : {name}{detail}.',
      de: 'Gewichtung: {name}{detail}.',
      es: 'Ponderación: {name}{detail}.',
      it: 'Ponderazione: {name}{detail}.',
      pt: 'Ponderação: {name}{detail}.',
      nl: 'Weging: {name}{detail}.',
    },
  },
  {
    pattern: 'Bases by question: (?<bases>.+)',
    flags: 'g',
    templates: {
      fr: 'Bases par question : {bases}',
      de: 'Basen nach Frage: {bases}',
      es: 'Bases por pregunta: {bases}',
      it: 'Basi per domanda: {bases}',
      pt: 'Bases por pergunta: {bases}',
      nl: 'Bases per vraag: {bases}',
    },
  },
  {
    pattern:
      'Comparisons use a (?<c>\\d+)% confidence level\\.(?: No multiple-comparison correction is applied(?: unless a step names one)?\\.)?',
    flags: 'g',
    templates: {
      fr: 'Les comparaisons utilisent un niveau de confiance de {c} %. Aucune correction pour comparaisons multiples n’est appliquée, sauf si une étape en nomme une.',
      de: 'Vergleiche verwenden ein Konfidenzniveau von {c} %. Eine Korrektur für Mehrfachvergleiche wird nur angewendet, wenn ein Schritt eine nennt.',
      es: 'Las comparaciones usan un nivel de confianza del {c} %. No se aplica corrección por comparaciones múltiples salvo que un paso nombre una.',
      it: 'I confronti usano un livello di confidenza del {c}%. Non si applica alcuna correzione per confronti multipli, salvo che un passaggio ne indichi una.',
      pt: 'As comparações usam um nível de confiança de {c}%. Não se aplica correção para comparações múltiplas, salvo se um passo nomear uma.',
      nl: 'Vergelijkingen gebruiken een betrouwbaarheidsniveau van {c}%. Er wordt geen correctie voor meervoudige vergelijkingen toegepast, tenzij een stap er een noemt.',
    },
  },
  {
    pattern: 'Figures shown: (?<names>[^.]+)\\.',
    flags: 'g',
    templates: {
      fr: 'Chiffres présentés: {names}.',
      de: 'Angezeigte Werte: {names}.',
      es: 'Cifras mostradas: {names}.',
      it: 'Figure mostrate: {names}.',
      pt: 'Figuras apresentadas: {names}.',
      nl: 'Getoonde cijfers: {names}.',
    },
  },
  {
    pattern:
      'Effective n is the Kish estimate, \\(sum of weights\\)\\u00b2 / sum of squared weights; Displayr estimates it with a different design-effect method, so its figure differs\\.',
    flags: 'g',
    templates: {
      fr: 'Le n effectif est l’estimation de Kish, (somme des poids)² / somme des poids au carré ; Displayr utilise une autre méthode d’effet de plan, d’où un chiffre différent.',
      de: 'Das effektive n ist die Kish-Schätzung, (Summe der Gewichte)² / Summe der quadrierten Gewichte; Displayr verwendet eine andere Designeffekt-Methode, daher weicht die Zahl ab.',
      es: 'El n efectivo es la estimación de Kish, (suma de pesos)² / suma de pesos al cuadrado; Displayr usa otro método de efecto de diseño, por eso la cifra difiere.',
      it: 'Il n effettivo è la stima di Kish, (somma dei pesi)² / somma dei pesi al quadrato; Displayr usa un altro metodo per l’effetto del disegno, quindi la cifra differisce.',
      pt: 'O n efetivo é a estimativa de Kish, (soma dos pesos)² / soma dos pesos ao quadrado; o Displayr usa outro método de efeito do desenho, por isso o valor difere.',
      nl: 'De effectieve n is de Kish-schatting, (som van de gewichten)² / som van de gekwadrateerde gewichten; Displayr gebruikt een andere designeffect-methode, dus het cijfer verschilt.',
    },
  },
  {
    pattern:
      'Column letters use a (?<mcc>[\\w ]+?) correction across the column pairs tested; Displayr applies no correction to column comparisons by default\\.',
    flags: 'g',
    templates: {
      fr: 'Les lettres de colonne utilisent une correction {mcc} sur les paires de colonnes testées ; Displayr n’applique aucune correction par défaut.',
      de: 'Die Spaltenbuchstaben verwenden eine {mcc}-Korrektur über die getesteten Spaltenpaare; Displayr wendet standardmäßig keine Korrektur an.',
      es: 'Las letras de columna usan una corrección {mcc} en los pares de columnas probados; Displayr no aplica ninguna corrección por defecto.',
      it: 'Le lettere di colonna usano una correzione {mcc} sulle coppie di colonne testate; Displayr non applica alcuna correzione per impostazione predefinita.',
      pt: 'As letras de coluna usam uma correção {mcc} nos pares de colunas testados; o Displayr não aplica nenhuma correção por defeito.',
      nl: 'De kolomletters gebruiken een {mcc}-correctie over de geteste kolomparen; Displayr past standaard geen correctie toe.',
    },
  },
  {
    pattern: 'Arrows use no multiple-comparison correction\\.',
    flags: 'g',
    templates: {
      fr: 'Les flèches n’utilisent aucune correction pour comparaisons multiples.',
      de: 'Die Pfeile verwenden keine Korrektur für mehrfache Vergleiche.',
      es: 'Las flechas no usan corrección por comparaciones múltiples.',
      it: 'Le frecce non usano alcuna correzione per confronti multipli.',
      pt: 'As setas não usam correção para comparações múltiplas.',
      nl: 'De pijlen gebruiken geen correctie voor meervoudige vergelijkingen.',
    },
  },
  {
    pattern:
      'Independent column proportions vs previous wave at (?<c>\\d+)% \\(Kish effective base\\)\\.',
    flags: 'g',
    templates: {
      fr: 'Proportions de colonne indépendantes vs vague précédente à {c} % (base effective de Kish).',
      de: 'Unabhängige Spaltenanteile gegenüber der Vorwelle bei {c} % (effektive Kish-Basis).',
      es: 'Proporciones de columna independientes frente a la ola anterior al {c} % (base efectiva de Kish).',
      it: 'Proporzioni di colonna indipendenti rispetto all’ondata precedente al {c}% (base effettiva di Kish).',
      pt: 'Proporções de coluna independentes face à vaga anterior a {c}% (base efetiva de Kish).',
      nl: 'Onafhankelijke kolomaandelen t.o.v. de vorige golf bij {c}% (effectieve Kish-basis).',
    },
  },
  {
    pattern: 'Column proportions test at (?<c>\\d+)%\\.',
    flags: 'g',
    templates: {
      fr: 'Test des proportions de colonne à {c} %.',
      de: 'Test der Spaltenanteile bei {c} %.',
      es: 'Prueba de proporciones de columna al {c} %.',
      it: 'Test delle proporzioni di colonna al {c}%.',
      pt: 'Teste das proporções de coluna a {c}%.',
      nl: 'Toets op kolomaandelen bij {c}%.',
    },
  },
  {
    pattern: 'Paired McNemar test at (?<c>\\d+)%\\.',
    flags: 'g',
    templates: {
      fr: 'Test de McNemar apparié à {c} %.',
      de: 'Gepaarter McNemar-Test bei {c} %.',
      es: 'Prueba de McNemar pareada al {c} %.',
      it: 'Test di McNemar appaiato al {c}%.',
      pt: 'Teste de McNemar emparelhado a {c}%.',
      nl: 'Gepaarde McNemar-toets bij {c}%.',
    },
  },
  {
    pattern: 'Letters mark a difference at (?<c>\\d+)%\\.',
    flags: 'g',
    templates: {
      fr: 'Les lettres indiquent une différence à {c} %.',
      de: 'Buchstaben markieren einen Unterschied bei {c} %.',
      es: 'Las letras marcan una diferencia al {c} %.',
      it: 'Le lettere indicano una differenza al {c}%.',
      pt: 'As letras marcam uma diferença a {c}%.',
      nl: 'Letters markeren een verschil bij {c}%.',
    },
  },
  {
    pattern: 'Lowercase letters mark a difference at (?<lo>\\d+)%; uppercase at (?<up>\\d+)%\\.',
    flags: 'g',
    templates: {
      fr: 'Les minuscules indiquent une différence à {lo} % ; les majuscules à {up} %.',
      de: 'Kleinbuchstaben markieren einen Unterschied bei {lo} %; Großbuchstaben bei {up} %.',
      es: 'Las minúsculas marcan una diferencia al {lo} %; las mayúsculas al {up} %.',
      it: 'Le minuscole indicano una differenza al {lo}%; le maiuscole al {up}%.',
      pt: 'As minúsculas marcam uma diferença a {lo}%; as maiúsculas a {up}%.',
      nl: 'Kleine letters markeren een verschil bij {lo}%; hoofdletters bij {up}%.',
    },
  },
  {
    pattern: 'A letter marks a value significantly higher than that column\\.',
    flags: 'g',
    templates: {
      fr: 'Une lettre indique une valeur significativement supérieure à celle de cette colonne.',
      de: 'Ein Buchstabe markiert einen signifikant höheren Wert als in dieser Spalte.',
      es: 'Una letra marca un valor significativamente mayor que el de esa columna.',
      it: 'Una lettera indica un valore significativamente superiore a quello di quella colonna.',
      pt: 'Uma letra marca um valor significativamente superior ao dessa coluna.',
      nl: 'Een letter markeert een significant hogere waarde dan in die kolom.',
    },
  },
  {
    pattern: 'A letter marks a value significantly higher than that row\\.',
    flags: 'g',
    templates: {
      fr: 'Une lettre indique une valeur significativement supérieure à celle de cette ligne.',
      de: 'Ein Buchstabe markiert einen signifikant höheren Wert als in dieser Zeile.',
      es: 'Una letra marca un valor significativamente mayor que el de esa fila.',
      it: 'Una lettera indica un valore significativamente superiore a quello di quella riga.',
      pt: 'Uma letra marca um valor significativamente superior ao dessa linha.',
      nl: 'Een letter markeert een significant hogere waarde dan in die rij.',
    },
  },
  {
    pattern: 'A letter marks a significant change from the previous wave\\.',
    flags: 'g',
    templates: {
      fr: 'Une lettre indique un changement significatif par rapport à la vague précédente.',
      de: 'Ein Buchstabe markiert eine signifikante Veränderung gegenüber der Vorwelle.',
      es: 'Una letra marca un cambio significativo respecto a la ola anterior.',
      it: 'Una lettera indica un cambiamento significativo rispetto all’ondata precedente.',
      pt: 'Uma letra marca uma alteração significativa face à vaga anterior.',
      nl: 'Een letter markeert een significante verandering ten opzichte van de vorige golf.',
    },
  },
  {
    pattern: 'Letters mark a difference between columns\\.',
    flags: 'g',
    templates: {
      fr: 'Les lettres indiquent une différence entre colonnes.',
      de: 'Buchstaben markieren einen Unterschied zwischen Spalten.',
      es: 'Las letras marcan una diferencia entre columnas.',
      it: 'Le lettere indicano una differenza tra colonne.',
      pt: 'As letras marcam uma diferença entre colunas.',
      nl: 'Letters markeren een verschil tussen kolommen.',
    },
  },
  {
    pattern:
      'Banner crosstab of (?<stub>.+?) by (?<by>.+?) with column percentages and significance letters \\((?<base>[^)]+)\\)\\.',
    flags: 'g',
    templates: {
      fr: 'Tableau croisé de {stub} par {by} avec pourcentages en colonne et lettres de significativité ({base}).',
      de: 'Banner-Kreuztabelle von {stub} nach {by} mit Spaltenanteilen und Signifikanzbuchstaben ({base}).',
      es: 'Tabla cruzada de {stub} por {by} con porcentajes de columna y letras de significación ({base}).',
      it: 'Tabella crociata di {stub} per {by} con percentuali di colonna e lettere di significatività ({base}).',
      pt: 'Tabela cruzada de {stub} por {by} com percentagens de coluna e letras de significância ({base}).',
      nl: 'Banner-kruistabel van {stub} naar {by} met kolompercentages en significantieletters ({base}).',
    },
  },
  {
    pattern:
      "Banner crosstab of (?<stub>.+?) by (?<by>.+?) with column percentages and significance letters\\. Each brand's base is the people who answered, not all (?<n>[\\d,\\.]+) respondents\\.",
    flags: 'g',
    templates: {
      fr: 'Tableau croisé de {stub} par {by} avec pourcentages en colonne et lettres de significativité. La base de chaque marque est les personnes qui ont répondu, pas les {n} répondants au total.',
      de: 'Banner-Kreuztabelle von {stub} nach {by} mit Spaltenanteilen und Signifikanzbuchstaben. Die Basis jeder Marke sind die Personen, die geantwortet haben, nicht alle {n} Befragten.',
      es: 'Tabla cruzada de {stub} por {by} con porcentajes de columna y letras de significación. La base de cada marca son quienes respondieron, no los {n} encuestados en total.',
      it: 'Tabella crociata di {stub} per {by} con percentuali di colonna e lettere di significatività. La base di ogni marca sono chi ha risposto, non tutti i {n} intervistati.',
      pt: 'Tabela cruzada de {stub} por {by} com percentagens de coluna e letras de significância. A base de cada marca são quem respondeu, não os {n} respondentes no total.',
      nl: 'Banner-kruistabel van {stub} naar {by} met kolompercentages en significantieletters. De basis van elk merk zijn de mensen die hebben geantwoord, niet alle {n} respondenten.',
    },
  },
  {
    pattern:
      'Banner crosstab of (?<stub>.+?) by (?<by>.+?) with column percentages and significance letters\\.',
    flags: 'g',
    templates: {
      fr: 'Tableau croisé de {stub} par {by} avec pourcentages en colonne et lettres de significativité.',
      de: 'Banner-Kreuztabelle von {stub} nach {by} mit Spaltenanteilen und Signifikanzbuchstaben.',
      es: 'Tabla cruzada de {stub} por {by} con porcentajes de columna y letras de significación.',
      it: 'Tabella crociata di {stub} per {by} con percentuali di colonna e lettere di significatività.',
      pt: 'Tabela cruzada de {stub} por {by} com percentagens de coluna e letras de significância.',
      nl: 'Banner-kruistabel van {stub} naar {by} met kolompercentages en significantieletters.',
    },
  },
  {
    pattern: '\\bthe people who answered\\b',
    flags: 'g',
    templates: {
      fr: 'les personnes qui ont répondu',
      de: 'die Personen, die geantwortet haben',
      es: 'quienes respondieron',
      it: 'chi ha risposto',
      pt: 'quem respondeu',
      nl: 'de mensen die hebben geantwoord',
    },
  },
  {
    pattern: '\\bpeople who answered\\b',
    flags: 'g',
    templates: {
      fr: 'personnes qui ont répondu',
      de: 'Personen, die geantwortet haben',
      es: 'quienes respondieron',
      it: 'chi ha risposto',
      pt: 'quem respondeu',
      nl: 'mensen die hebben geantwoord',
    },
  },
  {
    pattern: '\\banswered (?<a>[\\d,\\.]+) of (?<b>[\\d,\\.]+)',
    flags: 'g',
    templates: {
      fr: '{a} réponses sur {b}',
      de: '{a} von {b} beantwortet',
      es: '{a} de {b} respondieron',
      it: '{a} su {b} hanno risposto',
      pt: '{a} de {b} responderam',
      nl: '{a} van {b} beantwoord',
    },
  },
  {
    pattern: '\\ball respondents\\b',
    flags: 'g',
    templates: {
      fr: 'tous les répondants',
      de: 'alle Befragten',
      es: 'todos los encuestados',
      it: 'tutti gli intervistati',
      pt: 'todos os respondentes',
      nl: 'alle respondenten',
    },
  },
  {
    pattern: '\\bnot all (?<n>[\\d,\\.]+) respondents\\b',
    flags: 'g',
    templates: {
      fr: 'pas les {n} répondants au total',
      de: 'nicht alle {n} Befragten',
      es: 'no los {n} encuestados en total',
      it: 'non tutti i {n} intervistati',
      pt: 'não os {n} respondentes no total',
      nl: 'niet alle {n} respondenten',
    },
  },
  {
    pattern: '(?<n>[\\d,\\.]+) rows in base',
    flags: 'g',
    templates: {
      fr: '{n} lignes en base',
      de: '{n} Zeilen in der Basis',
      es: '{n} filas en la base',
      it: '{n} righe in base',
      pt: '{n} linhas na base',
      nl: '{n} rijen in de basis',
    },
  },
  {
    pattern: '\\bKish effective n\\b',
    flags: 'g',
    templates: {
      fr: 'n effectif de Kish',
      de: 'effektives n (Kish)',
      es: 'n efectivo de Kish',
      it: 'n effettivo di Kish',
      pt: 'n efetivo de Kish',
      nl: 'effectieve n (Kish)',
    },
  },
  {
    pattern: '\\bKish n\\b',
    flags: 'g',
    templates: {
      fr: 'n de Kish',
      de: 'n (Kish)',
      es: 'n de Kish',
      it: 'n di Kish',
      pt: 'n de Kish',
      nl: 'n (Kish)',
    },
  },
  {
    pattern: '\\(Kish effective base\\)',
    flags: 'g',
    templates: {
      fr: '(base effective de Kish)',
      de: '(effektive Kish-Basis)',
      es: '(base efectiva de Kish)',
      it: '(base effettiva di Kish)',
      pt: '(base efetiva de Kish)',
      nl: '(effectieve Kish-basis)',
    },
  },
  {
    pattern: String.raw`Letters:\s*(?<c>\d+)%\s*vs column`,
    flags: 'g',
    templates: {
      fr: 'Lettres : {c} % vs colonne',
      de: 'Buchstaben: {c} % vs Spalte',
      es: 'Letras: {c} % vs columna',
      it: 'Lettere: {c}% vs colonna',
      pt: 'Letras: {c}% vs coluna',
      nl: 'Letters: {c}% vs kolom',
    },
  },
];

const NOTE_SEGMENT = '(?:^|(?<=· )|(?<=; )|(?<=\\. )|(?<=— )|(?<=– )|(?<=- ))';

const NOTE_LEAD_WORDS: Record<string, NoteTemplates> = {
  weight: {
    fr: 'Poids',
    de: 'Gewichtung',
    es: 'Ponderación',
    it: 'Peso',
    pt: 'Peso',
    nl: 'Weging',
  },
  population: {
    fr: 'Population',
    de: 'Grundgesamtheit',
    es: 'Población',
    it: 'Popolazione',
    pt: 'População',
    nl: 'Populatie',
  },
};

const NOTE_PLAIN_WORDS: Record<string, NoteTemplates> = {
  unweighted: {
    fr: 'non pondéré',
    de: 'ungewichtet',
    es: 'sin ponderar',
    it: 'non ponderato',
    pt: 'não ponderado',
    nl: 'ongewogen',
  },
  weighted: {
    fr: 'pondéré',
    de: 'gewichtet',
    es: 'ponderado',
    it: 'ponderato',
    pt: 'ponderado',
    nl: 'gewogen',
  },
  answered: {
    fr: 'répondants',
    de: 'Beantwortet',
    es: 'respondieron',
    it: 'risposto',
    pt: 'responderam',
    nl: 'beantwoord',
  },
  asked: {
    fr: 'interrogés',
    de: 'Befragte',
    es: 'preguntados',
    it: 'interrogati',
    pt: 'perguntados',
    nl: 'gevraagd',
  },
};

const NOTE_MCC_WORDS: Record<string, NoteTemplates> = {
  'false discovery rate': {
    fr: 'taux de fausses découvertes',
    de: 'False-Discovery-Rate',
    es: 'tasa de falsos descubrimientos',
    it: 'tasso di falsa scoperta',
    pt: 'taxa de falsas descobertas',
    nl: 'false discovery rate',
  },
  Bonferroni: {
    fr: 'Bonferroni',
    de: 'Bonferroni',
    es: 'Bonferroni',
    it: 'Bonferroni',
    pt: 'Bonferroni',
    nl: 'Bonferroni',
  },
};

/** English statistic labels (and code aliases) → language text. Mirrors output-labels. */
const FIGURES_STAT_LABELS: Record<string, Record<string, string>> = {
  'column %': {
    en: 'Column %',
    fr: '% colonne',
    de: 'Spalten-%',
    es: '% columna',
    it: '% colonna',
    pt: '% coluna',
    nl: 'Kolom-%',
  },
  'row %': {
    en: 'Row %',
    fr: '% ligne',
    de: 'Zeilen-%',
    es: '% fila',
    it: '% riga',
    pt: '% linha',
    nl: 'Rij-%',
  },
  'total %': {
    en: 'Total %',
    fr: '% total',
    de: 'Gesamt-%',
    es: '% total',
    it: '% totale',
    pt: '% total',
    nl: 'Totaal-%',
  },
  mean: {
    en: 'Mean',
    fr: 'Moyenne',
    de: 'Mittelwert',
    es: 'Media',
    it: 'Media',
    pt: 'Média',
    nl: 'Gemiddelde',
  },
  median: {
    en: 'Median',
    fr: 'Médiane',
    de: 'Median',
    es: 'Mediana',
    it: 'Mediana',
    pt: 'Mediana',
    nl: 'Mediaan',
  },
  count: {
    en: 'Count',
    fr: 'Effectif',
    de: 'Anzahl',
    es: 'Recuento',
    it: 'Conteggio',
    pt: 'Contagem',
    nl: 'Aantal',
  },
  'standard deviation': {
    en: 'Standard deviation',
    fr: 'Écart type',
    de: 'Standardabweichung',
    es: 'Desviación típica',
    it: 'Deviazione standard',
    pt: 'Desvio padrão',
    nl: 'Standaarddeviatie',
  },
  index: {
    en: 'Index',
    fr: 'Indice',
    de: 'Index',
    es: 'Índice',
    it: 'Indice',
    pt: 'Índice',
    nl: 'Index',
  },
  'projected thousands': {
    en: 'Projected thousands',
    fr: 'Milliers projetés',
    de: 'Projizierte Tausender',
    es: 'Miles proyectados',
    it: 'Migliaia proiettate',
    pt: 'Milhares projetados',
    nl: 'Geprojecteerde duizendtallen',
  },
  'unweighted base': {
    en: 'Unweighted base',
    fr: 'Base non pondérée',
    de: 'Ungewichtete Basis',
    es: 'Base sin ponderar',
    it: 'Base non ponderata',
    pt: 'Base não ponderada',
    nl: 'Ongewogen basis',
  },
  'effective base': {
    en: 'Effective base',
    fr: 'Base effective',
    de: 'Effektive Basis',
    es: 'Base efectiva',
    it: 'Base effettiva',
    pt: 'Base efetiva',
    nl: 'Effectieve basis',
  },
  'weighted base': {
    en: 'Weighted base',
    fr: 'Base pondérée',
    de: 'Gewichtete Basis',
    es: 'Base ponderada',
    it: 'Base ponderata',
    pt: 'Base ponderada',
    nl: 'Gewogen basis',
  },
  'standard error': {
    en: 'Standard error',
    fr: 'Erreur type',
    de: 'Standardfehler',
    es: 'Error estándar',
    it: 'Errore standard',
    pt: 'Erro padrão',
    nl: 'Standaardfout',
  },
  'responses %': {
    en: 'Responses %',
    fr: '% réponses',
    de: 'Antworten-%',
    es: '% respuestas',
    it: '% risposte',
    pt: '% respostas',
    nl: 'Antwoorden-%',
  },
  'confidence interval': {
    en: 'Confidence interval',
    fr: 'Intervalle de confiance',
    de: 'Konfidenzintervall',
    es: 'Intervalo de confianza',
    it: 'Intervallo di confidenza',
    pt: 'Intervalo de confiança',
    nl: 'Betrouwbaarheidsinterval',
  },
};

const FIGURES_STAT_ALIASES: Record<string, string> = {
  'column percent': 'column %',
  'column proportion': 'column %',
  column_proportion: 'column %',
  'row percent': 'row %',
  'row proportion': 'row %',
  row_proportion: 'row %',
  'column mean': 'mean',
  column_mean: 'mean',
  'total percent': 'total %',
  'total proportion': 'total %',
  total_proportion: 'total %',
  'std dev': 'standard deviation',
  'std. dev.': 'standard deviation',
  sd: 'standard deviation',
  projected_thousands: 'projected thousands',
  'projected 000s': 'projected thousands',
  unweighted_base: 'unweighted base',
  effective_base: 'effective base',
  standard_error: 'standard error',
  column_responses_percent: 'responses %',
  confidence_interval: 'confidence interval',
  counts: 'count',
};

function localiseFiguresStatName(name: string, language: NoteLang): string {
  const folded = name.trim().toLowerCase();
  const key = FIGURES_STAT_ALIASES[folded] || folded;
  const entry = FIGURES_STAT_LABELS[key];
  if (!entry) return name.trim();
  return entry[language] || entry.en || name.trim();
}

function localiseFiguresStatNameList(names: string, language: NoteLang): string {
  return names
    .split(',')
    .map(part => (part.trim() ? localiseFiguresStatName(part, language) : part.trim()))
    .join(', ');
}

function capLike(source: string, text: string): string {
  return /^[A-Z]/.test(source) ? text.slice(0, 1).toUpperCase() + text.slice(1) : text;
}

function fillTemplate(template: string, groups: Record<string, string>): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) => groups[key] ?? '');
}

function builtInBaseLabel(key: string, language: string): string {
  const entry = BASE_LABELS[key] || {};
  const lang = noteLanguage(language);
  return entry[lang] || entry[DEFAULT_NOTE_LANGUAGE] || key;
}

function groupsFromReplaceArgs(args: unknown[]): Record<string, string> {
  const maybe = args[args.length - 1];
  if (!maybe || typeof maybe !== 'object' || Array.isArray(maybe)) return {};
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(maybe as Record<string, unknown>)) {
    if (value == null) continue;
    out[key] = String(value);
  }
  return out;
}

/** Translate engine footer wording; figures and data labels stay as written.
 * English / blank / unknown languages come back unchanged. Safe to call twice.
 */
export function localiseNote(text: unknown, options?: { language?: string }): string {
  const original = text == null ? '' : String(text);
  const lang = noteLanguage(options?.language);
  if (lang === DEFAULT_NOTE_LANGUAGE || !original.trim()) return original;
  if (!(NOTE_LANGS as readonly string[]).includes(lang)) return original;
  const language = lang as NoteLang;
  let out = original;
  for (const sentence of NOTE_SENTENCES) {
    const re = new RegExp(sentence.pattern, sentence.flags);
    out = out.replace(re, (...args: unknown[]) => {
      const filled = groupsFromReplaceArgs(args);
      if (filled.mcc) filled.mcc = NOTE_MCC_WORDS[filled.mcc]?.[language] || filled.mcc;
      if (filled.names) filled.names = localiseFiguresStatNameList(filled.names, language);
      return fillTemplate(sentence.templates[language], filled);
    });
  }
  for (const [key, words] of Object.entries(NOTE_LEAD_WORDS)) {
    const re = new RegExp(`(${NOTE_SEGMENT})(${key})(?=\\s*:|\\s+[A-Z0-9])`, 'gi');
    out = out.replace(re, (_m, _seg: string, word: string) => capLike(word, words[language]));
  }
  for (const key of ['unweighted base', 'weighted base'] as const) {
    const re = new RegExp(`\\b${key}\\b`, 'gi');
    out = out.replace(re, () => builtInBaseLabel(key, language));
  }
  for (const [key, words] of Object.entries(NOTE_PLAIN_WORDS)) {
    const re = new RegExp(`\\b${key}\\b(?=\\s*(?:[(,;)\u00b7]|\\d|n\\s*=|$))`, 'gi');
    out = out.replace(re, (word: string) => capLike(word, words[language]));
  }
  {
    const re = new RegExp(`(${NOTE_SEGMENT})(base)(?=\\s*:|\\s+\\d|\\s*,)`, 'gi');
    out = out.replace(re, () => builtInBaseLabel('base', language));
  }
  return localiseNumberGroups(out, language);
}

const NOTE_THOUSANDS_SEP: Record<NoteLang, string> = {
  fr: '\u202f',
  nl: '\u202f',
  pt: '\u202f',
  de: '.',
  es: '.',
  it: '.',
};

function formatEngineNumber(value: number, language: NoteLang): string {
  const digits = String(Math.round(value));
  const sep = NOTE_THOUSANDS_SEP[language];
  const parts: string[] = [];
  let rest = digits;
  while (rest) {
    parts.unshift(rest.slice(-3));
    rest = rest.slice(0, -3);
  }
  return parts.join(sep);
}

function localiseNumberGroups(text: string, language: NoteLang): string {
  return text.replace(/(?<![\d.])(\d{1,3}(?:,\d{3})+)(?![\d])/g, match =>
    formatEngineNumber(Number(match.replace(/,/g, '')), language)
  );
}
