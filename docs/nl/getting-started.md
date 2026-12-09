---
sourceHash: 0e3d2edc67c8c727ff5303029e052c5bf863c64c
---

# Introductie

Bedankt dat je deze bibliotheek uitprobeert! Ik hoop dat werken met JMAP
er intuïtief, eenvoudig en misschien zelfs een beetje leuk door wordt.

Deze handleiding helpt je met een paar basisstappen op weg: de bibliotheek
installeren, configureren en gebruiken om met JMAP aan de slag te gaan.

::: note

Ben je nieuw met het JSON Meta Application Protocol (JMAP)? Geen zorgen. De
bibliotheek is volledig getypeerd, dus je editor helpt je bij elke methode en
haar argumenten.

Wil je meer weten over de onderliggende standaarden, dan is
[JMAP.io](https://jmap.io/) een prima startpunt.

:::

## Vereisten

- **Node.js 22 of nieuwer**, of een actuele versie van Deno, Bun of een
  moderne browser. Het pakket wordt gepubliceerd als ES2023-modules en
  gebruikt de globale API's `fetch`, `AbortController` en `URL`.
- **TypeScript 5.4 of nieuwer**, als je TypeScript gebruikt.

## Installatie

Installeer de bibliotheek met een pakketbeheerder:

::: code-group

```sh [pnpm]
pnpm add json-meta-client
```

```sh [npm]
npm add json-meta-client
```

```sh [yarn]
yarn add json-meta-client
```

```sh [bun]
bun add json-meta-client
```

```sh [deno]
deno add npm:json-meta-client
```
:::

Of importeer haar vanaf een CDN in een modulescript:

<script setup>
import { data as pkg } from '../pkg.data.ts'

const { version } = pkg;
const installPath = pkg.exports['.'].replace('./', '');
const cdnUrl = `https://unpkg.com/json-meta-client@${version}/${installPath}`;
</script>

```html-vue [index.html]
<script type="module">
  import { JsonMetaClient } from "{{cdnUrl}}";
</script>
```

## Instellen

Maak om te beginnen een `JsonMetaClient` met een sessie-URL, inloggegevens
en capabilities:

::: code-group

<<< @/snippets/auth-bearer.ts [Bearer Auth]

<<< @/snippets/auth-basic.ts [Basic Auth]

<<< @/snippets/auth-custom.ts [Eigen authenticatie]

:::

`sessionUrl` is waar de client de JMAP-sessie ophaalt, die de server, zijn
accounts en zijn capabilities beschrijft. Veel servers publiceren haar op
`/.well-known/jmap`.

`auth` authenticeert elk verzoek dat de client verstuurt. Je geeft een
bearer-token, een gebruikersnaam en wachtwoord voor Basic-authenticatie, of
een callback die elk uitgaand
[`Request`](https://developer.mozilla.org/nl/docs/Web/API/Request) aanpast.
Zie de [referentie van `auth`](./reference/api.md#auth) voor meer informatie.

`capabilities` bepaalt welke entiteiten en methoden je client kan gebruiken.
Servers ondersteunen niet allemaal hetzelfde, dus geef de capabilities op die
je app nodig heeft. Zie de [handleiding over capabilities](./features/capabilities.md)
voor meer informatie.

Zie [`Config`](./reference/api.md#config) in de API-referentie voor deze en
de overige opties.

## Gebruik

Met een geconfigureerde client kun je methoden aanroepen op `client.api`:

```ts
await client.api.Mailbox.query({
  filter: { role: "inbox" },
});
```

Deze aanroep verstuurt het volgende JMAP-verzoek:

```json
{
  "using": [
    "urn:ietf:params:jmap:core",
    "urn:ietf:params:jmap:mail"
  ],
  "methodCalls": [
    [
      "Mailbox/query",
      {
        "filter": { "role": "inbox" },
        "accountId": "<account-id>"
      },
      "Mailbox/query::1a2b3c4d"
    ]
  ]
}
```

::: tip
De client vult `accountId` voor je in, meestal met het primaire account van
de server voor de capability waar de methode bij hoort. Zie
[Account-ID's](./features/method-calls.md#account-id-s) voor de details.
:::

Gebruik een [resultaatverwijzing](./features/method-calls.md#resultaatverwijzingen)
om het resultaat van de ene methodeaanroep door te geven aan een andere:

```ts
const query = client.api.Email.query({
  filter: { inMailbox: "<inboxId>" },
  limit: 10,
});

await client.api.Email.get({
  ids: query.resultRef("/ids"),
  properties: ["id", "to", "from", "subject", "sentAt"],
});
```

Beide aanroepen gaan mee in één JMAP-verzoek, en de server geeft de ID's van
de zoekopdracht door aan `Email/get` zonder extra heen-en-weer:

```json
{
  "using": [
    "urn:ietf:params:jmap:core",
    "urn:ietf:params:jmap:mail"
  ],
  "methodCalls": [
    [
      "Email/query",
      {
        "filter": { "inMailbox": "<inboxId>" },
        "limit": 10,
        "accountId": "<account-id>"
      },
      "Email/query::5e6f7a8b"
    ],
    [
      "Email/get",
      {
        "#ids": {
          "name": "Email/query",
          "resultOf": "Email/query::5e6f7a8b",
          "path": "/ids"
        },
        "properties": [
          "id",
          "to",
          "from",
          "subject",
          "sentAt"
        ],
        "accountId": "<account-id>"
      },
      "Email/get::9c0d1e2f"
    ]
  ]
}
```

Abonneer je met `onStateChange()` om nieuwe e-mails op te halen zodra ze
binnenkomen. Een statuswijziging zegt alleen dat de status van de server is
veranderd, dus bewaar de laatste status die je hebt gezien en vraag
`Email/changes` wat er sindsdien is gebeurd:

```ts
let emailState = (await client.api.Email.get({ ids: [] }))
  .state;

await client.onStateChange(async (error, change) => {
  if (error) {
    console.error(error);
    return;
  }

  if (
    change.entity === "Email" &&
    change.isPrimaryAccount
  ) {
    const changes = client.api.Email.changes({
      sinceState: emailState,
    });
    emailState = change.state;

    const created = await client.api.Email.get({
      ids: changes.resultRef("/created"),
      properties: ["subject"],
    });
    for (const { subject } of created.list) {
      console.log("Nieuwe e-mail:", subject);
    }
  }
});
```

Je kunt ook bestanden uploaden en downloaden. Een blob-overdracht noemt zijn
account, dus lees het e-mailaccount uit de sessie:

```ts
const session = await client.session;
const mailAccountId =
  session.primaryAccounts["urn:ietf:params:jmap:mail"]!;

const withAttachments = await client.api.Email.get({
  ids: ["<emailId>"],
  properties: ["attachments"],
});

const { blobId, type, name } =
  withAttachments.list[0]!.attachments[0]!;

const response = await client.blob.download({
  accountId: mailAccountId,
  blobId: blobId!,
  type,
  name: name ?? "attachment",
});

const file = await response.blob();
// of: response.text(), response.arrayBuffer(), response.body
```

## Volgende stappen

| Ik wil...                                       | Lees                                                     |
| ----------------------------------------------- | -------------------------------------------------------- |
| JMAP-verzoeken doen                             | [Methodeaanroepen](./features/method-calls.md)           |
| Capabilities kiezen                             | [Capabilities](./features/capabilities.md)               |
| Luisteren naar statuswijzigingen                | [Events](./features/events.md)                           |
| Bestanden uploaden en downloaden                | [Blobs](./features/blobs.md)                             |
| Complete voorbeelden zien                       | [Voorbeelden](./examples.md)                             |
| Testen met deze bibliotheek                     | [Testen](./testing.md)                                   |
| De API begrijpen                                | [API](./reference/api.md)                                |
| Fouten afhandelen                               | [Fouten](./reference/errors.md)                          |
| Begrijpen hoe methodeaanroepen gebundeld worden | [Batching](./advanced/batching.md)                       |
| Inhaken op de levenscyclus van verzoeken        | [Hooks](./advanced/hooks.md)                             |
| WebSockets gebruiken                            | [Transports](./advanced/transports.md)                   |
| Eigen capabilities definiëren                   | [Uitbreiden](./advanced/extending.md)                    |
| Overstappen van jmap-jam                        | [Overstappen van jmap-jam](./migrating-from-jmap-jam.md) |
