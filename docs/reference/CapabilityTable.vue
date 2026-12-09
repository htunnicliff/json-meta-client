<script setup lang="ts">
import { useData } from "vitepress";
import { computed } from "vue";

import type { BuiltInCapability } from "./capabilities.data.ts";

const { capability } = defineProps<{ capability: BuiltInCapability }>();

const entities = capability.entities.toSorted();

// Methods set to `null` in `defaultAccount` get no `accountId` from the client
const withoutDefaultAccount = Object.entries(capability.defaultAccount ?? {})
  .filter(([, account]) => account === null)
  .map(([method]) => method);

interface Labels {
  specification: string;
  alsoSends: string;
  extends: string;
  noDefaultAccount: string;
  methods: string;
  noMethods: string;
  accountDetails: string;
  sessionDetails: string;
}

const labels: Record<string, Labels> = {
  en: {
    specification: "Specification",
    alsoSends: "Also sends",
    extends: "Extends",
    noDefaultAccount: "No default account",
    methods: "Methods",
    noMethods: "None. Adds properties and filter conditions to the methods it extends.",
    accountDetails: "Account details",
    sessionDetails: "Session details",
  },
  fr: {
    specification: "Spécification",
    alsoSends: "Envoie aussi",
    extends: "Étend",
    noDefaultAccount: "Sans compte par défaut",
    methods: "Méthodes",
    noMethods:
      "Aucune. Ajoute des propriétés et des conditions de filtre aux méthodes qu'elle étend.",
    accountDetails: "Détails du compte",
    sessionDetails: "Détails de la session",
  },
  nl: {
    specification: "Specificatie",
    alsoSends: "Stuurt ook",
    extends: "Breidt uit",
    noDefaultAccount: "Geen standaardaccount",
    methods: "Methoden",
    noMethods:
      "Geen. Voegt eigenschappen en filtervoorwaarden toe aan de methoden die ze uitbreidt.",
    accountDetails: "Accountgegevens",
    sessionDetails: "Sessiegegevens",
  },
};

const { lang } = useData();
// `lang` is a tag such as `fr-FR`; its first subtag picks the labels
const t = computed(() => labels[lang.value.split("-")[0]!] ?? labels.en!);
</script>

<template>
  <table>
    <tbody>
      <tr>
        <td>URN</td>
        <td>
          <code>{{ capability.urn }}</code>
        </td>
      </tr>
      <tr>
        <td>{{ t.specification }}</td>
        <td>
          <a :href="capability.spec.url" target="_blank" rel="noreferrer">{{
            capability.spec.title
          }}</a>
        </td>
      </tr>
      <tr v-if="capability.dependsOn">
        <td>{{ t.alsoSends }}</td>
        <td>
          <template v-for="(urn, index) in capability.dependsOn" :key="urn">
            <code>{{ urn }}</code>
            <span v-if="index != capability.dependsOn.length - 1">, </span>
          </template>
        </td>
      </tr>
      <tr v-if="capability.extends">
        <td>{{ t.extends }}</td>
        <td>
          <code>{{ capability.extends }}</code>
        </td>
      </tr>
      <tr v-if="withoutDefaultAccount.length > 0">
        <td>{{ t.noDefaultAccount }}</td>
        <td>
          <template v-for="(method, index) in withoutDefaultAccount" :key="method">
            <code>{{ method }}</code>
            <span v-if="index != withoutDefaultAccount.length - 1">, </span>
          </template>
        </td>
      </tr>
      <tr>
        <td>{{ t.methods }}</td>
        <td>
          <template v-if="Object.keys(capability.methods).length === 0">
            {{ t.noMethods }}
          </template>
          <template v-for="entity in entities" :key="entity">
            <div v-if="capability.methods[entity]">
              <code>{{ entity }}</code>:
              <template v-for="(method, index) in capability.methods[entity]" :key="method">
                <code>{{ method }}</code>
                <span v-if="index != capability.methods[entity].length - 1">, </span>
              </template>
            </div>
          </template>
        </td>
      </tr>
      <tr v-if="capability.accountDetails.length > 0">
        <td>{{ t.accountDetails }}</td>
        <td>
          <div v-for="field in capability.accountDetails" :key="field.name">
            <code>{{ field.name }}{{ field.optional ? "?" : "" }}: {{ field.type }}</code>
          </div>
        </td>
      </tr>
      <tr v-if="capability.sessionDetails.length > 0">
        <td>{{ t.sessionDetails }}</td>
        <td>
          <div v-for="field in capability.sessionDetails" :key="field.name">
            <code>{{ field.name }}{{ field.optional ? "?" : "" }}: {{ field.type }}</code>
          </div>
        </td>
      </tr>
    </tbody>
  </table>
</template>
