import type { DefaultTheme, LocaleSpecificConfig } from "vitepress";

export const fr: LocaleSpecificConfig<DefaultTheme.Config> = {
  lang: "fr-FR",
  description: "Un client JMAP compatible avec Node.js et le navigateur",
  themeConfig: {
    nav: [
      { text: "Premiers pas", link: "/fr/getting-started" },
      { text: "Référence de l'API", link: "/fr/reference/api" },
      // The playground's interface is in English only.
      { text: "Bac à sable", link: "/playground" },
    ],
    sidebar: [
      {
        text: "Premiers pas",
        items: [
          { text: "Introduction", link: "/fr/getting-started" },
          { text: "Tests", link: "/fr/testing" },
          { text: "Exemples", link: "/fr/examples" },
          { text: "Migrer depuis jmap-jam", link: "/fr/migrating-from-jmap-jam" },
        ],
      },
      {
        text: "Fonctionnalités",
        items: [
          { text: "Appels de méthode", link: "/fr/features/method-calls" },
          { text: "Capacités", link: "/fr/features/capabilities" },
          { text: "Événements", link: "/fr/features/events" },
          { text: "Blobs", link: "/fr/features/blobs" },
        ],
      },
      {
        text: "Référence",
        items: [
          { text: "API", link: "/fr/reference/api" },
          { text: "Capacités", link: "/fr/reference/capabilities" },
          { text: "Erreurs", link: "/fr/reference/errors" },
          { text: "Types", link: "/fr/reference/types" },
          { text: "RFC", link: "/fr/reference/rfcs" },
          { text: "Gestion des versions", link: "/fr/reference/versioning" },
        ],
      },
      {
        text: "Avancé",
        items: [
          { text: "Regroupement", link: "/fr/advanced/batching" },
          { text: "Hooks", link: "/fr/advanced/hooks" },
          { text: "Transports", link: "/fr/advanced/transports" },
          { text: "Extensions", link: "/fr/advanced/extending" },
        ],
      },
    ],
    footer: {
      message: "Publié sous licence MPL-2.0.",
      copyright: "Copyright © 2026-présent Hunter Tunnicliff",
    },
    editLink: {
      pattern: "https://github.com/htunnicliff/json-meta-client/edit/main/docs/:path",
      text: "Modifier cette page sur GitHub",
    },
    lastUpdated: {
      text: "Dernière mise à jour",
      formatOptions: {
        dateStyle: "long",
        timeStyle: "short",
        localeMatcher: "best fit",
      },
    },
    docFooter: { prev: "Page précédente", next: "Page suivante" },
    outline: { label: "Sur cette page" },
    returnToTopLabel: "Retour en haut",
    sidebarMenuLabel: "Menu",
    darkModeSwitchLabel: "Apparence",
    lightModeSwitchTitle: "Passer au thème clair",
    darkModeSwitchTitle: "Passer au thème sombre",
    langMenuLabel: "Changer de langue",
    skipToContentLabel: "Aller au contenu",
    externalLinkIcon: true,
    notFound: {
      title: "PAGE INTROUVABLE",
      quote:
        "Mais si vous ne changez pas de direction et continuez à chercher, vous risquez de finir là où vous allez.",
      linkLabel: "aller à l'accueil",
      linkText: "Retour à l'accueil",
    },
  },
};

/** French text for the local search box and results */
export const frSearch: Partial<Omit<DefaultTheme.LocalSearchOptions, "locales">> = {
  translations: {
    button: {
      buttonText: "Rechercher",
      buttonAriaLabel: "Rechercher",
    },
    modal: {
      displayDetails: "Afficher la liste détaillée",
      resetButtonTitle: "Effacer la recherche",
      backButtonTitle: "Fermer la recherche",
      noResultsText: "Aucun résultat pour",
      footer: {
        selectText: "pour sélectionner",
        selectKeyAriaLabel: "entrée",
        navigateText: "pour naviguer",
        navigateUpKeyAriaLabel: "flèche vers le haut",
        navigateDownKeyAriaLabel: "flèche vers le bas",
        closeText: "pour fermer",
        closeKeyAriaLabel: "échap",
      },
    },
  },
};
