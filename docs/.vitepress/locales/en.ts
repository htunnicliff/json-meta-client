import type { DefaultTheme, LocaleSpecificConfig } from "vitepress";

export const en: LocaleSpecificConfig<DefaultTheme.Config> = {
  lang: "en-US",
  description: "A JMAP client compatible with Node.js and the browser",
  themeConfig: {
    // https://vitepress.dev/reference/default-theme-config
    nav: [
      { text: "Getting Started", link: "/getting-started" },
      { text: "API Reference", link: "/reference/api" },
      { text: "Playground", link: "/playground" },
    ],
    sidebar: [
      {
        text: "Getting Started",
        items: [
          { text: "Introduction", link: "/getting-started" },
          { text: "Testing", link: "/testing" },
          { text: "Examples", link: "/examples" },
          { text: "Migrating from jmap-jam", link: "/migrating-from-jmap-jam" },
        ],
      },
      {
        text: "Features",
        items: [
          { text: "Method Calls", link: "/features/method-calls" },
          { text: "Capabilities", link: "/features/capabilities" },
          { text: "Events", link: "/features/events" },
          { text: "Blobs", link: "/features/blobs" },
        ],
      },
      {
        text: "Reference",
        items: [
          { text: "API", link: "/reference/api" },
          { text: "Capabilities", link: "/reference/capabilities" },
          { text: "Errors", link: "/reference/errors" },
          { text: "Types", link: "/reference/types" },
          { text: "RFCs", link: "/reference/rfcs" },
          { text: "Versioning", link: "/reference/versioning" },
        ],
      },
      {
        text: "Advanced",
        items: [
          { text: "Batching", link: "/advanced/batching" },
          { text: "Hooks", link: "/advanced/hooks" },
          { text: "Transports", link: "/advanced/transports" },
          { text: "Extending", link: "/advanced/extending" },
        ],
      },
    ],
    footer: {
      message: "Released under the MPL-2.0 License.",
      copyright: "Copyright © 2026-present Hunter Tunnicliff",
    },
  },
};
