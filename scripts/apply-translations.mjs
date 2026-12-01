
import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';

const ROOT = process.cwd();

const SOURCE = path.join(
  ROOT,
  'apps',
  'frontend',
  'src',
);

const OUTPUT = path.join(
  ROOT,
  'scripts',
  'i18n-output',
);

const APPLY = process.argv.includes('--write');

const DICTIONARY = JSON.parse(
  fs.readFileSync(
    path.join(OUTPUT, 'dictionary-template.json'),
    'utf8',
  ),
);

const LOCATIONS = JSON.parse(
  fs.readFileSync(
    path.join(OUTPUT, 'translation-locations.json'),
    'utf8',
  ),
);

const PROTECTED = new Set([
  'GreenChargeUK',
  'GreenCharge',
  'Open Charge Map',
  'OpenStreetMap contributors',
  'OSRM',
  'Europe/London',
  'UK Carbon Intensity API',
  'CCS Type 1',
  'CCS Type 2',
  'CHAdeMO',
  'NACS',
  'Type 1 (J1772)',
  'Type 2',
  'CO₂ (kg)',
  'gCO₂/kWh',
  'kg CO₂',
  'kg',
  'kW+',
  'kWh/100',
  'min',
]);

const ATTRIBUTES = new Set([
  'title',
  'label',
  'description',
  'placeholder',
  'alt',
  'aria-label',
  'aria-description',
  'aria-valuetext',
  'aria-roledescription',
  'sectionName',
  'emptyMessage',
  'loadingMessage',
  'errorMessage',
  'heading',
  'message',
  'helperText',
  'buttonLabel',
]);

const REPORT = {
  mode: APPLY ? 'WRITE' : 'DRY RUN',
  scannedFiles: 0,
  affectedFiles: 0,
  translatedOccurrences: 0,
  skippedOccurrences: 0,
  files: [],
  skipped: [],
};

const pendingWrites = [];

function normalise(text) {
  return text.replace(/\s+/g, ' ').trim();
}

function hasTranslation(text) {
  const key = normalise(text);

  return (
    !PROTECTED.has(key) &&
    Object.hasOwn(DICTIONARY, key)
  );
}

function decode(text) {
  const entities = {
    '&amp;': '&',
    '&lt;': '<',
    '&gt;': '>',
    '&quot;': '"',
    '&apos;': "'",
    '&#39;': "'",
    '&nbsp;': '\u00a0',
  };

  return text.replace(
    /&(?:amp|lt|gt|quot|apos|nbsp|#39);/g,
    (entity) => entities[entity] ?? entity,
  );
}

function quote(text) {
  return JSON.stringify(text);
}

function jsxTextValue(text) {
  const lines = text.split(/\r\n|\n|\r/);
  let result = '';

  for (let index = 0; index < lines.length; index++) {
    let line = lines[index].replace(/\t/g, ' ');

    if (index !== 0) {
      line = line.replace(/^ +/, '');
    }

    if (index !== lines.length - 1) {
      line = line.replace(/ +$/, '');
    }

    if (!line) continue;

    if (result && index > 0) {
      result += ' ';
    }

    result += line;
  }

  return decode(result);
}

function canModify(file) {
  return (
    file.endsWith('.tsx') &&
    !/\.(test|spec|stories)\.tsx$/.test(file) &&
    (
      file.startsWith('components/') ||
      file.startsWith('pages/') ||
      file === 'App.tsx'
    )
  );
}

function relativeImport(filePath) {
  const target = path.join(
    SOURCE,
    'i18n',
    'TranslatedText',
  );

  let relative = path.relative(
    path.dirname(filePath),
    target,
  ).replaceAll('\\', '/');

  if (!relative.startsWith('.')) {
    relative = `./${relative}`;
  }

  return relative;
}

function getLocation(source, node) {
  const location =
    source.getLineAndCharacterOfPosition(
      node.getStart(source),
    );

  return {
    line: location.line + 1,
    column: location.character + 1,
  };
}

function transformFile(relativeFile) {
  const filePath = path.join(SOURCE, relativeFile);

  const content = fs.readFileSync(
    filePath,
    'utf8',
  );

  const source = ts.createSourceFile(
    filePath,
    content,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TSX,
  );

  if (content.includes('GreenChargeTranslatedText')) {
    throw new Error(
      `File appears to have been translated already: ${relativeFile}`,
    );
  }

  if (source.parseDiagnostics.length > 0) {
    throw new Error(
      `Existing syntax errors: ${relativeFile}`,
    );
  }

  const edits = [];

  function replace(node, replacement) {
    edits.push({
      start: ts.isJsxText(node)
        ? node.getFullStart()
        : node.getStart(source),
      end: node.getEnd(),
      replacement,
    });
  }

  function skip(node, reason) {
    REPORT.skippedOccurrences++;

    REPORT.skipped.push({
      file: relativeFile,
      ...getLocation(source, node),
      reason,
      code: node.getText(source).slice(0, 300),
    });
  }

  function renderText(key, original) {
    return (
      '<GreenChargeTranslatedText ' +
      `text={${quote(key)}} ` +
      `fallback={${quote(original)}} />`
    );
  }

  function visit(node) {
    if (ts.isJsxText(node)) {
      const original = jsxTextValue(node.text);
      const key = normalise(node.text);

      if (
        original.trim() &&
        hasTranslation(key)
      ) {
        replace(
          node,
          renderText(key, original),
        );
      }

      return;
    }

    if (ts.isJsxAttribute(node)) {
      const name = node.name.getText(source);

      if (
        ATTRIBUTES.has(name) &&
        node.initializer
      ) {
        skip(
          node,
          'Attribute requires string translation binding.',
        );
      }

      return;
    }

    if (
      ts.isJsxExpression(node) &&
      !ts.isJsxAttribute(node.parent)
    ) {
      const expression = node.expression;

      if (!expression) return;

      if (
        ts.isStringLiteral(expression) ||
        ts.isNoSubstitutionTemplateLiteral(expression)
      ) {
        if (hasTranslation(expression.text)) {
          replace(
            expression,
            renderText(
              normalise(expression.text),
              expression.text,
            ),
          );
        }

        return;
      }

      if (
        ts.isConditionalExpression(expression) ||
        ts.isBinaryExpression(expression) ||
        ts.isTemplateExpression(expression)
      ) {
        skip(
          expression,
          'Dynamic expression requires controlled translation.',
        );
      }
    }

    ts.forEachChild(node, visit);
  }

  visit(source);

  REPORT.scannedFiles++;

  if (edits.length === 0) return;

  const descending = edits.sort(
    (a, b) => b.start - a.start,
  );

  let updated = content;
  let previousStart = content.length;

  for (const edit of descending) {
    if (edit.end > previousStart) {
      throw new Error(
        `Overlapping edits in ${relativeFile}`,
      );
    }

    updated =
      updated.slice(0, edit.start) +
      edit.replacement +
      updated.slice(edit.end);

    previousStart = edit.start;
  }

  const newline = content.includes('\r\n')
    ? '\r\n'
    : '\n';

  const importLine =
    'import { TranslatedText as GreenChargeTranslatedText } ' +
    `from '${relativeImport(filePath)}';`;

  updated = importLine + newline + updated;

  const validation = ts.createSourceFile(
    filePath,
    updated,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TSX,
  );

  if (validation.parseDiagnostics.length > 0) {
    throw new Error(
      `Generated syntax errors: ${relativeFile}`,
    );
  }

  REPORT.affectedFiles++;
  REPORT.translatedOccurrences += edits.length;

  REPORT.files.push({
    file: relativeFile,
    replacements: edits.length,
  });

  pendingWrites.push({
    filePath,
    content: updated,
  });
}

const files = [
  ...new Set(
    LOCATIONS.flatMap(
      (entry) => entry.locations.map(
        (location) => location.file,
      ),
    ),
  ),
].filter(canModify).sort();

for (const file of files) {
  transformFile(file);
}

fs.mkdirSync(OUTPUT, {
  recursive: true,
});

fs.writeFileSync(
  path.join(OUTPUT, 'application-report.json'),
  JSON.stringify(REPORT, null, 2) + '\n',
  'utf8',
);

if (APPLY) {
  const requiredComponent = path.join(
    SOURCE,
    'i18n',
    'TranslatedText.tsx',
  );

  if (!fs.existsSync(requiredComponent)) {
    throw new Error(
      'TranslatedText.tsx is missing. No files modified.',
    );
  }

  for (const item of pendingWrites) {
    fs.writeFileSync(
      item.filePath,
      item.content,
      'utf8',
    );
  }
}

console.log('\nGreenChargeUK translation integration');
console.log('-------------------------------------');
console.log(`Mode: ${REPORT.mode}`);
console.log(`Scanned files: ${REPORT.scannedFiles}`);
console.log(`Affected files: ${REPORT.affectedFiles}`);
console.log(
  `Translation replacements: ${REPORT.translatedOccurrences}`,
);
console.log(
  `Review items: ${REPORT.skippedOccurrences}`,
);
console.log(
  `Modified files: ${APPLY ? pendingWrites.length : 0}`,
);
console.log(
  'Report: scripts/i18n-output/application-report.json',
);

if (!APPLY) {
  console.log(
    '\nDRY RUN completed. No application files modified.',
  );
}
