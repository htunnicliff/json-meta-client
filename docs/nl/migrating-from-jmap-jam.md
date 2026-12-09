---
sourceHash: dee4bf0857d7c7c3ed40c31a26c8c80691388c53
---

# Overstappen van jmap-jam

json-meta-client is de opvolger van
[jmap-jam](https://www.npmjs.com/package/jmap-jam). Deze gids zet elk onderdeel
van jmap-jam 0.13 naast de tegenhanger ervan in json-meta-client 1.0.

## Installeren

json-meta-client heeft Node.js 22 of later nodig, en TypeScript 5.4 of later.

```sh
npm remove jmap-jam
npm add json-meta-client
```

## Een client aanmaken

De client is een named export. `auth` vervangt `bearerToken`, en
`capabilities` noemt de entiteiten die de client kan aanroepen. Noem `"mail"`,
`"submission"` en `"vacationResponse"` om overeen te komen met jmap-jam.

::: code-group

```js [jmap-jam]
import JamClient from "jmap-jam";

const jam = new JamClient({
  sessionUrl: "https://jmap.example.com/.well-known/jmap",
  bearerToken: "<token>",
});
```

```ts [json-meta-client] {1,5-6}
import { JsonMetaClient } from "json-meta-client";

new JsonMetaClient({
  sessionUrl: "https://jmap.example.com/.well-known/jmap",
  auth: "<token>",
  capabilities: ["mail", "submission", "vacationResponse"],
});
```

:::

`auth` accepteert ook basic-credentials of een callback. Zie
[`auth`](./reference/api.md#auth) en
[Capabilities](./features/capabilities.md).

## Eigen capabilities

`defineCapability()` vervangt `customCapabilities`. Voeg `withMethods()` toe om
de methoden te typeren. Zie [Uitbreiden](./advanced/extending.md).

::: code-group

```js [jmap-jam]
const jam = new JamClient({
  sessionUrl: "https://jmap.example.com/.well-known/jmap",
  bearerToken: "<token>",
  customCapabilities: {
    Note: "urn:example:notes",
  },
});
```

```ts [json-meta-client] {3-6,11}
import { defineCapability } from "json-meta-client";

const notes = defineCapability({
  urn: "urn:example:notes",
  entities: ["Note"],
});

const notesClient = new JsonMetaClient({
  sessionUrl: "https://jmap.example.com/.well-known/jmap",
  auth: "<token>",
  capabilities: ["mail", notes],
});
```

:::

## Resultaten en account-ID's

Een aanroep levert zijn gegevens op, geen tuple `[data, meta]`. De client vult
`accountId` in met het primaire account van de capability van de methode. Zie
[Account-ID's](./features/method-calls.md#account-id-s).

::: code-group

```js [jmap-jam]
const accountId = await jam.getPrimaryAccount();

const [mailboxes] = await jam.api.Mailbox.get({
  accountId,
});
```

```ts [json-meta-client]
const mailboxes = await client.api.Mailbox.get();
```

:::

## Eenvoudige verzoeken

Roep de methode aan op `client.api` in plaats van `request()`.

::: code-group

```js [jmap-jam]
const [emails] = await jam.request([
  "Email/get",
  {
    accountId,
    ids: ["<emailId>"],
    properties: ["subject"],
  },
]);
```

```ts [json-meta-client]
const emails = await client.api.Email.get({
  ids: ["<emailId>"],
  properties: ["subject"],
});
```

:::

## Meerdere aanroepen in één verzoek

Aanroepen die je samen doet, worden in één verzoek gebundeld, dus
`requestMany()` is niet nodig. `resultRef()` vervangt `$ref()`. Zie
[Batching](./advanced/batching.md).

::: code-group

```js [jmap-jam]
const [{ emails }] = await jam.requestMany((t) => {
  const emailIds = t.Email.query({
    accountId,
    filter: { inMailbox: "<inboxId>" },
    limit: 10,
  });

  const emails = t.Email.get({
    accountId,
    ids: emailIds.$ref("/ids"),
    properties: ["subject"],
  });

  return { emailIds, emails };
});
```

```ts [json-meta-client] {7}
const emailIds = client.api.Email.query({
  filter: { inMailbox: "<inboxId>" },
  limit: 10,
});

const recentEmails = await client.api.Email.get({
  ids: emailIds.resultRef("/ids"),
  properties: ["subject"],
});
```

:::

Wil je op meerdere resultaten wachten, gebruik dan `Promise.all`:

::: code-group

```js [jmap-jam]
const [{ inboxes, identities }] = await jam.requestMany(
  (t) => ({
    inboxes: t.Mailbox.query({
      accountId,
      filter: { role: "inbox" },
    }),
    identities: t.Identity.get({ accountId }),
  }),
);
```

```ts [json-meta-client]
const [inboxes, identities] = await Promise.all([
  client.api.Mailbox.query({ filter: { role: "inbox" } }),
  client.api.Identity.get(),
]);
```

:::

## ID's van methodeaanroepen

De client genereert de ID's van methodeaanroepen. Geef `id` mee om er zelf een
te kiezen.

::: code-group

```js [jmap-jam]
const [{ probe }] = await jam.requestMany((t) => ({
  probe: t.Core.echo({ hello: "world" }),
}));
```

```ts [json-meta-client] {3}
const probe = await client.api.Core.echo(
  { hello: "world" },
  { id: "probe" },
);
```

:::

## Aanmaakverwijzingen

`createdRef()` vervangt met de hand geschreven strings als `"#id"`, en
controleert de ID tegen de sleutels van `create`. Doe de aanroepen die hem
gebruiken in dezelfde batch. Zie
[Aanmaakverwijzingen](./features/method-calls.md#aanmaakverwijzingen).

::: code-group

```js [jmap-jam]
await jam.requestMany((t) => ({
  draft: t.Email.set({
    accountId,
    create: {
      hello: {
        mailboxIds: { [draftsId]: true },
        subject: "Hello",
      },
    },
  }),
  send: t.EmailSubmission.set({
    accountId,
    create: {
      send: { emailId: "#hello", identityId },
    },
  }),
}));
```

```ts [json-meta-client] {13}
const draftsId = "<draftsId>";
const identityId = "<identityId>";

const draft = client.api.Email.set({
  create: {
    hello: { mailboxIds: { [draftsId]: true }, subject: "Hello" },
  },
});

void client.api.EmailSubmission.set({
  create: {
    send: {
      emailId: draft.createdRef("hello"),
      identityId,
    },
  },
});
```

:::

## Updates

Net als in JMAP vervangt een gewoon object in `update` de hele eigenschap. Wil
je alleen enkele sleutels wijzigen, verpak ze dan in `patch()`. De client bouwt
de JSON Pointer-paden en escapet ze. Zie
[Updates met patches](./features/method-calls.md#updates-met-patches).

::: code-group

```js [jmap-jam]
await jam.api.Email.set({
  accountId,
  update: {
    [emailId]: {
      [`mailboxIds/${archiveId}`]: true,
      [`mailboxIds/${inboxId}`]: null,
      "keywords/$seen": true,
    },
  },
});
```

```ts [json-meta-client] {1,10-14}
import { patch } from "json-meta-client";

const emailId = "<emailId>";
const archiveId = "<archiveId>";
const inboxId = "<inboxId>";

await client.api.Email.set({
  update: {
    [emailId]: {
      mailboxIds: patch({
        [archiveId]: true,
        [inboxId]: null,
      }),
      keywords: patch({ $seen: true }),
    },
  },
});
```

:::

Met de hand geschreven paden zijn nu getypeerd. Een pad dat uit een variabele
is opgebouwd, heeft het type `string`, dus bouw het met `patchMap()`:

::: code-group

```js [jmap-jam]
await jam.api.Email.set({
  accountId,
  update: {
    [emailId]: { [`mailboxIds/${archiveId}`]: true },
  },
});
```

```ts [json-meta-client] {1,5}
import { patchMap } from "json-meta-client";

await client.api.Email.set({
  update: {
    [emailId]: patchMap("mailboxIds", { [archiveId]: true }),
  },
});
```

:::

## Opties voor verzoeken

Opties gelden voor de hele client, via [hooks](./advanced/hooks.md):

- `beforeFetch` vervangt `fetchInit`.
- `beforeJmapRequest` kan `createdIds` toevoegen.
- Voor `using` noem je de URN in de
  [`dependsOn`](./advanced/extending.md#afhangen-van-andere-urn-s) van een
  capability.

::: code-group

```js [jmap-jam]
await jam.api.Mailbox.get(
  { accountId },
  {
    fetchInit: { headers: { "X-Trace": "<traceId>" } },
    createdIds: {},
  },
);
```

```ts [json-meta-client] {5-15}
new JsonMetaClient({
  sessionUrl: "https://jmap.example.com/.well-known/jmap",
  auth: "<token>",
  capabilities: ["mail"],
  hooks: {
    beforeFetch: [
      ({ httpRequest }) => {
        httpRequest.headers.set("X-Trace", "<traceId>");
        return httpRequest;
      },
    ],
    beforeJmapRequest: [
      ({ jmapRequest }) => ({ ...jmapRequest, createdIds: {} }),
    ],
  },
});
```

:::

## Metadata van antwoorden

Lees wat in `meta` stond in de hooks `afterJmapResponse` en `afterFetch`.

::: code-group

```js [jmap-jam]
const [, meta] = await jam.api.Mailbox.get({ accountId });

console.log(meta.sessionState, meta.createdIds);
console.log(meta.response.status);
```

```ts [json-meta-client] {5-21}
new JsonMetaClient({
  sessionUrl: "https://jmap.example.com/.well-known/jmap",
  auth: "<token>",
  capabilities: ["mail"],
  hooks: {
    afterJmapResponse: [
      ({ jmapResponse }) => {
        console.log(
          jmapResponse.sessionState,
          jmapResponse.createdIds,
        );
        return jmapResponse;
      },
    ],
    afterFetch: [
      ({ httpResponse }) => {
        console.log(httpResponse.status);
        return httpResponse;
      },
    ],
  },
});
```

:::

## Fouten

De client gooit subklassen van `Error` in plaats van losse probleemdetails.
Alleen de mislukte aanroep wordt afgewezen, en de rest van de batch wordt
vervuld. Zie [Fouten](./reference/errors.md).

::: code-group

```js [jmap-jam]
try {
  await jam.api.Email.query({ accountId, sort });
} catch (error) {
  if (JamClient.isProblemDetails(error)) {
    console.error(error.type);
  }
}
```

```ts [json-meta-client] {1,8-12}
import { isHttpError, isJmapError } from "json-meta-client";

try {
  await client.api.Email.query({
    sort: [{ property: "size", isAscending: false }],
  });
} catch (error) {
  if (isJmapError(error)) {
    console.error(error.type);
  } else if (isHttpError(error)) {
    console.error(error.status);
  }
}
```

:::

## Sessie

De client laadt de sessie bij het eerste gebruik en slaat hem op in de cache.
`refreshSession()` vervangt `JamClient.loadSession()` en werkt de cache bij.

::: code-group

```js [jmap-jam]
const session = await jam.session;
const accountId = await jam.getPrimaryAccount();

const fresh = await JamClient.loadSession(
  sessionUrl,
  authHeader,
);
```

```ts [json-meta-client] {2-3,5}
const session = await client.session;
const mailAccountId =
  session.primaryAccounts["urn:ietf:params:jmap:mail"]!;

const fresh = await client.refreshSession();
```

:::

## Blobs

Blob-overdrachten staan op `client.blob`, en hebben nog steeds `accountId`
nodig. `type` en `name` vervangen `mimeType` en `fileName`. Zie
[Blobs](./features/blobs.md).

::: code-group

```js [jmap-jam]
const uploaded = await jam.uploadBlob(accountId, file);

const response = await jam.downloadBlob({
  accountId,
  blobId: uploaded.blobId,
  mimeType: "text/plain",
  fileName: "notes.txt",
});
```

```ts [json-meta-client] {3-5,7,10-11}
const file = new Blob(["Hello"], { type: "text/plain" });

const uploaded = await client.blob.upload(file, {
  accountId: mailAccountId,
});

const response = await client.blob.download({
  accountId: mailAccountId,
  blobId: uploaded.blobId,
  type: "text/plain",
  name: "notes.txt",
});
```

:::

## Events

`onStateChange()` vervangt `connectEventSource()`. De handler krijgt één
wijziging per type en account. De client leest de stream met `fetch`, dus
`auth` geldt voor elke verbinding, en hij maakt zelf opnieuw verbinding. Zie
[Events](./features/events.md).

::: code-group

```js [jmap-jam]
const sse = await jam.connectEventSource({
  types: ["Email"],
  ping: 30,
  closeafter: "no",
});

sse.addEventListener("state", (event) => {
  const { changed } = JSON.parse(event.data);
  // { [accountId]: { [type]: state } }
});
```

```ts [json-meta-client] {1,8,12}
const subscription = await client.onStateChange(
  (error, change) => {
    if (error) {
      console.error(error);
      return;
    }

    if (change.entity === "Email") {
      console.log(change.accountId, change.state);
    }
  },
  { pingSeconds: 30 },
);
```

:::

De client abonneert op elk type, dus filter op `change.entity`. Wil je je
afmelden, ruim dan het abonnement op of geef een `signal` mee.

## Types

`json-meta-client/rfc-types` vervangt `jmap-rfc-types`. Sommige namen
verschillen, zoals `ReadableEmail` voor `Email`.

::: code-group

```js [jmap-jam]
import type { Email, Mailbox } from "jmap-rfc-types";
```

```ts [json-meta-client]
import type {
  Mailbox,
  ReadableEmail,
} from "json-meta-client/rfc-types";
```

:::
