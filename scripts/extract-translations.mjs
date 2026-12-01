
import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';

const ROOT = process.cwd();

const SOURCE_DIRECTORY = path.join(
  ROOT,
  'apps',
  'frontend',
  'src',
);

const OUTPUT_DIRECTORY = path.join(
  ROOT,
  'scripts',
  'i18n-output',
);

const TRANSLATABLE_ATTRIBUTES = new Set([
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

const EXCLUDED_DIRECTORIES = new Set([
  'node_modules',
  'dist',
  'build',
  'coverage',
  '__tests__',
  '__mocks__',
  'locales',
  'i18n',
]);

const entries = new Map();
const manualReview = [];

let scannedFiles = 0;

function normaliseText(value) {
  return value.replace(/\s+/g, ' ').trim();
}

function isCandidate(value) {
  const text = normaliseText(value);

  if (text.length < 2) return false;
  if (!/[a-zA-Z]/.test(text)) return false;

  if (/^(https?:|mailto:|tel:|\/)/i.test(text)) {
    return false;
  }

  if (/^[\d\s.,%+-]+$/.test(text)) {
    return false;
  }

  if (/^(GB|PL|DE|FR|ES|EN|GBP|EUR|UTC|GPS|API|EV|CO2|CO₂|kWh|kW|km|mi)$/.test(text)) {
    return false;
  }

  return true;
}

function collectFiles(directory) {
  const files = [];

  for (const entry of fs.readdirSync(directory, {
    withFileTypes: true,
  })) {
    const fullPath = path.join(directory, entry.name);

    if (entry.isDirectory()) {
      if (!EXCLUDED_DIRECTORIES.has(entry.name)) {
        files.push(...collectFiles(fullPath));
      }

      continue;
    }

    if (!/\.(tsx|ts)$/.test(entry.name)) continue;

    if (/\.(test|spec|stories|d)\.(tsx|ts)$/.test(entry.name)) {
      continue;
    }

    files.push(fullPath);
  }

  return files.sort();
}

function getLocation(source, node) {
  const position =
    source.getLineAndCharacterOfPosition(
      node.getStart(source),
    );

  return {
    file: path.relative(
      SOURCE_DIRECTORY,
      source.fileName,
    ).replaceAll('\\', '/'),
    line: position.line + 1,
    column: position.character + 1,
  };
}

function addEntry(value, source, node, category) {
  const text = normaliseText(value);

  if (!isCandidate(text)) return;

  const location = {
    ...getLocation(source, node),
    category,
  };

  const existing = entries.get(text);

  if (existing) {
    existing.locations.push(location);
    return;
  }

  entries.set(text, {
    text,
    locations: [location],
  });
}

function addManualReview(
  source,
  node,
  category,
  reason,
) {
  manualReview.push({
    ...getLocation(source, node),
    category,
    reason,
    code: node.getText(source).slice(0, 500),
  });
}

function getPropertyName(node) {
  if (
    ts.isIdentifier(node) ||
    ts.isStringLiteral(node)
  ) {
    return node.text;
  }

  return null;
}

function scanExpression(node, source, category) {
  if (!node) return;

  if (
    ts.isStringLiteral(node) ||
    ts.isNoSubstitutionTemplateLiteral(node)
  ) {
    addEntry(node.text, source, node, category);
    return;
  }

  if (ts.isTemplateExpression(node)) {
    addManualReview(
      source,
      node,
      category,
      'Dynamic template requires interpolation.',
    );

    return;
  }

  if (ts.isConditionalExpression(node)) {
    scanExpression(node.whenTrue, source, category);
    scanExpression(node.whenFalse, source, category);
    return;
  }

  if (ts.isParenthesizedExpression(node)) {
    scanExpression(node.expression, source, category);
    return;
  }

  if (ts.isBinaryExpression(node)) {
    const operator = node.operatorToken.kind;

    if (operator === ts.SyntaxKind.AmpersandAmpersandToken) {
      scanExpression(node.right, source, category);
      return;
    }

    if (
      operator === ts.SyntaxKind.BarBarToken ||
      operator === ts.SyntaxKind.QuestionQuestionToken
    ) {
      scanExpression(node.left, source, category);
      scanExpression(node.right, source, category);
      return;
    }

    if (operator === ts.SyntaxKind.PlusToken) {
      addManualReview(
        source,
        node,
        category,
        'Concatenated text requires manual review.',
      );
    }
  }
}

function scanFile(filePath) {
  const content = fs.readFileSync(filePath, 'utf8');

  const source = ts.createSourceFile(
    filePath,
    content,
    ts.ScriptTarget.Latest,
    true,
    filePath.endsWith('.tsx')
      ? ts.ScriptKind.TSX
      : ts.ScriptKind.TS,
  );

  scannedFiles += 1;

  function visit(node) {
    if (ts.isJsxText(node)) {
      addEntry(node.text, source, node, 'jsx-text');
    }

    if (ts.isJsxAttribute(node)) {
      const name = node.name.getText(source);

      if (
        TRANSLATABLE_ATTRIBUTES.has(name) &&
        node.initializer
      ) {
        if (ts.isStringLiteral(node.initializer)) {
          addEntry(
            node.initializer.text,
            source,
            node.initializer,
            `attribute:${name}`,
          );
        } else if (ts.isJsxExpression(node.initializer)) {
          scanExpression(
            node.initializer.expression,
            source,
            `attribute:${name}`,
          );
        }
      }
    }

    if (
      ts.isJsxExpression(node) &&
      !ts.isJsxAttribute(node.parent)
    ) {
      scanExpression(
        node.expression,
        source,
        'jsx-expression',
      );
    }

    if (ts.isPropertyAssignment(node)) {
      const name = getPropertyName(node.name);

      if (name && TRANSLATABLE_ATTRIBUTES.has(name)) {
        scanExpression(
          node.initializer,
          source,
          `property:${name}`,
        );
      }
    }

    if (
      ts.isCallExpression(node) ||
      ts.isNewExpression(node)
    ) {
      const name = node.expression.getText(source);
      const args = node.arguments ?? [];

      if (
        /^(setError|setSuccess|setMessage|setOperatorError|setStorageError)$/.test(name)
      ) {
        scanExpression(
          args[0],
          source,
          `message:${name}`,
        );
      }

      if (name === 'ApiClientError') {
        scanExpression(
          args[1],
          source,
          'api-error',
        );
      }

      if (
        name === 'issues.push' ||
        name === 'warnings.push' ||
        name === 'errors.push'
      ) {
        scanExpression(
          args[0],
          source,
          'validation-message',
        );
      }
    }

    ts.forEachChild(node, visit);
  }

  visit(source);
}

if (!fs.existsSync(SOURCE_DIRECTORY)) {
  console.error(
    'Frontend source directory was not found:',
    SOURCE_DIRECTORY,
  );

  process.exit(1);
}

fs.mkdirSync(OUTPUT_DIRECTORY, {
  recursive: true,
});

for (const file of collectFiles(SOURCE_DIRECTORY)) {
  scanFile(file);
}

const sortedEntries = [...entries.values()].sort(
  (a, b) => a.text.localeCompare(b.text, 'en'),
);

const dictionary = Object.fromEntries(
  sortedEntries.map(({ text }) => [text, '']),
);

const occurrences = sortedEntries.reduce(
  (total, entry) => total + entry.locations.length,
  0,
);

const affectedFiles = new Set(
  sortedEntries.flatMap(
    (entry) => entry.locations.map(
      (location) => location.file,
    ),
  ),
);

const report = {
  scannedFiles,
  affectedFiles: affectedFiles.size,
  uniqueTexts: sortedEntries.length,
  totalOccurrences: occurrences,
  manualReviewItems: manualReview.length,
  files: [...affectedFiles].sort(),
};

function writeJson(filename, value) {
  fs.writeFileSync(
    path.join(OUTPUT_DIRECTORY, filename),
    `${JSON.stringify(value, null, 2)}\n`,
    'utf8',
  );
}

writeJson('dictionary-template.json', dictionary);
writeJson('translation-locations.json', sortedEntries);
writeJson('manual-review.json', manualReview);
writeJson('report.json', report);

console.log('\nGreenChargeUK translation extraction');
console.log('-----------------------------------');
console.log(`Scanned source files: ${scannedFiles}`);
console.log(`Affected files: ${affectedFiles.size}`);
console.log(`Unique translation texts: ${sortedEntries.length}`);
console.log(`Total text occurrences: ${occurrences}`);
console.log(`Manual review items: ${manualReview.length}`);
console.log('\nGenerated files:');
console.log('  dictionary-template.json');
console.log('  translation-locations.json');
console.log('  manual-review.json');
console.log('  report.json');
console.log(`\nOutput directory: ${OUTPUT_DIRECTORY}`);
console.log('\nSource files modified: 0');
