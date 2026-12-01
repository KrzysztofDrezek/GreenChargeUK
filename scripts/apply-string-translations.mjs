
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

const WRITE = process.argv.includes('--write');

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

const PROPERTIES = new Set([
  'label',
  'title',
  'description',
  'subtitle',
  'heading',
  'helperText',
]);

const DICTIONARY = JSON.parse(
  fs.readFileSync(
    path.join(OUTPUT, 'dictionary-template.json'),
    'utf8',
  ),
);

const REPORT = {
  mode: WRITE ? 'WRITE' : 'DRY RUN',
  scannedFiles: 0,
  affectedFiles: 0,
  attributeReplacements: 0,
  expressionReplacements: 0,
  labelReplacements: 0,
  reviewItems: [],
  additionalKeys: [],
  files: [],
};

const additionalKeys = new Set();
const pendingWrites = [];

function collectFiles(directory) {
  const files = [];

  for (const entry of fs.readdirSync(directory, {
    withFileTypes: true,
  })) {
    const fullPath = path.join(
      directory,
      entry.name,
    );

    if (entry.isDirectory()) {
      files.push(...collectFiles(fullPath));
      continue;
    }

    if (
      entry.name.endsWith('.tsx') &&
      !/\.(test|spec|stories)\.tsx$/.test(entry.name)
    ) {
      files.push(fullPath);
    }
  }

  return files;
}

function normalise(text) {
  return text.replace(/\s+/g, ' ').trim();
}

function isCandidate(text) {
  const value = normalise(text);

  if (value.length < 2) return false;
  if (!/[a-zA-Z]/.test(value)) return false;

  if (
    /^(https?:|mailto:|tel:|\/)/i.test(value)
  ) {
    return false;
  }

  if (
    /^(GreenChargeUK|GreenCharge|OSRM|Open Charge Map|Europe\/London|GBP|UK|GB|EN|PL|DE|FR|ES|GPS|API|EV|kWh|kW|km|mi)$/.test(value)
  ) {
    return false;
  }

  return true;
}

function quote(text) {
  return JSON.stringify(text);
}

function relativePath(from, target) {
  let relative = path.relative(
    path.dirname(from),
    target,
  ).replaceAll('\\', '/');

  if (!relative.startsWith('.')) {
    relative = `./${relative}`;
  }

  return relative;
}

function isFunction(node) {
  return (
    ts.isFunctionDeclaration(node) ||
    ts.isFunctionExpression(node) ||
    ts.isArrowFunction(node)
  );
}

function functionName(node) {
  if (node.name && ts.isIdentifier(node.name)) {
    return node.name.text;
  }

  if (
    node.parent &&
    ts.isVariableDeclaration(node.parent) &&
    ts.isIdentifier(node.parent.name)
  ) {
    return node.parent.name.text;
  }

  return null;
}

function findComponent(node) {
  let current = node.parent;

  while (current) {
    if (isFunction(current)) {
      const name = functionName(current);

      if (
        name &&
        /^[A-Z]/.test(name) &&
        current.body &&
        ts.isBlock(current.body)
      ) {
        return current;
      }
    }

    current = current.parent;
  }

  return null;
}

function transformFile(filePath) {
  const content = fs.readFileSync(
    filePath,
    'utf8',
  );

  const relativeFile = path.relative(
    SOURCE,
    filePath,
  ).replaceAll('\\', '/');

  const source = ts.createSourceFile(
    filePath,
    content,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TSX,
  );

  if (source.parseDiagnostics.length > 0) {
    throw new Error(
      `Existing syntax errors: ${relativeFile}`,
    );
  }

  if (content.includes('useGreenChargeTranslation')) {
    throw new Error(
      `Already processed: ${relativeFile}`,
    );
  }

  REPORT.scannedFiles++;

  const edits = [];
  const components = new Set();

  const counters = {
    attributes: 0,
    expressions: 0,
    labels: 0,
  };

  function addEdit(start, end, replacement) {
    edits.push({ start, end, replacement });
  }

  function review(node, reason) {
    const location =
      source.getLineAndCharacterOfPosition(
        node.getStart(source),
      );

    REPORT.reviewItems.push({
      file: relativeFile,
      line: location.line + 1,
      reason,
      code: node.getText(source).slice(0, 300),
    });
  }

  function registerKey(text) {
    const key = normalise(text);

    if (!Object.hasOwn(DICTIONARY, key)) {
      additionalKeys.add(key);
    }

    return key;
  }

  function translateLiteral(node, kind) {
    if (
      !ts.isStringLiteral(node) &&
      !ts.isNoSubstitutionTemplateLiteral(node)
    ) {
      return;
    }

    if (!isCandidate(node.text)) return;

    const component = findComponent(node);

    if (!component) {
      review(
        node,
        'Text outside a supported function component.',
      );

      return;
    }

    components.add(component);

    const key = registerKey(node.text);

    addEdit(
      node.getStart(source),
      node.getEnd(),
      `greenChargeT(${quote(key)})`,
    );

    counters[kind]++;
  }

  function visitExpression(node, kind) {
    if (!node) return;

    if (
      ts.isStringLiteral(node) ||
      ts.isNoSubstitutionTemplateLiteral(node)
    ) {
      translateLiteral(node, kind);
      return;
    }

    if (ts.isConditionalExpression(node)) {
      visitExpression(node.whenTrue, kind);
      visitExpression(node.whenFalse, kind);
      return;
    }

    if (ts.isParenthesizedExpression(node)) {
      visitExpression(node.expression, kind);
      return;
    }

    if (ts.isBinaryExpression(node)) {
      const operator = node.operatorToken.kind;

      if (
        operator ===
        ts.SyntaxKind.AmpersandAmpersandToken
      ) {
        visitExpression(node.right, kind);
      }

      if (
        operator === ts.SyntaxKind.BarBarToken ||
        operator ===
          ts.SyntaxKind.QuestionQuestionToken
      ) {
        visitExpression(node.right, kind);
      }
    }
  }

  function visit(node) {
    if (ts.isJsxAttribute(node)) {
      const name = node.name.getText(source);

      if (!ATTRIBUTES.has(name)) return;
      if (!node.initializer) return;

      const initializer = node.initializer;

      if (ts.isStringLiteral(initializer)) {
        if (!isCandidate(initializer.text)) return;

        const component = findComponent(node);

        if (!component) {
          review(
            node,
            'Attribute outside a supported component.',
          );

          return;
        }

        components.add(component);

        const key = registerKey(initializer.text);

        addEdit(
          initializer.getStart(source),
          initializer.getEnd(),
          `{greenChargeT(${quote(key)})}`,
        );

        counters.attributes++;

        return;
      }

      if (ts.isJsxExpression(initializer)) {
        visitExpression(
          initializer.expression,
          'attributes',
        );
      }

      return;
    }

    if (
      ts.isJsxExpression(node) &&
      !ts.isJsxAttribute(node.parent)
    ) {
      visitExpression(
        node.expression,
        'expressions',
      );
    }

    if (ts.isPropertyAssignment(node)) {
      const name = node.name.getText(source);

      if (PROPERTIES.has(name)) {
        if (
          ts.isStringLiteral(node.initializer) &&
          isCandidate(node.initializer.text)
        ) {
          review(
            node,
            'Configuration label requires translation at rendering.',
          );
        }
      }
    }

    ts.forEachChild(node, visit);
  }

  visit(source);

  if (!edits.length) return;

  const newline = content.includes('\r\n')
    ? '\r\n'
    : '\n';

  for (const component of components) {
    const body = component.body;
    const position = body.getStart(source) + 1;

    addEdit(
      position,
      position,
      newline +
        '  const greenChargeT = useGreenChargeTranslation();' +
        newline,
    );
  }

  let updated = content;
  let previousStart = content.length;

  for (const edit of edits.sort(
    (a, b) => b.start - a.start,
  )) {
    if (edit.end > previousStart) {
      throw new Error(
        `Overlapping edits: ${relativeFile}`,
      );
    }

    updated =
      updated.slice(0, edit.start) +
      edit.replacement +
      updated.slice(edit.end);

    previousStart = edit.start;
  }

  const hookPath = relativePath(
    filePath,
    path.join(
      SOURCE,
      'i18n',
      'useAppTranslation',
    ),
  );

  updated =
    'import { useAppTranslation as useGreenChargeTranslation } ' +
    `from '${hookPath}';` +
    newline +
    updated;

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

  REPORT.attributeReplacements +=
    counters.attributes;

  REPORT.expressionReplacements +=
    counters.expressions;

  REPORT.labelReplacements +=
    counters.labels;

  REPORT.files.push({
    file: relativeFile,
    ...counters,
    components: components.size,
  });

  pendingWrites.push({
    filePath,
    content: updated,
  });
}

const files = [
  path.join(SOURCE, 'App.tsx'),
  ...collectFiles(path.join(SOURCE, 'components')),
  ...collectFiles(path.join(SOURCE, 'pages')),
].sort();

for (const file of files) {
  transformFile(file);
}

REPORT.additionalKeys = [...additionalKeys].sort();

fs.writeFileSync(
  path.join(OUTPUT, 'string-translation-report.json'),
  JSON.stringify(REPORT, null, 2) + '\n',
  'utf8',
);

fs.writeFileSync(
  path.join(OUTPUT, 'additional-keys.json'),
  JSON.stringify(
    Object.fromEntries(
      REPORT.additionalKeys.map(
        (key) => [key, ''],
      ),
    ),
    null,
    2,
  ) + '\n',
  'utf8',
);

if (WRITE) {
  const requiredHook = path.join(
    SOURCE,
    'i18n',
    'useAppTranslation.ts',
  );

  if (!fs.existsSync(requiredHook)) {
    throw new Error(
      'useAppTranslation.ts is missing. No files modified.',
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

console.log('\nGreenChargeUK string translation integration');
console.log('--------------------------------------------');
console.log(`Mode: ${REPORT.mode}`);
console.log(`Scanned files: ${REPORT.scannedFiles}`);
console.log(`Affected files: ${REPORT.affectedFiles}`);
console.log(
  `Attribute replacements: ${REPORT.attributeReplacements}`,
);
console.log(
  `Expression replacements: ${REPORT.expressionReplacements}`,
);
console.log(
  `Additional dictionary keys: ${additionalKeys.size}`,
);
console.log(
  `Review items: ${REPORT.reviewItems.length}`,
);
console.log(
  `Modified files: ${WRITE ? pendingWrites.length : 0}`,
);

if (!WRITE) {
  console.log(
    '\nDRY RUN completed. No application files modified.',
  );
}
