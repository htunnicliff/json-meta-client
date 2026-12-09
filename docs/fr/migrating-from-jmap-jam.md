---
sourceHash: dee4bf0857d7c7c3ed40c31a26c8c80691388c53
---

# Migrer depuis jmap-jam

json-meta-client succède à
[jmap-jam](https://www.npmjs.com/package/jmap-jam). Ce guide présente chaque
partie de jmap-jam 0.13 à côté de son équivalent dans json-meta-client 1.0.

## Installation

json-meta-client nécessite Node.js 22 ou plus récent, et TypeScript 5.4 ou plus récent.

```sh
npm remove jmap-jam
npm add json-meta-client
```

## Créer un client

Le client est un export nommé. `auth` remplace `bearerToken`, et
`capabilities` liste les entités que le client peut appeler. Listez `"mail"`,
`"submission"` et `"vacationResponse"` pour retrouver le comportement de
jmap-jam.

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

`auth` accepte aussi des identifiants Basic ou une fonction de rappel.
Consultez [`auth`](./reference/api.md#auth) et
[Capacités](./features/capabilities.md).

## Capacités personnalisées

`defineCapability()` remplace `customCapabilities`. Ajoutez `withMethods()`
pour typer les méthodes. Consultez [Extensions](./advanced/extending.md).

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

## Résultats et identifiants de compte

Un appel se résout avec ses données, et non avec un tuple `[data, meta]`. Le
client renseigne `accountId` à partir du compte principal de la capacité de la
méthode. Consultez
[Identifiants de compte](./features/method-calls.md#identifiants-de-compte).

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

## Requêtes simples

Appelez la méthode sur `client.api` au lieu de `request()`.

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

## Plusieurs appels dans une seule requête

Les appels effectués ensemble sont regroupés en une seule requête :
`requestMany()` n'est donc plus nécessaire. `resultRef()` remplace `$ref()`.
Consultez [Regroupement](./advanced/batching.md).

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

Pour attendre plusieurs résultats, utilisez `Promise.all` :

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

## Identifiants d'appel de méthode

Le client génère les identifiants d'appel de méthode. Passez `id` pour en choisir un.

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

## Références de création

`createdRef()` remplace les chaînes `"#id"` écrites à la main, et vérifie
l'identifiant par rapport aux clés de `create`. Effectuez les appels qui
l'utilisent dans le même lot. Consultez
[Références de création](./features/method-calls.md#references-de-creation).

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

## Mises à jour

Comme dans JMAP, un objet simple dans `update` remplace la propriété entière.
Pour ne modifier que certaines clés, enveloppez-les dans `patch()`. Le client
construit et échappe les chemins JSON Pointer. Consultez
[Mises à jour par patch](./features/method-calls.md#mises-a-jour-par-patch).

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

Les chemins écrits à la main sont désormais typés. Un chemin construit à
partir d'une variable est typé comme `string` : construisez-le donc avec
`patchMap()` :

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

## Options de requête

Les options s'appliquent au client entier, par l'intermédiaire des [hooks](./advanced/hooks.md) :

- `beforeFetch` remplace `fetchInit`.
- `beforeJmapRequest` peut ajouter `createdIds`.
- Pour `using`, listez l'URN dans le
  [`dependsOn`](./advanced/extending.md#dependre-d-autres-urn) d'une capacité.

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

## Métadonnées de réponse

Lisez ce que contenait `meta` dans les hooks `afterJmapResponse` et `afterFetch`.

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

## Erreurs

Le client lève des sous-classes d'`Error` au lieu de simples « problem
details ». Seul l'appel qui a échoué est rejeté, et le reste de son lot est
résolu. Consultez [Erreurs](./reference/errors.md).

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

## Session

Le client charge la session à la première utilisation et la met en cache.
`refreshSession()` remplace `JamClient.loadSession()` et met à jour le cache.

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

Les transferts de blobs se trouvent sur `client.blob` et exigent toujours
`accountId`. `type` et `name` remplacent `mimeType` et `fileName`. Consultez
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

## Événements

`onStateChange()` remplace `connectEventSource()`. Le gestionnaire reçoit un
changement par type et par compte. Le client lit le flux avec `fetch` : `auth`
s'applique donc à chaque connexion, et le client se reconnecte de lui-même.
Consultez [Événements](./features/events.md).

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

Le client s'abonne à tous les types : filtrez donc sur `change.entity`. Pour
vous désabonner, libérez l'abonnement ou passez un `signal`.

## Types

`json-meta-client/rfc-types` remplace `jmap-rfc-types`. Certains noms
diffèrent, comme `ReadableEmail` pour `Email`.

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
