import { defineConfig } from "vitepress";
import { groupIconMdPlugin, groupIconVitePlugin } from "vitepress-plugin-group-icons";
import llmstxt from "vitepress-plugin-llms";

import { en } from "./locales/en.ts";
import { fr, frSearch } from "./locales/fr.ts";
import { nl, nlSearch } from "./locales/nl.ts";
import { playgroundHookPatch } from "./playground/hook-patch.ts";
import { playgroundTypes } from "./playground/types-plugin.ts";
import { llmsContent } from "./plugins/llms-content/index.ts";
import { playgroundLinks } from "./plugins/playground-links/index.ts";

// https://vitepress.dev/reference/site-config
export default defineConfig({
  title: "json-meta-client",
  lastUpdated: true,
  // Each locale sets its language, description, navigation, and theme text.
  // English is the root locale; translations live in `docs/<locale>/`.
  locales: {
    root: { label: "English", ...en },
    fr: { label: "Français", ...fr },
    nl: { label: "Nederlands", ...nl },
  },
  cleanUrls: true,
  head: [["link", { rel: "icon", type: "image/svg+xml", href: "/favicon.svg" }]],
  // Snippets are included by other pages, not published on their own.
  srcExclude: ["snippets/**"],
  sitemap: {
    hostname: "https://json-meta-client.dev",
  },
  themeConfig: {
    logo: "/logo.svg",
    externalLinkIcon: true,
    search: {
      provider: "local",
      options: {
        locales: { fr: frSearch, nl: nlSearch },
      },
    },
    lastUpdated: {
      formatOptions: {
        dateStyle: "long",
        timeStyle: "short",
        localeMatcher: "best fit",
      },
    },
    editLink: {
      pattern: "https://github.com/htunnicliff/json-meta-client/edit/main/docs/:path",
    },
    socialLinks: [
      {
        icon: "github",
        link: "https://github.com/htunnicliff/json-meta-client",
      },
    ],
  },
  markdown: {
    config(md) {
      md.use(groupIconMdPlugin);
      md.use(playgroundLinks);
    },
  },
  vite: {
    plugins: [
      groupIconVitePlugin(),
      playgroundTypes(),
      playgroundHookPatch(),
      // Must precede `llmstxt`, which reads the content it fills in.
      llmsContent(),
      // Publishes /llms.txt, /llms-full.txt, and a Markdown copy of each page.
      llmstxt({
        domain: "https://json-meta-client.dev",
        // The playground is interactive and has no useful text; snippets are
        // included by other pages. Translations repeat the English pages.
        ignoreFiles: ["playground.md", "snippets/**", "fr/**", "nl/**"],
      }),
    ],
    // The playground's workers import the library, which loads
    // `eventsource-client` on demand, so they need code splitting.
    // Workers are built with their own plugins: the editor's TypeScript
    // worker imports the library's declarations.
    worker: { format: "es", plugins: () => [playgroundTypes(), playgroundHookPatch()] },
  },
});
