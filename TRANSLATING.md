# Translating the documentation

The documentation site is written in English and translated into French and
Dutch. This guide covers how the translations are kept in step with the
English pages, what a translation may change, the style of each language, and
how to add a new one.

## How the translations are organized

English pages are at the root of [`docs/`](./docs). Each translation mirrors
them in a folder named after its language, such as `docs/nl/testing.md` for
`docs/testing.md`. The playground is the only page that stays in English.

Interface text lives in three places:

- [`docs/.vitepress/locales/`](./docs/.vitepress/locales) holds one file per
  language, with its navigation, sidebar, search, and theme text.
- [`HomeRequest.vue`](./docs/.vitepress/theme/HomeRequest.vue) and
  [`CapabilityTable.vue`](./docs/reference/CapabilityTable.vue) hold labels
  for every language, keyed by language code.

Each translated page records which version of the English page it translates,
in a `sourceHash` field at the top of the page:

```yaml
---
sourceHash: 6078a843bf0d82380688d1dc747d8edb464bf568
---
```

The value is the Git blob ID of the English file, the hash that
`git hash-object docs/testing.md` prints. You don't write it by hand: the
check below sets it.

## The translation check

`pnpm docs:translations` compares every translated page with its English page.
CI runs it on every pull request.

It fails when:

- An English page has no translated page in some language, or a translated
  page has no English page.
- A code block differs from the English one in anything but comments and the
  text of strings. The check also ignores trailing commas, which the
  formatter adds when a longer translated string makes it wrap a line.
- A `<<<` import or `@include` names a different file or region.

It warns, without failing, when:

- The English page has changed since the version in `sourceHash`. The warning
  includes a `git diff` command that shows what changed.
- A page has no `sourceHash`, which marks it as an untranslated copy of the
  English page.

Warnings don't fail the check, so a change to an English page never waits for
every translation. In GitHub, they appear as annotations on the pull request.

## Changing an English page

When you change an English page, make the same change to each translation if
you can. Otherwise, leave the translation as it is: the check reports it as
outdated until someone updates it. Say in the pull request which translations
need updating.

Code changes are the exception. Copy any change to a code block into every
translation, because the check fails until the code matches. Keep the
English comments in the copy if you can't translate them.

When you add an English page, add a copy of it to each language folder and add
it to each language's sidebar in `docs/.vitepress/locales/`. A copy without
`sourceHash` keeps the translated site's links and navigation working, and the
check lists it until it is translated.

## Updating a translation

1. Run `pnpm docs:translations` to list the outdated pages.
2. For each page, run the `git diff` command from its warning to see how the
   English page changed, and make the same changes to the translation.
3. Mark the page as up to date:

   ```sh
   pnpm docs:translations --mark docs/nl/testing.md
   ```

4. Run `pnpm docs:build` and `pnpm spelling:check`, and look at the page in
   `pnpm docs:dev`.

Mark a page only once its whole text matches the English page, because the
check stops reporting it.

## What to translate

Translate the prose, headings, code comments, and strings that a
person reads, such as log messages or an email's subject. Keep these as they
are in the English page:

- **Code.** Identifiers, method names, option names, URNs, and placeholders
  such as `<credentials>` stay in English, so that the examples work as
  written.
- **Highlighted lines.** A code block's `{1,5-6}` must point at the same lines,
  so a translated comment can't take more lines than the English one in a
  highlighted block.
- **Imports.** `<<<` and `@include` paths are one level deeper than in
  English, such as `../../../src/types.ts` instead of `../../src/types.ts`.
  `<<< @/snippets/...` paths don't change.

Leave out the markers for the `llms.txt` files, `<llm-exclude>` and
`<!-- llms:... -->`. Those files are built from the English pages only.

### Links to headings

A heading's anchor comes from its translated text, so links to headings must
use the translated anchor. VitePress makes an anchor by lowercasing the
heading, removing accents, and replacing spaces and punctuation with hyphens.
For example, "Geïsoleerde wachtrijen" becomes `#geisoleerde-wachtrijen`, and
"Account-ID's" becomes `#account-id-s`. A heading that is only code, such as
`` `patchMap()` ``, keeps its English anchor.

`pnpm docs:build` reports links to missing pages but not to missing anchors,
so follow the links you change in `pnpm docs:dev`.

## Style

Each language has its own register and its own choices about which terms stay
in English. Follow them so that pages written by different people read as one
site.

### French

- Address the reader as _vous_.
- Put a space before `:`, `;`, `?`, and `!`, as French typography requires.
- Translate the library's terms:

  | English          | French                |
  | ---------------- | --------------------- |
  | capability       | capacité              |
  | batch / batching | lot / regroupement    |
  | method call      | appel de méthode      |
  | request          | requête               |
  | result reference | référence de résultat |
  | event stream     | flux d'événements     |
  | callback         | rappel                |
  | handler          | gestionnaire          |
  | header           | en-tête               |

- Keep _hook_, _transport_, and _blob_ in English.

### Dutch

- Address the reader as _je_.
- Write compounds as one word, as Dutch does, such as _methodeaanroep_ and
  _sessiegegevens_.
- Keep these terms in English, as Dutch developers use them: _capability_,
  _batch_, _hook_, _transport_, _blob_, _events_, _event stream_, _callback_,
  and _handler_.
- Translate the others:

  | English            | Dutch               |
  | ------------------ | ------------------- |
  | method call        | methodeaanroep      |
  | request            | verzoek             |
  | response           | antwoord            |
  | result reference   | resultaatverwijzing |
  | creation reference | aanmaakverwijzing   |
  | default account    | standaardaccount    |
  | state change       | statuswijziging     |
  | subscription       | abonnement          |

The spelling check uses a French and a Dutch dictionary. When it rejects a
correct word, such as a Dutch form of an English verb, add the word to that
language's `words` list in [`cspell.config.yaml`](./cspell.config.yaml).

## Adding a language

These steps use German, `de`, as the example.

1. Copy `docs/.vitepress/locales/nl.ts` to `de.ts`, rename its exports to
   `de` and `deSearch`, and translate its text. Set `lang` to the full
   language tag, such as `de-DE`, and point the sidebar links at `/de/`.
2. In [`docs/.vitepress/config.ts`](./docs/.vitepress/config.ts), import the
   file and add `de` to `locales`, with its name in German as the `label`.
   Add `deSearch` to the search `locales`, and `"de/**"` to the `ignoreFiles`
   of the `llms.txt` plugin.
3. Add German labels to `HomeRequest.vue` and `CapabilityTable.vue`.
4. Copy every English page except `playground.md` into `docs/de/`. Fix the
   paths that are one level deeper:
   - `<<<` imports and `@include`, as described under
     [What to translate](#what-to-translate).
   - The `pkg.data.ts` import in `getting-started.md`, which becomes
     `../pkg.data.ts`.
   - The imports in `reference/capabilities.md`, which become
     `../../reference/capabilities.data.ts` and
     `../../reference/CapabilityTable.vue`.

   Remove the `llms.txt` markers. `pnpm docs:translations` then lists every
   page as untranslated.

5. Add a spelling dictionary, such as `@cspell/dict-de-de`, as a dev
   dependency. In `cspell.config.yaml`, import it, add an override for
   `docs/de/**` and `de.ts` with `language: en,de`, and add `de` to the
   components' override. If the dictionary checks case, add a
   `languageSettings` entry with `caseSensitive: false`, as French and Dutch
   have.
6. Add the language to this guide's [Style](#style) section, and to the
   Documentation section of [`CONTRIBUTING.md`](./CONTRIBUTING.md).
7. Translate the pages, marking each one as you finish it.
