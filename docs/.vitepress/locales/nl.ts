import type { DefaultTheme, LocaleSpecificConfig } from "vitepress";

export const nl: LocaleSpecificConfig<DefaultTheme.Config> = {
  lang: "nl-NL",
  description: "Een JMAP-client die werkt met Node.js en in de browser",
  themeConfig: {
    nav: [
      { text: "Aan de slag", link: "/nl/getting-started" },
      { text: "API-referentie", link: "/nl/reference/api" },
      // The playground's interface is in English only.
      { text: "Speeltuin", link: "/playground" },
    ],
    sidebar: [
      {
        text: "Aan de slag",
        items: [
          { text: "Introductie", link: "/nl/getting-started" },
          { text: "Testen", link: "/nl/testing" },
          { text: "Voorbeelden", link: "/nl/examples" },
          { text: "Overstappen van jmap-jam", link: "/nl/migrating-from-jmap-jam" },
        ],
      },
      {
        text: "Functies",
        items: [
          { text: "Methodeaanroepen", link: "/nl/features/method-calls" },
          { text: "Capabilities", link: "/nl/features/capabilities" },
          { text: "Events", link: "/nl/features/events" },
          { text: "Blobs", link: "/nl/features/blobs" },
        ],
      },
      {
        text: "Referentie",
        items: [
          { text: "API", link: "/nl/reference/api" },
          { text: "Capabilities", link: "/nl/reference/capabilities" },
          { text: "Fouten", link: "/nl/reference/errors" },
          { text: "Types", link: "/nl/reference/types" },
          { text: "RFC's", link: "/nl/reference/rfcs" },
          { text: "Versiebeheer", link: "/nl/reference/versioning" },
        ],
      },
      {
        text: "Gevorderd",
        items: [
          { text: "Batching", link: "/nl/advanced/batching" },
          { text: "Hooks", link: "/nl/advanced/hooks" },
          { text: "Transports", link: "/nl/advanced/transports" },
          { text: "Uitbreiden", link: "/nl/advanced/extending" },
        ],
      },
    ],
    footer: {
      message: "Uitgebracht onder de MPL-2.0-licentie.",
      copyright: "Copyright © 2026-heden Hunter Tunnicliff",
    },
    editLink: {
      pattern: "https://github.com/htunnicliff/json-meta-client/edit/main/docs/:path",
      text: "Bewerk deze pagina op GitHub",
    },
    lastUpdated: {
      text: "Laatst bijgewerkt",
      formatOptions: {
        dateStyle: "long",
        timeStyle: "short",
        localeMatcher: "best fit",
      },
    },
    docFooter: { prev: "Vorige pagina", next: "Volgende pagina" },
    outline: { label: "Op deze pagina" },
    returnToTopLabel: "Terug naar boven",
    sidebarMenuLabel: "Menu",
    darkModeSwitchLabel: "Weergave",
    lightModeSwitchTitle: "Overschakelen naar licht thema",
    darkModeSwitchTitle: "Overschakelen naar donker thema",
    langMenuLabel: "Taal wijzigen",
    skipToContentLabel: "Naar de inhoud",
    externalLinkIcon: true,
    notFound: {
      title: "PAGINA NIET GEVONDEN",
      quote:
        "Maar als je niet van richting verandert en blijft zoeken, kom je misschien uit waar je naartoe gaat.",
      linkLabel: "naar de startpagina",
      linkText: "Terug naar de startpagina",
    },
  },
};

/** Dutch text for the local search box and results */
export const nlSearch: Partial<Omit<DefaultTheme.LocalSearchOptions, "locales">> = {
  translations: {
    button: {
      buttonText: "Zoeken",
      buttonAriaLabel: "Zoeken",
    },
    modal: {
      displayDetails: "Gedetailleerde lijst tonen",
      resetButtonTitle: "Zoekopdracht wissen",
      backButtonTitle: "Zoeken sluiten",
      noResultsText: "Geen resultaten voor",
      footer: {
        selectText: "om te selecteren",
        selectKeyAriaLabel: "enter",
        navigateText: "om te navigeren",
        navigateUpKeyAriaLabel: "pijl omhoog",
        navigateDownKeyAriaLabel: "pijl omlaag",
        closeText: "om te sluiten",
        closeKeyAriaLabel: "escape",
      },
    },
  },
};
