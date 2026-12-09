<script setup lang="ts">
import { useData } from "vitepress";
import { computed } from "vue";

import Example from "../../snippets/home-request.md";

const text: Record<string, { heading: string; lede: string }> = {
  en: {
    heading: "Multiple calls in one request",
    lede: "Calls made together travel in a single JMAP request, without a round-trip.",
  },
  fr: {
    heading: "Plusieurs appels dans une seule requête",
    lede: "Les appels effectués ensemble partent dans une seule requête JMAP, sans aller-retour supplémentaire.",
  },
  nl: {
    heading: "Meerdere aanroepen in één verzoek",
    lede: "Aanroepen die je samen doet, gaan in één JMAP-verzoek mee, zonder extra heen-en-weer.",
  },
};

const { lang } = useData();
// `lang` is a tag such as `fr-FR`; its first subtag picks the text
const t = computed(() => text[lang.value.split("-")[0]!] ?? text.en!);
</script>

<template>
  <section class="home-request">
    <div class="container">
      <h2 class="heading">{{ t.heading }}</h2>
      <p class="lede">{{ t.lede }}</p>
      <div class="vp-doc">
        <Example />
      </div>
    </div>
  </section>
</template>

<style scoped>
.home-request {
  padding: 0 24px;
  margin-top: 48px;
}

.container {
  max-width: 1152px;
  margin-block-start: 2rem;
  margin-inline: auto;
}

.heading {
  font-size: 24px;
  font-weight: 600;
  line-height: 32px;
  color: var(--vp-c-text-1);
}

.lede {
  margin: 8px 0 0;
  max-width: 640px;
  line-height: 24px;
  color: var(--vp-c-text-2);
}

.lede code {
  font-family: var(--vp-font-family-mono);
  font-size: 0.875em;
  color: var(--vp-c-text-1);
}

@media (min-width: 640px) {
  .home-request {
    padding: 0 48px;
  }
}

@media (min-width: 960px) {
  .home-request {
    padding: 0 64px;
    margin-top: 16px;
  }
}
</style>
