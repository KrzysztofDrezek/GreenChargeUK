
import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';

const ROOT = process.cwd();
const SOURCE = path.join(ROOT, 'apps/frontend/src');
const OUTPUT = path.join(ROOT, 'scripts/i18n-output');
const WRITE = process.argv.includes('--write');

const DICTIONARY_PATH = path.join(
  OUTPUT,
  'dictionary-template.json',
);

const dictionary = JSON.parse(
  fs.readFileSync(DICTIONARY_PATH, 'utf8'),
);

const ATTRIBUTES = new Set([
  'title',
  'label',
  'description',
  'subtitle',
  'placeholder',
  'alt',
  'aria-label',
  'aria-description',
  'aria-valuetext',
  'sectionName',
  'heading',
  'helperText',
]);

const DISPLAY_PROPERTIES = new Set([
  'label',
  'accessibleLabel',
  'description',
  'subtitle',
  'heading',
]);

const EXCLUDED_FILES = new Set([
  'Sidebar.tsx',
  'MobileNavigation.tsx',
]);

const report = {
  mode: WRITE ? 'WRITE' : 'DRY RUN',
  scannedFiles: 0,
  affectedFiles: 0,
  labelReplacements: 0,
  templateReplacements: 0,
  additionalKeys: [],
  reviewItems: [],
  files: [],
};

const additionalKeys = new Set();
const pendingWrites = [];

function collectFiles(directory) {
  const result = [];

  for (const entry of fs.readdirSync(directory, {
    withFileTypes: true,
  })) {
    const fullPath = path.join(directory, entry.name);

    if (entry.isDirectory()) {
      result.push(...collectFiles(fullPath));
      continue;
    }

    if (
      entry.name.endsWith('.tsx') &&
      !/\.(test|spec|stories)\.tsx$/.test(entry.name) &&
      !EXCLUDED_FILES.has(entry.name)
    ) {
      result.push(fullPath);
    }
  }

  return result;
}

function normalise(text) {
  return text.replace(/\s+/g, ' ').trim();
}

function quote(text) {
  return JSON.stringify(text);
}

function isFunction(node) {
  return (
    ts.isFunctionDeclaration(node) ||
    ts.isFunctionExpression(node) ||
    ts.isArrowFunction(node)
  );
}

function getFunctionName(node) {
  if (node.name && ts.isIdentifier(node.name)) {
    return node.name.text;
  }

  if (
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
    if (
      isFunction(current) &&
      current.body &&
      ts.isBlock(current.body)
    ) {
      const name = getFunctionName(current);

      if (name && /^[A-Z]/.test(name)) {
        return current;
      }
    }

    current = current.parent;
  }

  return null;
}

function getExistingHook(component) {
  for (const statement of component.body.statements) {
    if (!ts.isVariableStatement(statement)) continue;

    for (const declaration of
      statement.declarationList.declarations) {
      if (!ts.isIdentifier(declaration.name)) continue;

      const initializer = declaration.initializer;

      if (
        initializer &&
        ts.isCallExpression(initializer) &&
        ts.isIdentifier(initializer.expression) &&
        [
          'useGreenChargeTranslation',
          'useAppTranslation',
          'useDynamicAppTranslation',
        ].includes(initializer.expression.text)
      ) {
        return declaration.name.text;
      }
    }
  }

  return null;
}

function relativeImport(filePath) {
  let relative = path.relative(
    path.dirname(filePath),
    path.join(SOURCE, 'i18n/useAppTranslation'),
  ).replaceAll('\\', '/');

  if (!relative.startsWith('.')) {
    relative = `./${relative}`;
  }

  return relative;
}

function registerKey(text) {
  if (!Object.hasOwn(dictionary, text)) {
    additionalKeys.add(text);
  }
}

function transformFile(filePath) {
  const content = fs.readFileSync(filePath, 'utf8');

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

  if (source.parseDiagnostics.length) {
    throw new Error(
      `Existing syntax errors: ${relativeFile}`,
    );
  }

  report.scannedFiles++;

  const edits = [];
  const newHooks = new Set();

  let labelCount = 0;
  let templateCount = 0;

  function review(node, reason) {
    const location =
      source.getLineAndCharacterOfPosition(
        node.getStart(source),
      );

    report.reviewItems.push({
      file: relativeFile,
      line: location.line + 1,
      reason,
      code: node.getText(source).slice(0, 400),
    });
  }

  function getTranslator(node) {
    const component = findComponent(node);

    if (!component) {
      review(node, 'No supported function component');
      return null;
    }

    const existing = getExistingHook(component);

    if (existing) return existing;

    newHooks.add(component);

    return 'dynamicAppT';
  }

  function replace(node, replacement) {
    edits.push({
      start: node.getStart(source),
      end: node.getEnd(),
      replacement,
    });
  }

  function translateTemplate(node) {
    let key = node.head.text;
    const values = [];
    let staticText = node.head.text;

    node.templateSpans.forEach((span, index) => {
      const name = `value${index}`;

      key += `{{${name}}}`;
      key += span.literal.text;

      staticText += span.literal.text;

      values.push(
        `${name}: String(${span.expression.getText(source)})`,
      );
    });

    if (!/[a-zA-Z]{2,}/.test(staticText)) return;

    if (
      /^(https?:|mailto:|tel:|\/)/i.test(
        staticText.trim(),
      )
    ) {
      return;
    }

    const translator = getTranslator(node);

    if (!translator) return;

    key = normalise(key);

    registerKey(key);

    replace(
      node,
      `${translator}(${quote(key)}, { ${values.join(', ')} })`,
    );

    templateCount++;
  }

  function translateProperty(node) {
    if (node.questionDotToken) {
      review(node, 'Optional display property');
      return;
    }

    if (!DISPLAY_PROPERTIES.has(node.name.text)) {
      return;
    }

    const translator = getTranslator(node);

    if (!translator) return;

    replace(
      node,
      `${translator}(${node.getText(source)})`,
    );

    labelCount++;
  }

  function processExpression(node) {
    if (!node) return;

    if (ts.isTemplateExpression(node)) {
      translateTemplate(node);
      return;
    }

    if (ts.isPropertyAccessExpression(node)) {
      translateProperty(node);
      return;
    }

    if (ts.isConditionalExpression(node)) {
      processExpression(node.whenTrue);
      processExpression(node.whenFalse);
      return;
    }

    if (ts.isParenthesizedExpression(node)) {
      processExpression(node.expression);
      return;
    }

    if (ts.isBinaryExpression(node)) {
      const operator = node.operatorToken.kind;

      if (
        operator ===
          ts.SyntaxKind.AmpersandAmpersandToken
      ) {
        processExpression(node.right);
        return;
      }

      if (
        operator === ts.SyntaxKind.BarBarToken ||
        operator ===
          ts.SyntaxKind.QuestionQuestionToken
      ) {
        review(node, 'Fallback expression requires review');
        return;
      }

      if (operator === ts.SyntaxKind.PlusToken) {
        if (
          ts.isStringLiteral(node.left) ||
          ts.isStringLiteral(node.right) ||
          ts.isTemplateExpression(node.left) ||
          ts.isTemplateExpression(node.right)
        ) {
          review(node, 'Concatenated display text');
        }
      }
    }
  }

  function visit(node) {
    if (ts.isJsxAttribute(node)) {
      const name = node.name.getText(source);

      if (
        ATTRIBUTES.has(name) &&
        node.initializer &&
        ts.isJsxExpression(node.initializer)
      ) {
        processExpression(
          node.initializer.expression,
        );
      }

      return;
    }

    if (
      ts.isJsxExpression(node) &&
      !ts.isJsxAttribute(node.parent)
    ) {
      processExpression(node.expression);
    }

    ts.forEachChild(node, visit);
  }

  visit(source);

  if (!edits.length) return;

  const newline = content.includes('\r\n')
    ? '\r\n'
    : '\n';

  for (const component of newHooks) {
    const position =
      component.body.getStart(source) + 1;

    edits.push({
      start: position,
      end: position,
      replacement:
        newline +
        '  const dynamicAppT = useDynamicAppTranslation();' +
        newline,
    });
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

  if (newHooks.size > 0) {
    updated =
      'import { useAppTranslation as useDynamicAppTranslation } ' +
      `from '${relativeImport(filePath)}';` +
      newline +
      updated;
  }

  const validation = ts.createSourceFile(
    filePath,
    updated,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TSX,
  );

  if (validation.parseDiagnostics.length) {
    throw new Error(
      `Generated syntax errors: ${relativeFile}`,
    );
  }

  report.affectedFiles++;
  report.labelReplacements += labelCount;
  report.templateReplacements += templateCount;

  report.files.push({
    file: relativeFile,
    labels: labelCount,
    templates: templateCount,
    newHooks: newHooks.size,
  });

  pendingWrites.push({
    filePath,
    content: updated,
  });
}

function writeJson(filename, data) {
  fs.writeFileSync(
    path.join(OUTPUT, filename),
    JSON.stringify(data, null, 2) + '\n',
    'utf8',
  );
}

const files = [
  path.join(SOURCE, 'App.tsx'),
  ...collectFiles(path.join(SOURCE, 'components')),
  ...collectFiles(path.join(SOURCE, 'pages')),
].sort();

for (const file of files) {
  transformFile(file);
}

report.additionalKeys = [...additionalKeys].sort();

writeJson('dynamic-translation-report.json', report);

writeJson(
  'dynamic-translation-keys.json',
  Object.fromEntries(
    report.additionalKeys.map((key) => [key, '']),
  ),
);

if (WRITE) {
  if (additionalKeys.size > 0) {
    throw new Error(
      'Additional translation keys must be integrated first. No application files modified.',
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

console.log('\nGreenChargeUK dynamic translation integration');
console.log('---------------------------------------------');
console.log(`Mode: ${report.mode}`);
console.log(`Scanned files: ${report.scannedFiles}`);
console.log(`Affected files: ${report.affectedFiles}`);
console.log(`Label replacements: ${report.labelReplacements}`);
console.log(`Template replacements: ${report.templateReplacements}`);
console.log(`Additional dictionary keys: ${additionalKeys.size}`);
console.log(`Review items: ${report.reviewItems.length}`);
console.log(`Modified files: ${WRITE ? pendingWrites.length : 0}`);

if (!WRITE) {
  console.log(
    '\nDRY RUN completed. No application files modified.',
  );
}
