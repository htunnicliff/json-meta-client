---
sourceHash: ab36abbd0e87e57d7e61df4477815962eafac324
---

# Uitbreiden

De ingebouwde capabilities dekken de JMAP-standaarden, maar servers bieden vaak
meer: extensies van leveranciers, conceptspecificaties of eigen methoden.
Definieer daarvoor een capability, en de client roept ze aan zoals elke
ingebouwde methode, met dezelfde batching, standaardaccounts,
resultaatverwijzingen en types.

## Een capability definiëren

`defineCapability()` neemt de URN van de capability en de entiteiten die ze
toevoegt, en `withMethods()` beschrijft hun methoden als types:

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

De onderdelen passen zo in elkaar:

- **`urn`** is de identificatie van de capability. De client voegt hem toe aan
  de array `using` van elk verzoek dat een van de methoden van de capability
  aanroept, en gebruikt hem om het standaardaccount te vinden.
- **`entities`** noemt de namen van de entiteiten die de capability toevoegt.
  Elke naam wordt een eigenschap van `client.api`, zoals `client.api.Note`. Een
  methode aanroepen op een entiteit die geen geconfigureerde capability noemt,
  wordt geweigerd met `UnknownEntityError` zonder iets te versturen.
- **`withMethods()`** neemt tot drie typeargumenten: de methoden van elke
  entiteit, en daarna de [account- en
  sessiegegevens](#sessie-en-accountgegevens) van de capability. Hij bestaat
  alleen voor de types en voegt tijdens het uitvoeren niets toe.

::: tip Het type expliciet declareren
`withMethods()` leidt het type van de capability af. Moet je dat type
uitschrijven, zoals voor een geëxporteerde capability in een project dat de
TypeScript-optie
[`isolatedDeclarations`](https://www.typescriptlang.org/tsconfig/#isolatedDeclarations)
gebruikt, annoteer dan in plaats daarvan een gewoon object met het type
`Capability`:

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

De typeargumenten zijn, in volgorde: de namen van de entiteiten, de methoden,
de URN, de accountgegevens, de sessiegegevens, en het type van de instelling
[`defaultAccount`](#standaardaccount). De laatste drie zijn optioneel; geef het
literal type van de instelling mee, zoals `{ "Note/copy": null }`, als het
object `defaultAccount` instelt. Zo zijn de ingebouwde capabilities
gedeclareerd.
:::

Geef het resultaat mee in de optie `capabilities` van de client, naast de namen
van de ingebouwde capabilities die je gebruikt. De client controleert de
definitie bij het aanmaken en gooit een `CapabilityConfigurationError` als die
ongeldig is. Wanneer de sessie voor het eerst laadt, meldt de client een
waarschuwing via [`onWarning`](../reference/api.md#onwarning-optioneel) als de
server de URN niet noemt.

## Afhangen van andere URN's

Sommige methoden hebben nodig dat de server ook een andere capability
inschakelt. Noem die URN's in `dependsOn`, en de client voegt ze toe aan
`using` wanneer een van de entiteiten van de capability wordt aangeroepen:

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

Een `Label/apply`-aanroep wordt dan met alle drie de URN's verstuurd:

```json
{
  "using": [
    "urn:ietf:params:jmap:core",
    "urn:example:labels",
    "urn:ietf:params:jmap:mail"
  ]
}
```

De ingebouwde capability `mdn` werkt zo. `MDN/send` kan de e-mail bijwerken
waarop hij antwoordt, dus hij hangt af van de mail-URN.

`dependsOn` verandert alleen `using`. Het voegt niet de entiteiten of types van
de andere capability toe, en het standaardaccount komt nog steeds van de eigen
URN van de capability. Wil je ook `Email`-methoden aanroepen, configureer dan
ook `"mail"`.

## Standaardaccount

De meeste JMAP-methoden nemen een `accountId`. Laat een aanroep die weg, dan
vult de client het primaire account van de sessie in voor de capability waar
de methode bij hoort: `session.primaryAccounts[urn]`. Noemt de sessie geen
primair account voor die URN, dan gebruikt de client het enige account waarvan
de `accountCapabilities` hem bevatten. Doen meerdere accounts dat, dan wordt de
aanroep geweigerd met `ConfigurationError`. Doet geen enkel account dat, dan
verstuurt de client de aanroep zonder `accountId` en bepaalt de server hoe hij
antwoordt.

Sommige methoden hebben geen zinnige standaard, zoals een kopie waarvan de
`accountId` de bestemming is. De instelling `defaultAccount` vertelt de client
welke methoden dat zijn:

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

`Task.get` krijgt het standaardaccount voor `urn:example:tasks`. `Task.copy`
krijgt er geen, dus zijn `accountId` is ook op typeniveau verplicht.

Elke sleutel is een methodenaam, `Entity/method`, of `"*"`, en elke waarde is
`"primary"` of `null`:

- Een genoemde methode hoort bij deze capability. `"primary"` geeft haar het
  standaardaccount van de capability; `null` geeft haar geen standaard.
- `"*"` claimt elke methode op de entiteiten van de capability die geen enkele
  capability noemt.
- Een instelling zonder `"*"` claimt alleen de methoden die ze noemt. Een
  methode die geen capability claimt, krijgt geen standaard.
- `defaultAccount` weglaten is hetzelfde als `{ "*": "primary" }`.

Een sleutel die een entiteit of methode noemt die de capability niet
declareert, compileert niet. Twee capabilities kunnen dezelfde methode niet
verschillend claimen: doen ze dat toch, dan gooit de constructor van de client
een `CapabilityConfigurationError`.

## Methodecontracten

Elke methode wordt beschreven door een `MethodContract`: een objecttype met een
`input`, de argumenten van de methode, en een `output`, wat de aanroep
oplevert.

Een output kan afhangen van de argumenten van de aanroep. Binnen een
contract-interface is `this["input"]` het type van de argumenten die
daadwerkelijk zijn meegegeven. TypeScript staat `this` alleen direct in een
interface-lid toe, dus geef het voor iets ingewikkelders door aan een
hulptype.

::: info Waarom `this`?
Een contract is een type, geen functie, dus het kan geen typeparameters
declareren die elke aanroep invult. Het polymorfe type `this` neemt hun plaats
in. Doe je een aanroep, dan combineert de client het contract met de
argumenttypes van de aanroep, en verwijst `this["input"]` naar die argumenten.
Elk type dat TypeScript daaruit kan berekenen, van een eenvoudige conditional
tot mapped en inferred types, kan de output vormgeven. De ingebouwde
`get`-methoden gebruiken dit om alleen de `properties` terug te geven waar een
aanroep om vraagt.
:::

Dit contract voegt alleen fragmenten toe aan het resultaat van een
zoekopdracht als de aanroep erom vraagt:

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

## Hoe de client contracten aanpast

De client gebruikt de `input` van een contract niet precies zoals die is
geschreven. Elke methode die hij aanbiedt, past het contract op een paar
manieren aan:

- **`accountId` wordt optioneel** als de methode een
  [standaardaccount](#standaardaccount) krijgt, zoals `Page.search` hierboven,
  omdat de client hem invult. Een methode zonder standaard houdt `accountId`
  verplicht.
- **Argumenten op het hoogste niveau accepteren
  [resultaatverwijzingen](../features/method-calls.md#resultaatverwijzingen)**
  in plaats van hun waarden, zonder dat het contract hoeft te veranderen.
- **Niet-gedeclareerde eigenschappen worden geweigerd.** Argumenten worden op
  elke diepte tegen `input` gecontroleerd, dus een verkeerd gespelde eigenschap
  compileert niet.
- **`this["input"]` zijn de argumenten van de aanroep**, met
  resultaatverwijzingen omgezet naar de types waar ze naar wijzen en met
  `accountId` erbij, zoals [hierboven](#methodecontracten) beschreven.

## Capabilities zonder types

Laat `withMethods()` weg, en de capability accepteert elke methodenaam op haar
entiteiten:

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

Het resultaat van elke methode is `unknown`, en de argumenten worden niet
gecontroleerd. De methoden zijn getypeerd via een index signature, dus de
non-null assertion (`!`) is nodig als `noUncheckedIndexedAccess` aanstaat. De
client bundelt de aanroepen nog steeds, voegt de URN toe aan `using` en vult
het standaardaccount in. Capabilities zonder types zijn handig om de methoden
van een server uit te proberen; voeg contracten toe zodra je erop vertrouwt.

## Sessie- en accountgegevens

Het tweede en derde typeargument van `withMethods()` typeren de gegevens die
de server over de capability publiceert: het tweede voor de
`accountCapabilities[urn]` van elk account, het derde voor de
`capabilities[urn]` van de sessie:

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

Beide zijn standaard `unknown`. Ze kunnen allebei ontbreken in een echte
sessie, omdat een server of account de capability misschien niet ondersteunt,
dus beide zijn getypeerd als mogelijk `undefined`.

## Ingebouwde URN's uitbreiden

Wil je methoden of gegevens van een leverancier toevoegen aan een standaard
capability, definieer dan een capability met de standaard-URN. Hier voegt een
leverancier een methode `Email/snooze` en een accountgegeven toe onder de
mail-URN:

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

De ingebouwde `Email`-methoden blijven beschikbaar naast `snooze`. De twee
capabilities worden gecombineerd in plaats van elkaar te vervangen:

- **Methoden worden per entiteit samengevoegd.** Declareren beide dezelfde
  methode, dan worden de contracten gecombineerd (intersection), dus een
  aanroep moet aan beide inputs voldoen en levert beide outputs op.
- **Gegevens worden per URN samengevoegd.** `mailDetails` heeft zowel de
  `maySnooze` van de leverancier als de standaard `maxMailboxesPerEmail`.
  Hetzelfde geldt voor sessiegegevens, bijvoorbeeld om de limieten van de
  core-capability uit te breiden.

Omdat beide capabilities een URN delen, noemt de `using` van het verzoek hem
één keer, en krijgt `snooze` hetzelfde standaardaccount als de standaard
mail-methoden.

## Entiteiten delen tussen capabilities

Capabilities met verschillende URN's kunnen dezelfde entiteit declareren, zoals
een extensie die methoden toevoegt aan de entiteit van een andere capability.
De client voegt ze samen:

- De methodetypes van de entiteit worden gecombineerd, net als bij een
  gedeelde URN.
- Elke aanroep op de entiteit noemt in `using` de URN van elke capability die
  haar declareert, omdat de client niet kan weten welke de server nodig heeft.

Het standaardaccount van elke methode komt van precies één capability, dus de
twee kunnen niet allebei de methoden van de entiteit claimen met `"*"`, wat een
weggelaten `defaultAccount` doet. Doen ze dat toch, dan gooit de constructor van
de client een `CapabilityConfigurationError`. Geef de capability die methoden
toevoegt een `defaultAccount` die ze noemt:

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

`Note/archive` krijgt nu het primaire account voor `urn:example:archiving`,
terwijl `notes` elke andere `Note`-methode houdt via zijn `"*"`.

## RFC-hulptypes hergebruiken

De meeste JMAP-methoden volgen de standaardvormen uit
[RFC 8620 sectie 5](https://www.rfc-editor.org/rfc/rfc8620.html#section-5):
`/get`, `/changes`, `/set`, `/copy`, `/query` en `/queryChanges`. In plaats van
die contracten met de hand te schrijven, importeer je de generieke hulptypes
die de ingebouwde capabilities gebruiken uit `json-meta-client/rfc-types`:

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

De meeste hulptypes zijn namespaces met de types `Input` en `Output`, en
sommige, zoals `MethodGet` en `MethodQuery`, hebben ook een kant-en-klaar
`Contract`. `MethodGet.Contract` beperkt zijn `list` tot de `properties` waar
een aanroep om vraagt, net als de ingebouwde `get`-methoden.

Dit entrypoint exporteert alleen types, inclusief de entiteitstypes van de
ingebouwde capabilities, zoals `Mailbox` en `Identity`. De types van JSContact
(RFC 9553) staan in de namespace `JSContact`, zoals `JSContact.Card`.
