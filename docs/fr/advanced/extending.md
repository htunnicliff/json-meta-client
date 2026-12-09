---
sourceHash: ab36abbd0e87e57d7e61df4477815962eafac324
---

# Extensions

Les capacités intégrées couvrent les standards JMAP, mais les serveurs en
proposent souvent davantage : des extensions propres à un éditeur, des
brouillons de spécification, ou leurs propres méthodes. Définissez une capacité
pour celles-ci, et le client les appelle comme n'importe quelle méthode
intégrée, avec le même regroupement, les mêmes comptes par défaut, les mêmes
références de résultat et les mêmes types.

## Définir une capacité

`defineCapability()` prend l'URN de la capacité et les entités qu'elle ajoute,
et `withMethods()` décrit leurs méthodes sous forme de types :

```ts
import {
  defineCapability,
  JsonMetaClient,
} from "json-meta-client";

interface Note {
  id: string;
  title: string;
  body: string;
}

const notes = defineCapability({
  urn: "urn:example:notes",
  entities: ["Note"],
}).withMethods<{
  Note: {
    get: {
      input: { accountId: string; ids: string[] };
      output: {
        state: string;
        list: Note[];
        notFound: string[];
      };
    };
    query: {
      input: {
        accountId: string;
        filter?: { text?: string };
      };
      output: { ids: string[] };
    };
  };
}>();

const notesClient = new JsonMetaClient({
  auth: "<credentials>",
  sessionUrl: "<server>/.well-known/jmap",
  capabilities: ["mail", notes],
});

const groceryNotes = notesClient.api.Note.query({
  filter: { text: "groceries" },
});

const { list: groceryList } =
  await notesClient.api.Note.get({
    ids: groceryNotes.resultRef("/ids"),
  });
```

Les éléments s'articulent ainsi :

- **`urn`** est l'identifiant de la capacité. Le client l'ajoute au tableau
  `using` de chaque requête qui appelle l'une des méthodes de la capacité, et
  s'en sert pour trouver le compte par défaut.
- **`entities`** liste les noms d'entités qu'ajoute la capacité. Chacun devient
  une propriété de `client.api`, comme `client.api.Note`. Appeler une méthode
  sur une entité qu'aucune capacité configurée ne liste est rejeté avec
  `UnknownEntityError`, sans rien envoyer.
- **`withMethods()`** prend jusqu'à trois arguments de type : les méthodes de
  chaque entité, puis les [détails de compte et de
  session](#details-de-session-et-de-compte) de la capacité. Elle n'existe que
  pour les types et n'ajoute rien à l'exécution.

::: tip Déclarer le type explicitement
`withMethods()` infère le type de la capacité. Lorsque vous devez écrire ce
type en toutes lettres, par exemple pour une capacité exportée dans un projet
qui active l'option TypeScript
[`isolatedDeclarations`](https://www.typescriptlang.org/tsconfig/#isolatedDeclarations),
annotez plutôt un objet simple avec le type `Capability` :

```ts
import type { Capability } from "json-meta-client";

interface NoteMethods {
  Note: {
    get: {
      input: { accountId: string; ids: string[] };
      output: { list: Note[] };
    };
  };
}

export const declaredNotes: Capability<
  "Note",
  NoteMethods,
  "urn:example:notes"
> = {
  urn: "urn:example:notes",
  entities: ["Note"],
};
```

Ses arguments de type sont, dans l'ordre : les noms d'entités, les méthodes,
l'URN, les détails de compte, les détails de session, et le type du réglage
[`defaultAccount`](#compte-par-defaut). Les trois derniers sont facultatifs ;
passez le type littéral du réglage, comme `{ "Note/copy": null }`, lorsque
l'objet définit `defaultAccount`. C'est ainsi que sont déclarées les capacités
intégrées.
:::

Passez le résultat dans l'option `capabilities` du client, à côté des noms des
capacités intégrées que vous utilisez. Le client vérifie la définition à sa
construction et lève une `CapabilityConfigurationError` si elle est mal formée.
Au premier chargement de la session, le client signale un avertissement via
[`onWarning`](../reference/api.md#onwarning-facultatif) si le serveur ne liste
pas l'URN.

## Dépendre d'autres URN

Certaines méthodes exigent que le serveur active aussi une autre capacité.
Listez ces URN dans `dependsOn`, et le client les ajoute à `using` chaque fois
qu'une des entités de la capacité est appelée :

```ts
const labels = defineCapability({
  urn: "urn:example:labels",
  entities: ["Label"],
  dependsOn: ["urn:ietf:params:jmap:mail"],
}).withMethods<{
  Label: {
    apply: {
      input: {
        accountId: string;
        label: string;
        emailIds: string[];
      };
      output: { updated: string[] };
    };
  };
}>();
```

Un appel `Label/apply` est alors envoyé avec les trois URN :

```json
{
  "using": [
    "urn:ietf:params:jmap:core",
    "urn:example:labels",
    "urn:ietf:params:jmap:mail"
  ]
}
```

La capacité intégrée `mdn` fonctionne ainsi. `MDN/send` peut mettre à jour
l'e-mail auquel il répond : elle dépend donc de l'URN mail.

`dependsOn` ne modifie que `using`. Elle n'ajoute ni les entités ni les types
de l'autre capacité, et le compte par défaut provient toujours de l'URN propre
de la capacité. Pour appeler aussi les méthodes `Email`, configurez également
`"mail"`.

## Compte par défaut

La plupart des méthodes JMAP prennent un `accountId`. Lorsqu'un appel l'omet,
le client renseigne le compte principal de la session pour la capacité à
laquelle appartient la méthode : `session.primaryAccounts[urn]`. Si la session
ne liste aucun compte principal pour cette URN, le client utilise le seul
compte dont les `accountCapabilities` l'incluent. Lorsque plusieurs comptes
l'incluent, l'appel est rejeté avec `ConfigurationError`. Lorsqu'aucun ne
l'inclut, le client envoie l'appel sans `accountId`, et le serveur décide
comment y répondre.

Certaines méthodes n'ont pas de valeur par défaut sensée, comme une copie dont
l'`accountId` est la destination. Le réglage `defaultAccount` indique au client
de quelles méthodes il s'agit :

```ts
interface Task {
  id: string;
  title: string;
}

const tasks = defineCapability({
  urn: "urn:example:tasks",
  entities: ["Task"],
  defaultAccount: { "*": "primary", "Task/copy": null },
}).withMethods<{
  Task: {
    get: {
      input: { accountId: string; ids: string[] };
      output: { list: Task[] };
    };
    copy: {
      input: {
        accountId: string;
        fromAccountId: string;
        ids: string[];
      };
      output: { copied: string[] };
    };
  };
}>();

const client = new JsonMetaClient({
  auth: "<credentials>",
  sessionUrl: "<server>/.well-known/jmap",
  capabilities: [tasks],
});

const { list } = await client.api.Task.get({
  ids: ["task-1"],
});
```

`Task.get` reçoit le compte par défaut pour `urn:example:tasks`. `Task.copy`
n'en reçoit aucun : son `accountId` est donc aussi obligatoire au niveau des
types.

Chaque clé est un nom de méthode, `Entity/method`, ou `"*"`, et chaque valeur
est `"primary"` ou `null` :

- Une méthode listée appartient à cette capacité. `"primary"` lui donne le
  compte par défaut de la capacité ; `null` ne lui en donne aucun.
- `"*"` revendique chaque méthode des entités de la capacité qu'aucune capacité
  ne liste.
- Un réglage sans `"*"` ne revendique que les méthodes qu'il liste. Une méthode
  qu'aucune capacité ne revendique ne reçoit pas de valeur par défaut.
- Omettre `defaultAccount` revient à `{ "*": "primary" }`.

Une clé qui nomme une entité ou une méthode que la capacité ne déclare pas
empêche la compilation. Deux capacités ne peuvent pas revendiquer la même
méthode différemment : dans ce cas, le constructeur du client lève une
`CapabilityConfigurationError`.

## Contrats de méthode

Chaque méthode est décrite par un `MethodContract` : un type d'objet avec un
`input`, les arguments de la méthode, et un `output`, ce en quoi l'appel se
résout.

Une sortie peut dépendre des arguments de l'appel. Dans une interface de
contrat, `this["input"]` est le type des arguments effectivement passés.
TypeScript n'autorise `this` que directement dans un membre d'interface :
passez-le donc à un type utilitaire pour tout ce qui est plus élaboré.

::: info Pourquoi `this` ?
Un contrat est un type, pas une fonction : il ne peut donc pas déclarer de
paramètres de type à renseigner à chaque appel. Le type polymorphe `this` en
tient lieu. Lorsque vous effectuez un appel, le client combine le contrat avec
les types des arguments de l'appel, et `this["input"]` désigne alors ces
arguments. Tout type que TypeScript peut calculer à partir d'eux, d'une simple
condition jusqu'aux types mappés et inférés, peut façonner la sortie. Les
méthodes `get` intégrées s'en servent pour ne renvoyer que les `properties`
demandées par un appel.
:::

Ce contrat n'ajoute des extraits au résultat d'une recherche que lorsque l'appel
les demande :

```ts
import type { MethodContract } from "json-meta-client";

interface PageSearch extends MethodContract {
  input: {
    accountId: string;
    text: string;
    withSnippets?: boolean;
  };
  output: this["input"] extends { withSnippets: true }
    ? { ids: string[]; snippets: string[] }
    : { ids: string[] };
}

const notebook = defineCapability({
  urn: "urn:example:notebook",
  entities: ["Page"],
}).withMethods<{
  Page: { search: PageSearch };
}>();

const notebookClient = new JsonMetaClient({
  auth: "<credentials>",
  sessionUrl: "<server>/.well-known/jmap",
  capabilities: [notebook],
});

const { snippets } = await notebookClient.api.Page.search({
  text: "groceries",
  withSnippets: true,
});
```

## Comment le client adapte les contrats

Le client n'utilise pas l'`input` d'un contrat exactement tel qu'il est écrit.
Chaque méthode qu'il expose ajuste le contrat de plusieurs façons :

- **`accountId` devient facultatif** lorsque la méthode reçoit un
  [compte par défaut](#compte-par-defaut), comme `Page.search` ci-dessus,
  puisque le client le renseigne. Une méthode sans valeur par défaut garde
  `accountId` obligatoire.
- **Les arguments de premier niveau acceptent des
  [références de résultat](../features/method-calls.md#references-de-resultat)**
  à la place de leurs valeurs, sans aucune modification du contrat.
- **Les propriétés non déclarées sont refusées.** Les arguments sont vérifiés
  par rapport à `input` à toute profondeur : une propriété mal orthographiée
  empêche donc la compilation.
- **`this["input"]` correspond aux arguments de l'appel**, les références de
  résultat étant résolues vers les types qu'elles désignent et `accountId`
  inclus, comme décrit [ci-dessus](#contrats-de-methode).

## Capacités non typées

Omettez `withMethods()`, et la capacité accepte n'importe quel nom de méthode
sur ses entités :

```ts
const widgets = defineCapability({
  urn: "urn:example:widgets",
  entities: ["Widget"],
});

const widgetClient = new JsonMetaClient({
  auth: "<credentials>",
  sessionUrl: "<server>/.well-known/jmap",
  capabilities: [widgets],
});

const widget = await widgetClient.api.Widget.spin!({
  ids: ["<widgetId>"],
});
```

Le résultat de chaque méthode est `unknown`, et ses arguments ne sont pas
vérifiés. Les méthodes sont typées par une signature d'index : l'assertion
non nulle (`!`) est donc nécessaire lorsque `noUncheckedIndexedAccess` est
activé. Le client regroupe tout de même les appels, ajoute l'URN à `using` et
renseigne le compte par défaut. Les capacités non typées sont pratiques pour
essayer les méthodes d'un serveur ; ajoutez des contrats dès que vous en
dépendez.

## Détails de session et de compte

Les deuxième et troisième arguments de type de `withMethods()` typent les
détails que le serveur publie sur la capacité : le deuxième pour les
`accountCapabilities[urn]` de chaque compte, le troisième pour les
`capabilities[urn]` de la session :

```ts
interface ReminderAccountDetails {
  maxRemindersPerDay: number;
}

interface ReminderSessionDetails {
  supportsRecurrence: boolean;
}

const reminders = defineCapability({
  urn: "urn:example:reminders",
  entities: ["Reminder"],
}).withMethods<
  {
    Reminder: {
      get: {
        input: { accountId: string; ids: string[] };
        output: {};
      };
    };
  },
  ReminderAccountDetails,
  ReminderSessionDetails
>();

const reminderClient = new JsonMetaClient({
  auth: "<credentials>",
  sessionUrl: "<server>/.well-known/jmap",
  capabilities: [reminders],
});

const reminderSession = await reminderClient.session;

const { supportsRecurrence } =
  reminderSession.capabilities["urn:example:reminders"]!;
const { maxRemindersPerDay } =
  reminderSession.accounts["<accountId>"]!
    .accountCapabilities["urn:example:reminders"]!;
```

Les deux valent `unknown` par défaut. L'un comme l'autre peut être absent d'une
session réelle, puisqu'un serveur ou un compte peut ne pas prendre en charge la
capacité : les deux sont donc typés comme pouvant valoir `undefined`.

## Étendre les URN intégrées

Pour ajouter des méthodes ou des détails propres à un éditeur à une capacité
standard, définissez une capacité avec l'URN standard. Ici, un éditeur ajoute
une méthode `Email/snooze` et un détail de compte sous l'URN mail :

```ts
const snoozing = defineCapability({
  urn: "urn:ietf:params:jmap:mail",
  entities: ["Email"],
}).withMethods<
  {
    Email: {
      snooze: {
        input: {
          accountId: string;
          ids: string[];
          until: string;
        };
        output: { snoozed: string[] };
      };
    };
  },
  { maySnooze: boolean }
>();

const vendorClient = new JsonMetaClient({
  auth: "<credentials>",
  sessionUrl: "<server>/.well-known/jmap",
  capabilities: ["mail", snoozing],
});

const vendorSession = await vendorClient.session;
const mailDetails =
  vendorSession.accounts["<accountId>"]!
    .accountCapabilities["urn:ietf:params:jmap:mail"]!;

if (mailDetails.maySnooze) {
  void vendorClient.api.Email.snooze({
    ids: ["<emailId>"],
    until: "2026-12-01T09:00:00Z",
  });
}
```

Les méthodes `Email` intégrées restent disponibles à côté de `snooze`. Les deux
capacités se combinent au lieu de se remplacer :

- **Les méthodes sont fusionnées par entité.** Lorsque les deux déclarent la
  même méthode, les contrats sont intersectés : un appel doit donc satisfaire
  les deux entrées et se résout avec les deux sorties.
- **Les détails sont fusionnés par URN.** `mailDetails` possède à la fois le
  `maySnooze` de l'éditeur et le `maxMailboxesPerEmail` standard. Il en va de
  même pour les détails de session, par exemple pour étendre les limites de la
  capacité core.

Comme les deux capacités partagent une URN, le `using` de la requête ne la liste
qu'une fois, et `snooze` reçoit le même compte par défaut que les méthodes mail
standard.

## Partager des entités entre capacités

Des capacités d'URN différentes peuvent déclarer la même entité, comme une
extension qui ajoute des méthodes à l'entité d'une autre capacité. Le client
les fusionne :

- Les types des méthodes de l'entité sont intersectés, comme pour une URN
  partagée.
- Chaque appel sur l'entité liste dans `using` l'URN de chaque capacité qui la
  déclare, puisque le client ne peut pas savoir laquelle le serveur exige.

Le compte par défaut de chaque méthode provient d'une seule capacité : les deux
ne peuvent donc pas revendiquer toutes deux les méthodes de l'entité avec
`"*"`, ce que fait un `defaultAccount` omis. Dans ce cas, le constructeur du
client lève une `CapabilityConfigurationError`. Donnez à la capacité qui ajoute
des méthodes un `defaultAccount` qui les liste :

```ts
const archiving = defineCapability({
  urn: "urn:example:archiving",
  entities: ["Note"],
  defaultAccount: { "Note/archive": "primary" },
}).withMethods<{
  Note: {
    archive: {
      input: { accountId: string; ids: string[] };
      output: { archived: string[] };
    };
  };
}>();

const archiveClient = new JsonMetaClient({
  auth: "<credentials>",
  sessionUrl: "<server>/.well-known/jmap",
  capabilities: [notes, archiving],
});

const { archived } = await archiveClient.api.Note.archive({
  ids: ["<noteId>"],
});
```

`Note/archive` reçoit désormais le compte principal pour
`urn:example:archiving`, tandis que `notes` conserve toutes les autres méthodes
`Note` grâce à son `"*"`.

## Réutiliser les types utilitaires des RFC

La plupart des méthodes JMAP suivent les formes standard de la
[section 5 de la RFC 8620](https://www.rfc-editor.org/rfc/rfc8620.html#section-5) :
`/get`, `/changes`, `/set`, `/copy`, `/query` et `/queryChanges`. Plutôt que
d'écrire ces contrats à la main, importez depuis `json-meta-client/rfc-types`
les utilitaires génériques qu'utilisent les capacités intégrées :

```ts
import type {
  MethodGet,
  MethodQuery,
  MethodSet,
} from "json-meta-client/rfc-types";

interface Bookmark {
  id: string;
  url: string;
  title: string;
}

const bookmarks = defineCapability({
  urn: "urn:example:bookmarks",
  entities: ["Bookmark"],
}).withMethods<{
  Bookmark: {
    get: MethodGet.Contract<Bookmark>;
    query: MethodQuery.Contract<Bookmark>;
    set: {
      input: MethodSet.Input<Bookmark>;
      output: MethodSet.Output<Bookmark>;
    };
  };
}>();

const bookmarkClient = new JsonMetaClient({
  auth: "<credentials>",
  sessionUrl: "<server>/.well-known/jmap",
  capabilities: [bookmarks],
});

const recentBookmarks = bookmarkClient.api.Bookmark.query({
  limit: 20,
});

const { list: bookmarkList } =
  await bookmarkClient.api.Bookmark.get({
    ids: recentBookmarks.resultRef("/ids"),
    properties: ["url", "title"],
  });
```

La plupart des utilitaires sont des espaces de noms dotés des types `Input` et
`Output`, et certains, comme `MethodGet` et `MethodQuery`, ont aussi un
`Contract` prêt à l'emploi. `MethodGet.Contract` restreint sa `list` aux
`properties` demandées par un appel, comme les méthodes `get` intégrées.

Ce point d'entrée n'exporte que des types, y compris les types d'entités des
capacités intégrées, comme `Mailbox` et `Identity`. Les types JSContact
(RFC 9553) se trouvent dans l'espace de noms `JSContact`, comme
`JSContact.Card`.
