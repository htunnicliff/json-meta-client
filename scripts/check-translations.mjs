// Checks the translations of the docs against the English pages.
//
//   node scripts/check-translations.mjs
//   node scripts/check-translations.mjs --mark docs/nl/testing.md ...
//
// Each translated page records, in its `sourceHash` frontmatter, the version
// of the English page it translates: the English file's Git blob ID, as
// `git hash-object` prints it. Errors fail the check:
//
// - An English page has no translated page, or a translated page has no
//   English page.
// - A code block differs from the English one in anything but comments and
//   the text of strings, or a `<<<` import or `@include` names another file.
//
// Warnings don't fail the check, so that English changes don't wait for every
// translation:
//
// - A translated page has no `sourceHash`: it is an untranslated copy of the
//   English page, there to keep the locale's links and navigation working.
// - The English page has changed since the translation's `sourceHash`.
// `--mark` sets the `sourceHash` of the given pages to the current English
// versions, once their translations are up to date.

import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

import ts from "typescript";

const root = process.cwd();
const docs = path.join(root, "docs");

// Every locale but English has a settings file and a folder of pages.
const locales = (await readdir(path.join(docs, ".vitepress", "locales")))
  .map((name) => path.basename(name, ".ts"))
  .filter((name) => name !== "en");

// Pages that are only in English
const untranslated = new Set(["playground.md"]);

const inGitHubActions = process.env.GITHUB_ACTIONS === "true";
const errors = [];
const warnings = [];

function report(list, file, line, title, message) {
  list.push({ file, line, title, message });
}

async function markdownFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const nested = await Promise.all(
    entries
      .filter((entry) => !entry.name.startsWith("."))
      .map(async (entry) => {
        const name = path.join(directory, entry.name);
        return entry.isDirectory() ? markdownFiles(name) : entry.name.endsWith(".md") ? [name] : [];
      }),
  );
  return nested.flat();
}

/** The English page's path within `docs/`, or `undefined` if it isn't a page. */
function englishPage(file) {
  const page = path.relative(docs, file).split(path.sep).join("/");
  const [first] = page.split("/");
  if (first === "snippets" || locales.includes(first) || untranslated.has(page)) {
    return undefined;
  }
  return page;
}

/** The Git blob ID of a file's contents, with line endings as Git stores them. */
function blobId(contents) {
  const bytes = Buffer.from(contents.replaceAll("\r\n", "\n"));
  return createHash("sha1").update(`blob ${bytes.length}\0`).update(bytes).digest("hex");
}

const frontmatterPattern = /^---\n([\s\S]*?)\n---\n/;
const sourceHashPattern = /^sourceHash: *"?([0-9a-f]{40})"? *$/m;

function sourceHashOf(contents) {
  return frontmatterPattern.exec(contents)?.[1].match(sourceHashPattern)?.[1];
}

function withSourceHash(contents, hash) {
  const line = `sourceHash: ${hash}`;
  const frontmatter = frontmatterPattern.exec(contents);
  if (!frontmatter) {
    return `---\n${line}\n---\n\n${contents}`;
  }
  const fields = sourceHashPattern.test(frontmatter[1])
    ? frontmatter[1].replace(sourceHashPattern, line)
    : `${line}\n${frontmatter[1]}`;
  return `---\n${fields}\n---\n${contents.slice(frontmatter[0].length)}`;
}

/** Code block options without their title, such as `[Custom Auth]`, which may be translated */
function withoutTitle(info) {
  return info
    .replace(/\[[^\]]*\]/, "")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Splits a page into its code blocks and the files it pulls in with `<<<`
 * and `@include`, each with its line number.
 */
function pageParts(file, contents) {
  const fences = [];
  const imports = [];
  const lines = contents.split("\n");
  let open;
  lines.forEach((text, index) => {
    const line = index + 1;
    if (open) {
      if (new RegExp(`^${open.marker}\`*\\s*$`).test(text)) {
        fences.push(open);
        open = undefined;
      } else {
        open.body.push(text);
      }
      return;
    }
    const fence = /^(`{3,})(.*)$/.exec(text);
    if (fence) {
      open = { line, marker: fence[1], info: withoutTitle(fence[2]), body: [] };
      return;
    }
    const imported =
      /^<<<\s+(\S+?)((?:#\S+)?(?:\s.*)?)$/.exec(text) ??
      /^<!--\s*@include:\s*(\S+?)(\s*)-->\s*$/.exec(text);
    if (imported) {
      const [, target, rest] = imported;
      const resolved = target.startsWith("@/")
        ? path.join(docs, target.slice(2))
        : path.resolve(path.dirname(file), target);
      imports.push({
        line,
        kind: text.startsWith("<<<") ? "<<<" : "@include",
        target: `${path.relative(root, resolved).split(path.sep).join("/")}${withoutTitle(rest)}`,
      });
    }
  });
  return { fences, imports };
}

const scriptLanguages = new Set(["ts", "typescript", "js", "javascript", "json", "jsonc", "tsx"]);

/**
 * The tokens of a code block, without comments and with the text of strings
 * left out, so that translations may change both. Trailing commas are left
 * out too: a longer translated string can make the formatter wrap a line and
 * add one.
 */
function codeTokens(fence) {
  const language = fence.info.split(/[\s{[]/)[0];
  if (!scriptLanguages.has(language)) {
    return fence.body.map((text, index) => ({ text, line: fence.line + 1 + index }));
  }
  const source = fence.body.join("\n");
  const scanner = ts.createScanner(
    ts.ScriptTarget.Latest,
    true,
    ts.LanguageVariant.Standard,
    source,
  );
  const lineOf = (position) => fence.line + 1 + source.slice(0, position).split("\n").length - 1;
  const tokens = [];
  // The brace depth inside each `${...}` of the template literals being read
  const templates = [];
  for (let kind = scanner.scan(); kind !== ts.SyntaxKind.EndOfFileToken; kind = scanner.scan()) {
    if (kind === ts.SyntaxKind.OpenBraceToken && templates.length) {
      templates[templates.length - 1]++;
    } else if (kind === ts.SyntaxKind.CloseBraceToken && templates.length) {
      if (templates[templates.length - 1] === 0) {
        kind = scanner.reScanTemplateToken(false);
        if (kind === ts.SyntaxKind.TemplateTail) {
          templates.pop();
        }
      } else {
        templates[templates.length - 1]--;
      }
    }
    if (kind === ts.SyntaxKind.TemplateHead) {
      templates.push(0);
    }
    const line = lineOf(scanner.getTokenStart());
    switch (kind) {
      case ts.SyntaxKind.StringLiteral:
      case ts.SyntaxKind.NoSubstitutionTemplateLiteral:
      case ts.SyntaxKind.TemplateHead:
      case ts.SyntaxKind.TemplateMiddle:
      case ts.SyntaxKind.TemplateTail:
        tokens.push({ text: `<${ts.SyntaxKind[kind]}>`, line });
        break;
      default:
        tokens.push({ text: scanner.getTokenText(), line });
    }
  }
  return tokens.filter(
    (token, index) => token.text !== "," || !/^[)\]}]$/.test(tokens[index + 1]?.text ?? ""),
  );
}

function compareFences(source, translation, english, translated) {
  if (english.fences.length !== translated.fences.length) {
    report(
      errors,
      translation,
      1,
      "Code blocks differ",
      `has ${translated.fences.length} code blocks, but ${source} has ${english.fences.length}.`,
    );
    return;
  }
  english.fences.forEach((sourceFence, index) => {
    const fence = translated.fences[index];
    const where = `Code block ${index + 1} (${source}:${sourceFence.line})`;
    if (fence.info !== sourceFence.info) {
      report(
        errors,
        translation,
        fence.line,
        "Code blocks differ",
        `${where} opens with \`${sourceFence.info}\`, not \`${fence.info}\`.`,
      );
      return;
    }
    // Highlighted line numbers must point at the same lines.
    if (fence.info.includes("{") && fence.body.length !== sourceFence.body.length) {
      report(
        errors,
        translation,
        fence.line,
        "Code blocks differ",
        `${where} has ${sourceFence.body.length} lines, not ${fence.body.length}, so its highlighted lines move.`,
      );
      return;
    }
    const sourceTokens = codeTokens(sourceFence);
    const tokens = codeTokens(fence);
    const length = Math.max(sourceTokens.length, tokens.length);
    for (let i = 0; i < length; i++) {
      if (sourceTokens[i]?.text !== tokens[i]?.text) {
        const expected = sourceTokens[i]
          ? `\`${sourceTokens[i].text}\` (line ${sourceTokens[i].line})`
          : "the end of the block";
        const found = tokens[i] ? `\`${tokens[i].text}\`` : "the end of the block";
        report(
          errors,
          translation,
          tokens[i]?.line ?? fence.line,
          "Code blocks differ",
          `${where} has ${expected} where the translation has ${found}. Only comments and the text of strings may differ.`,
        );
        return;
      }
    }
  });
}

function compareImports(source, translation, english, translated) {
  const length = Math.max(english.imports.length, translated.imports.length);
  for (let i = 0; i < length; i++) {
    const expected = english.imports[i];
    const found = translated.imports[i];
    if (expected?.target !== found?.target) {
      report(
        errors,
        translation,
        found?.line ?? 1,
        "Imported file differs",
        expected
          ? `${source}:${expected.line} has \`${expected.kind}\` of ${expected.target}, but the translation ${found ? `has ${found.target}` : "has none"}.`
          : `imports ${found.target}, which ${source} doesn't.`,
      );
      return;
    }
  }
}

/** The command that shows how an English page changed since a version of it. */
function changesSince(hash, page) {
  try {
    const commits = execFileSync(
      "git",
      ["log", "--format=%h", `--find-object=${hash}`, "--", `docs/${page}`],
      { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] },
    )
      .trim()
      .split("\n")
      .filter(Boolean);
    // The oldest commit is the one that introduced that version.
    const commit = commits.at(-1);
    return commit ? ` To see what changed, run: git diff ${commit} -- docs/${page}.` : "";
  } catch {
    return "";
  }
}

const englishPages = new Map();
for (const file of await markdownFiles(docs)) {
  const page = englishPage(file);
  if (page) {
    englishPages.set(page, file);
  }
}

// Mark pages as up to date with the English ones.
const markIndex = process.argv.indexOf("--mark");
if (markIndex !== -1) {
  const files = process.argv.slice(markIndex + 1);
  if (!files.length) {
    throw new Error("Pass the translated pages to mark, such as docs/nl/testing.md");
  }
  await Promise.all(
    files.map(async (file) => {
      const [locale, ...rest] = path.relative(docs, path.resolve(file)).split(path.sep);
      const english = englishPages.get(rest.join("/"));
      if (!locales.includes(locale) || !english) {
        throw new Error(`${file} isn't a translation of an English page`);
      }
      const [englishContents, contents] = await Promise.all([
        readFile(english, "utf8"),
        readFile(file, "utf8"),
      ]);
      const hash = blobId(englishContents);
      await writeFile(file, withSourceHash(contents, hash));
      console.log(
        `Marked ${file} as translating ${path.relative(root, english)} at ${hash.slice(0, 12)}`,
      );
    }),
  );
  process.exit();
}

let checked = 0;

async function checkLocale(locale) {
  const translatedPages = new Map(
    (await markdownFiles(path.join(docs, locale))).map((file) => [
      path.relative(path.join(docs, locale), file).split(path.sep).join("/"),
      file,
    ]),
  );
  for (const [page, file] of translatedPages) {
    if (!englishPages.has(page)) {
      report(
        errors,
        path.relative(root, file),
        1,
        "No English page",
        `has no English page at docs/${page}.`,
      );
    }
  }
  await Promise.all(
    [...englishPages].map(([page, englishFile]) =>
      checkPage(locale, page, englishFile, translatedPages.get(page)),
    ),
  );
}

async function checkPage(locale, page, englishFile, file) {
  const translation = `docs/${locale}/${page}`;
  if (!file) {
    report(
      errors,
      translation,
      1,
      "Missing translation",
      `is missing. Translate docs/${page}, or copy it there untranslated, without \`sourceHash\`.`,
    );
    return;
  }
  checked++;
  const [englishContents, contents] = await Promise.all([
    readFile(englishFile, "utf8"),
    readFile(file, "utf8"),
  ]);
  const english = pageParts(englishFile, englishContents);
  const translated = pageParts(file, contents);
  compareFences(`docs/${page}`, translation, english, translated);
  compareImports(`docs/${page}`, translation, english, translated);

  const recorded = sourceHashOf(contents);
  const current = blobId(englishContents);
  if (!recorded) {
    report(
      warnings,
      translation,
      1,
      "Untranslated page",
      `has no \`sourceHash\`, so it is an untranslated copy of docs/${page}. Once it is translated, run: pnpm docs:translations --mark ${translation}`,
    );
  } else if (recorded !== current) {
    report(
      warnings,
      translation,
      1,
      "Outdated translation",
      `translates an older version of docs/${page}.${changesSince(recorded, page)} Once the translation is updated, run: pnpm docs:translations --mark ${translation}`,
    );
  }
}

await Promise.all(locales.map((locale) => checkLocale(locale)));

const messages = [
  ...warnings.map((warning) => ({ level: "warning", ...warning })),
  ...errors.map((error) => ({ level: "error", ...error })),
].toSorted((a, b) => a.file.localeCompare(b.file) || a.line - b.line);
for (const { level, file, line, title, message } of messages) {
  if (inGitHubActions) {
    // GitHub shows these as annotations on the pull request.
    console.log(`::${level} file=${file},line=${line},title=${title}::${file} ${message}`);
  } else {
    console.log(`${level}: ${file}:${line}: ${message}`);
  }
}

console.log(
  `Checked ${checked} translated pages in ${locales.join(", ")}: ${errors.length} errors, ${warnings.length} warnings.`,
);
if (errors.length) {
  process.exitCode = 1;
}
