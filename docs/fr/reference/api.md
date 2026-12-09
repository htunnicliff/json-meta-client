---
sourceHash: bbc96b3facc967a1ce767a561857b3e3381f4aac
outline: [2, 3]
---

# API

## `new JsonMetaClient()`

<!--@include: ../../snippets/full-client.md -->

- Paramètres : [`Config`](#config)
- Renvoie : `JsonMetaClient`

## `Config`

### `sessionUrl`

Une `string` ou une instance d'`URL` désignant le point de terminaison de
session d'un serveur JMAP.

```ts {2}
new JsonMetaClient({
  sessionUrl: "https://<something>/.well-known/jmap",
  auth: "<token>",
  capabilities: ["mail"],
});
```

### `auth`

Pour l'authentification par **jeton Bearer** : une `string` contenant un jeton
Bearer.

```ts {3}
new JsonMetaClient({
  sessionUrl: "https://<something>/.well-known/jmap",
  auth: "<token>",
  capabilities: ["mail"],
});
```

Pour l'authentification **Basic** : un objet doté des propriétés `username` et
`password`.

```ts {3-6}
new JsonMetaClient({
  sessionUrl: "https://<something>/.well-known/jmap",
  auth: {
    username: "<username>",
    password: "<password>",
  },
  capabilities: ["mail"],
});
```

Pour les autres stratégies d'authentification : une fonction qui modifie
chaque requête sortante.

```ts {3-5}
new JsonMetaClient({
  sessionUrl: "https://<something>/.well-known/jmap",
  auth: async ({ request }) => {
    request.headers.set("X-Custom", "<custom-value>");
  },
  capabilities: ["mail"],
});
```

### `capabilities`

Un tableau des capacités JMAP qu'utilise ce client.

Chaque capacité déclare des entités et leurs méthodes. Lister une capacité ici
rend ces méthodes disponibles sur `client.api`, avec leurs types.

```ts {4-9}
new JsonMetaClient({
  sessionUrl: "https://<something>/.well-known/jmap",
  auth: "<token>",
  capabilities: [
    "mail",
    "submission",
    "vacationResponse",
    "sieve",
  ],
});
```

Pour savoir quelles capacités sont prises en charge d'emblée, consultez la
[liste des capacités intégrées](./capabilities.md#integrees).

### `generateMethodCallId` (facultatif)

Utilisez une fonction synchrone pour générer les identifiants d'appel de
méthode de ce client, y compris pour les appels effectués via
`client.isolated()`. Elle reçoit le nom de la méthode JMAP, comme
`Email/query`, et doit renvoyer une chaîne. Les identifiants doivent être
uniques au sein d'une requête. Un appel de méthode doté d'un `{ id }` explicite
ne passe pas par le générateur.

Sans cette option, le client utilise le nom de la méthode suivi de `::` et de
huit chiffres hexadécimaux aléatoires.

```ts
let nextId = 0;

new JsonMetaClient({
  sessionUrl: "https://<something>/.well-known/jmap",
  auth: "<token>",
  capabilities: ["mail"],
  generateMethodCallId: () => `call-${++nextId}`,
});
```

### `transport` (facultatif)

Une fabrique de transport qui crée le transport du client, lequel achemine les
requêtes JMAP et, éventuellement, les changements d'état. Vaut
`httpTransport()` par défaut, ce qui est le choix recommandé.
`webSocketTransport()` utilise à la place le sous-protocole WebSocket de JMAP,
au prix d'une connexion plus complexe à gérer. Pour en savoir plus, consultez
le [guide des transports](../advanced/transports.md#choisir-un-transport).

```ts {7}
import { webSocketTransport } from "json-meta-client";

new JsonMetaClient({
  sessionUrl: "https://<something>/.well-known/jmap",
  auth: "<token>",
  capabilities: ["mail"],
  transport: webSocketTransport({ idleSeconds: 30 }),
});
```

### `onWarning` (facultatif)

Une fonction qui reçoit les problèmes que le client peut contourner, sous la
forme d'une [`JsonMetaError`](./errors.md#jsonmetaerror). Aujourd'hui, le seul
avertissement est une [`ConfigurationError`](./errors.md#configurationerror)
listant les capacités configurées que le serveur n'annonce pas (consultez
[Vérifier la prise en charge par le serveur](../features/capabilities.md#verifier-la-prise-en-charge-par-le-serveur)).
Vaut `console.warn` par défaut. Utilisez-la pour envoyer les avertissements
vers votre propre journal, ou passez une fonction qui ne fait rien pour les
faire taire.

```ts {5-7}
new JsonMetaClient({
  sessionUrl: "https://<something>/.well-known/jmap",
  auth: "<token>",
  capabilities: ["mail"],
  onWarning: (warning) => {
    console.info("json-meta-client:", warning.message);
  },
});
```

### `hooks` (facultatif)

Pour en savoir plus sur le fonctionnement des hooks, consultez le
[guide des hooks](../advanced/hooks.md).

Chaque option de hook accepte un _tableau_ d'une ou plusieurs fonctions qui
s'exécutent successivement.

Les hooks JMAP reçoivent `jmapRequest` et, pour `afterJmapResponse`,
`jmapResponse`. Ce sont des enveloppes JMAP. Les hooks fetch et event source
reçoivent `httpRequest` et, pour les hooks « after », `httpResponse`. Ce sont
des instances de `Request` et de `Response` Fetch.

#### `hooks.beforeFetch`

S'exécute pour chaque requête fetch (p. ex. session, JMAP, blob).

Utilisez ce hook pour modifier une [`Request`](https://developer.mozilla.org/fr/docs/Web/API/Request)
fetch avant son envoi.

<<< ../../../src/types.ts#hook-before-fetch

#### `hooks.afterFetch`

S'exécute pour chaque requête fetch (p. ex. session, JMAP, blob).

Utilisez ce hook pour modifier une [`Response`](https://developer.mozilla.org/fr/docs/Web/API/Response)
fetch après sa réception.

<<< ../../../src/types.ts#hook-after-fetch

#### `hooks.beforeJmapRequest`

Utilisez ce hook pour modifier un objet [`JmapRequest`](./types.md#jmaprequest).

<<< ../../../src/types.ts#hook-before-jmap-request

#### `hooks.afterJmapResponse`

Utilisez ce hook pour modifier un objet [`JmapResponse`](./types.md#jmapresponse).

<<< ../../../src/types.ts#hook-after-jmap-response

#### `hooks.beforeEventSourceConnect`

Utilisez ce hook pour modifier, avant son envoi, la
[`Request`](https://developer.mozilla.org/fr/docs/Web/API/Request) fetch
utilisée pour connecter une source d'événements. Il a la même signature que
[`hooks.beforeFetch`](#hooks-beforefetch).

<<< ../../../src/types.ts#hook-before-event-source-connect

#### `hooks.afterEventSourceConnect`

Utilisez ce hook pour observer la
[`Response`](https://developer.mozilla.org/fr/docs/Web/API/Response) fetch
reçue lorsqu'une source d'événements se connecte, par exemple pour lire ses
en-têtes. Le hook ne peut pas remplacer la réponse, et il doit laisser le corps
non lu pour que le client puisse en lire les événements en flux.

<<< ../../../src/types.ts#hook-after-event-source-connect

## `.api`

L'API typée pour les appels de méthode JMAP. Chaque méthode JMAP
`Entity/method` est une fonction accessible via `client.api.Entity.method` :

| JMAP                    | Utilisation                              |
| ----------------------- | ---------------------------------------- |
| `Email/query`           | `client.api.Email.query(args)`           |
| `Mailbox/get`           | `client.api.Mailbox.get(args)`           |
| `Identity/queryChanges` | `client.api.Identity.queryChanges(args)` |

Une méthode sans argument obligatoire, une fois `accountId` renseigné par le
client, peut être appelée sans arguments, comme `client.api.Mailbox.get()`.

`.api` est un [`Proxy`](https://developer.mozilla.org/fr/docs/Web/JavaScript/Reference/Global_Objects/Proxy)
qui enregistre l'entité, la méthode et les arguments de chaque appel.
Consultez le [guide des appels de méthode](../features/method-calls.md).

## `.session`

Un accesseur qui renvoie une promesse du [`ClientSession`](./types.md#types-du-client).
La première lecture récupère la session depuis `sessionUrl` ; les lectures
suivantes renvoient la même promesse en cache, sans effectuer de requête.

**Renvoie** une promesse du `ClientSession`. Elle est rejetée avec une
[erreur](./errors.md) lorsque la session ne peut pas être récupérée.

```ts
const session = await client.session;

console.log(session.username, session.apiUrl);
```

Le cache conserve la promesse, et pas seulement un résultat réussi : lorsque la
première récupération échoue, chaque lecture de `.session`, et chaque appel de
méthode qui a besoin de la session, est rejeté avec la même erreur jusqu'à ce
que [`refreshSession()`](#refreshsession) soit appelée.

Lorsqu'une session se charge pour la première fois, le client compare les
capacités configurées avec les URN qu'annonce le serveur dans `capabilities` et
dans les `accountCapabilities` de chaque compte. Une URN configurée qui ne
figure dans aucun de ces emplacements est transmise à
[`onWarning`](#onwarning-facultatif) sous la forme d'une
[`ConfigurationError`](./errors.md#configurationerror), qui est par défaut
journalisée avec `console.warn`. La session se résout tout de même. Consultez
[Vérifier la prise en charge par le serveur](../features/capabilities.md#verifier-la-prise-en-charge-par-le-serveur).

## `.refreshSession()`

Récupère de nouveau la session et remplace la promesse en cache, de sorte que
les lectures ultérieures de [`.session`](#session) et les lots suivants
utilisent la nouvelle session.

**Renvoie** une promesse du nouveau `ClientSession`. Elle est rejetée avec une
[erreur](./errors.md) lorsque la session ne peut pas être récupérée.

```ts
const refreshed = await client.refreshSession();

console.log(refreshed.state);
```

Appelez-la lorsque le serveur signale un nouvel état de session, par exemple
lorsque le `sessionState` d'une réponse de méthode diffère du `state` de la
session en cache. La méthode est liée au client : elle peut donc être passée
comme fonction de rappel.

## `.blob.upload()` / `.blob.download()`

Transfèrent des données binaires via l'`uploadUrl` et la `downloadUrl` de la
session. Contrairement aux appels de méthode, toutes deux exigent un
`accountId` explicite. Consultez le [guide des blobs](../features/blobs.md).

### `.blob.upload()`

| Paramètre          | Type       | Description                              |
| ------------------ | ---------- | ---------------------------------------- |
| `body`             | `BodyInit` | Les données à téléverser                 |
| `params.accountId` | `string`   | Le compte vers lequel téléverser le blob |

**Renvoie** une promesse du résultat de téléversement du serveur :
`accountId`, `blobId`, `type` et `size`. Elle est rejetée avec une
[erreur](./errors.md) lorsque le téléversement échoue.

Le corps est envoyé comme corps de requête d'un `POST`. Un corps `Blob` ou
`File` envoie son propre `type` comme `Content-Type`.

```ts
const accountId = (await client.session).primaryAccounts[
  "urn:ietf:params:jmap:mail"
]!;

const uploaded = await client.blob.upload(
  new Blob(["Bonjour, tout le monde !"], {
    type: "text/plain",
  }),
  { accountId },
);

console.log(uploaded.blobId, uploaded.size);
```

### `.blob.download()`

| Paramètre          | Type     | Description                                    |
| ------------------ | -------- | ---------------------------------------------- |
| `params.accountId` | `string` | Le compte qui contient le blob                 |
| `params.blobId`    | `string` | Le blob à télécharger                          |
| `params.type`      | `string` | Le `Content-Type` à demander au serveur        |
| `params.name`      | `string` | Le nom de fichier que le serveur doit proposer |

**Renvoie** une promesse de la `Response` Fetch, dont le corps n'a pas été lu.
Elle est rejetée avec une [erreur](./errors.md) lorsque le téléchargement
échoue.

Chaque paramètre renseigne la variable correspondante de la `downloadUrl` de la
session.

```ts
const download = await client.blob.download({
  accountId,
  blobId: uploaded.blobId,
  type: "text/plain",
  name: "hello.txt",
});

console.log(await download.text());
```

## `.onStateChange()`

S'abonne aux changements d'état et appelle un gestionnaire pour chaque type
d'entité modifié dans chaque compte. Les changements arrivent par push
WebSocket lorsque le client utilise [`webSocketTransport()`](#websockettransport)
et que le serveur le prend en charge, et par le flux d'événements du serveur
dans les autres cas. Les gestionnaires partagent les connexions : un seul
abonnement push WebSocket, ou un flux d'événements par valeur distincte de
`pingSeconds`. Consultez le [guide des événements](../features/events.md).

| Paramètre             | Type                   | Description                                                                |
| --------------------- | ---------------------- | -------------------------------------------------------------------------- |
| `handler`             | `OnStateChangeHandler` | Appelé avec chaque changement, ou avec une erreur                          |
| `options.signal`      | `AbortSignal`          | Facultatif. Met fin à cet abonnement lorsqu'il est déclenché               |
| `options.pingSeconds` | `number`               | Facultatif. Fréquence des pings du flux d'événements. Vaut `30` par défaut |

**Renvoie** une promesse d'un `Disposable`. Le libérer met fin à l'abonnement,
et la connexion se ferme lorsqu'il ne reste plus aucun gestionnaire. Elle est
rejetée avec une [erreur](./errors.md) lorsque l'abonnement ne peut pas
démarrer.

Le gestionnaire reçoit `(null, change)` pour chaque changement, où `change` est
un [`StateChangePayload`](./types.md#types-d-evenements), ou
`(error, undefined)` lorsque la connexion échoue ou qu'un message ne peut pas
être lu. Les erreurs sont toujours des
[`StateChangeError`](./errors.md#statechangeerror) et ne ferment pas
l'abonnement ; la connexion se relance d'elle-même.

```ts
using subscription = await client.onStateChange(
  (error, change) => {
    if (error) {
      console.error(error);
      return;
    }
    console.log(
      change.entity,
      change.accountId,
      change.state,
    );
  },
);
```

Le client s'abonne à tous les types et garde le flux d'événements ouvert après
chaque changement (`closeafter=no`). Sur les environnements d'exécution sans
`Symbol.dispose`, la méthode de l'objet renvoyé s'appelle `disconnect`.

## `.cancelBatch()`

Rejette chaque appel de méthode en attente dans le lot actuel du client avec
une [`CancellationError`](./errors.md#cancellationerror), et abandonne le lot,
qui n'est jamais envoyé.

**Ne renvoie** rien.

```ts
const cancelled = client.api.Mailbox.get({ ids: null });
client.cancelBatch();

await cancelled.catch((error: unknown) =>
  console.log(error),
);
```

Un lot déjà envoyé n'est pas affecté, pas plus que les lots effectués via
[`.isolated()`](#isolated), qui ont leur propre fonction `cancel`. La méthode
est liée au client. Consultez [Annuler](../advanced/batching.md#annuler).

## `.isolated()`

Exécute une fonction de rappel avec sa propre `api`, dont les appels de méthode
sont regroupés à part de `client.api` et de toute autre `api` isolée.
Utilisez-la pour garder un groupe d'appels dans une requête JMAP qui lui est
propre.

| Paramètre | Type                 | Description                                                       |
| --------- | -------------------- | ----------------------------------------------------------------- |
| `fn`      | `(api, cancel) => R` | Appelée immédiatement avec l'`api` isolée et sa fonction `cancel` |

**Renvoie** ce que renvoie `fn`, sans modification : la promesse d'une fonction
de rappel asynchrone est donc renvoyée telle quelle. Une erreur levée par `fn`
se propage.

```ts
const isolatedMailboxes = client.isolated((api) =>
  api.Mailbox.get({ ids: null }),
);

void client.api.Identity.get({ ids: null });

console.log((await isolatedMailboxes).list.length);
```

Ici, les deux appels sont envoyés dans des requêtes JMAP distinctes. `cancel`
fonctionne comme [`.cancelBatch()`](#cancelbatch), pour le lot isolé
uniquement. Les références de résultat ne peuvent désigner que des appels du
même lot : un appel effectué sur une `api` isolée ne peut donc pas référencer
un appel effectué sur `client.api`. Consultez
[Files d'attente isolées](../advanced/batching.md#files-d-attente-isolees).

## `[Symbol.dispose]()`

Libère les connexions du client. Les requêtes JMAP, transferts de blobs et
requêtes de session en cours sont rejetés avec `CancellationError`, chaque
abonnement `onStateChange` prend fin, et le transport est libéré. Les appels de
méthode, transferts de blobs, actualisations de session et abonnements
ultérieurs sont rejetés avec `CancellationError`. Sur un environnement
d'exécution sans `Symbol.dispose`, cette méthode s'appelle `disconnect`.

## `httpTransport()`

La fabrique de transport par défaut : envoie chaque requête JMAP sous la forme
d'un `POST` HTTP vers l'`apiUrl` de la session.

## `webSocketTransport()`

Une fabrique de transport pour le sous-protocole WebSocket de JMAP (RFC 8887).

::: tip
Préférez le [`httpTransport()`](#httptransport) par défaut, sauf si vous avez
besoin du transport WebSocket. Consultez
[Choisir un transport](../advanced/transports.md#choisir-un-transport).
:::

<<< ../../../src/transports/websocket/types.ts#websocket-transport-options

<<< ../../../src/transports/websocket/types.ts#websocket-like

## Appels de méthode en attente

Chaque méthode de `client.api`, comme `client.api.Email.get(args)`, renvoie un
appel de méthode en attente : une promesse des arguments de réponse de la
méthode, dotée de membres supplémentaires permettant de référencer l'appel
avant son règlement.

| Paramètre    | Type     | Description                                                                                                                    |
| ------------ | -------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `args`       | `object` | Les arguments de la méthode, typés d'après sa capacité                                                                         |
| `options.id` | `string` | Facultatif. L'identifiant d'appel de méthode, utilisé à la place de [`generateMethodCallId`](#generatemethodcallid-facultatif) |

**Renvoie** un appel de méthode en attente. Il se résout avec les arguments de
réponse de la méthode, et il est rejeté avec une [`JmapError`](./errors.md#jmaperror)
lorsque le serveur renvoie une erreur pour l'appel, ou avec une autre
[erreur](./errors.md) lorsque l'appel ou son lot échoue.

| Membre               | Type           | Description                                                                                                                                           |
| -------------------- | -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `resultRef(pointer)` | `Ref`          | Une référence de résultat vers un chemin de la réponse de cet appel                                                                                   |
| `createdRef(id)`     | `` `#${id}` `` | Appels `/set` uniquement. Une référence vers un objet que crée cet appel                                                                              |
| `$id`                | `string`       | L'identifiant d'appel de méthode                                                                                                                      |
| `$args`              | `object`       | Les arguments tels qu'envoyés : les noms des références de résultat portent leur préfixe `#`, et l'`accountId` par défaut est ajouté à l'envoi du lot |
| `$method`            | `string`       | Le nom de la méthode JMAP, comme `Email/get`                                                                                                          |

### `resultRef()`

Crée une référence de résultat RFC 8620 vers le JSON Pointer `pointer` dans la
réponse de cet appel. Passez-la comme argument entier, de premier niveau, d'un
appel ultérieur du même lot ; le client envoie cet argument avec un préfixe
`#`, et le serveur substitue la valeur. Les pointeurs sont vérifiés par le
typage par rapport à la réponse, et `*` parcourt chaque élément d'un tableau.

```ts
const mailboxQuery = client.api.Mailbox.query({
  filter: { role: "inbox" },
});

const mailboxes = await client.api.Mailbox.get({
  ids: mailboxQuery.resultRef("/ids"),
});

console.log(mailboxes.list[0]!.name);
```

Un appel dont les références enfreignent les règles de la RFC est rejeté avec
une [`ResultReferenceError`](./errors.md#resultreferenceerror) sans être
envoyé. Consultez
[Références de résultat](../features/method-calls.md#references-de-resultat).

### `createdRef()`

Renvoie `` `#${id}` ``, la référence qu'utilise la RFC 8620 pour un objet créé
par un appel `/set`, où `id` est une clé de l'argument `create` de l'appel.
Utilisez-la partout où un appel ultérieur du même lot attend l'identifiant de
cet objet.

```ts
const createMailbox = client.api.Mailbox.set({
  create: { archive: { name: "Archive" } },
});

void client.api.Email.query({
  filter: {
    inMailbox: createMailbox.createdRef("archive"),
  },
});
```

Elle lève une [`CreationReferenceError`](./errors.md#creationreferenceerror)
de manière synchrone lorsque `create` ne contient pas cette clé, ou lorsque le
lot de l'appel a déjà été envoyé. Consultez
[Références de création](../features/method-calls.md#references-de-creation).

### `$id`, `$args` et `$method`

Les détails de l'appel, en lecture seule, disponibles dès qu'il est effectué.
`$id` correspond au troisième élément de l'invocation de l'appel dans la
requête JMAP, ce qui est utile pour associer les requêtes dans les tests et les
hooks. Consultez
[Métadonnées d'appel](../features/method-calls.md#metadonnees-d-appel).

```ts
const identities = client.api.Identity.get({ ids: null });

console.log(identities.$method, identities.$id);
```

## `defineCapability()`

Définit une capacité pour des entités et des méthodes que la bibliothèque
n'intègre pas. Passez le résultat dans [`capabilities`](#capabilities).
Consultez le [guide des extensions](../advanced/extending.md).

**Renvoie** un objet doté d'une méthode `withMethods()`, qui renvoie la
[`Capability`](./types.md#types-de-capacite). `withMethods()` ne prend aucun
argument, seulement des arguments de type : les contrats de méthode, puis,
facultativement, les détails de compte et de session.

| Option           | Type                                 | Description                                                                                               |
| ---------------- | ------------------------------------ | --------------------------------------------------------------------------------------------------------- |
| `urn`            | `string`                             | L'URN de la capacité, envoyée dans `using`                                                                |
| `entities`       | `string[]`                           | Les entités dont la capacité déclare les méthodes                                                         |
| `dependsOn`      | `string[]` (facultatif)              | D'autres URN à envoyer dans `using` avec les appels de la capacité                                        |
| `defaultAccount` | `DefaultAccountSetting` (facultatif) | Les méthodes qui reçoivent un `accountId` par défaut. S'il est omis, toutes utilisent le compte principal |

```ts
import { defineCapability } from "json-meta-client";

const notes = defineCapability({
  urn: "urn:example:notes",
  entities: ["Note"],
}).withMethods<{
  Note: {
    get: {
      input: { accountId: string; ids: string[] | null };
      output: { list: { id: string; text: string }[] };
    };
  };
}>();

const notesClient = new JsonMetaClient({
  sessionUrl: "https://<something>/.well-known/jmap",
  auth: "<token>",
  capabilities: ["mail", notes],
});

const notesResult = await notesClient.api.Note.get({
  ids: null,
});
```

Le client valide chaque capacité à sa construction, et lève une
[`CapabilityConfigurationError`](./errors.md#capabilityconfigurationerror)
pour une capacité mal formée, ou lorsque deux capacités revendiquent la même
méthode avec des réglages `defaultAccount` différents.

## `patch()`

Ne modifie que certaines clés d'un objet dans l'`update` d'un appel `/set`.
Comme dans JMAP, un objet simple à cet endroit constitue la nouvelle valeur
complète de la propriété ; enveloppé dans `patch()`, il ne modifie que les clés
qu'il nomme. Consultez
[Modifier seulement certaines clés](../features/method-calls.md#modifier-seulement-certaines-cles).

```js
{ mailboxIds: patch({ a: true, b: null }) }
// est envoyé sous la forme
{ "mailboxIds/a": true, "mailboxIds/b": null }
```

| Paramètre | Type     | Description                                                                 |
| --------- | -------- | --------------------------------------------------------------------------- |
| `value`   | `object` | Les clés à modifier. `null` supprime une clé, et `patch()` peut s'imbriquer |

**Renvoie** un marqueur que le client aplatit en chemins JSON Pointer avant
l'envoi, en échappant `~` et `/` dans chaque clé en `~0` et `~1`.

## `patchMap()`

Construit les chemins de patch pour certaines entrées d'une table indexée par
identifiant, comme les `mailboxIds` d'un e-mail. Consultez
[Chemins JSON Pointer](../features/method-calls.md#chemins-json-pointer).

```js
patchMap("mailboxIds", { a: true, b: null })
// renvoie
{ "mailboxIds/a": true, "mailboxIds/b": null }
```

| Paramètre | Type                    | Description                                               |
| --------- | ----------------------- | --------------------------------------------------------- |
| `path`    | `string`                | Le chemin de la table, comme `"mailboxIds"`               |
| `entries` | `Record<string, Value>` | La valeur de chaque clé. `null` retire la clé de la table |

**Renvoie** un patch avec un chemin par clé. `~` et `/` dans une clé sont
échappés en `~0` et `~1`, comme l'exige JSON Pointer.

### Vérification des types

`patchMap()` vérifie `path` et les valeurs par rapport au patch dans lequel il
est placé. Dans l'`update` d'un appel `/set`, il s'agit du type de patch de la
méthode : `path` doit donc être une table de cet objet, et chaque valeur doit
être acceptée par la table.

Seul, comme dans une variable sans type, il n'a rien par rapport à quoi
vérifier, et chaque `path` est une erreur de type. Donnez à la variable un type
[`UpdatePatch`](./types.md#types-jmap) :

```ts
import { patchMap } from "json-meta-client";
import type {
  EmailUpdate,
  UpdatePatch,
} from "json-meta-client/rfc-types";

const move: UpdatePatch<EmailUpdate> = patchMap(
  "mailboxIds",
  { "<mailbox-id>": true },
);
```

## Authentification

L'option [`auth`](#auth) accepte une chaîne de jeton Bearer, un nom
d'utilisateur et un mot de passe, ou une fonction de rappel. Le client
l'applique à chaque requête qu'il envoie : découverte de la session, appels de
méthode, téléversements et téléchargements de blobs, et connexions au flux
d'événements, y compris les reconnexions.

| Valeur de `auth`         | Envoie                                                          |
| ------------------------ | --------------------------------------------------------------- |
| `"<token>"`              | `Authorization: Bearer <token>`                                 |
| `{ username, password }` | `Authorization: Basic` avec `username:password` encodé en UTF-8 |
| `AuthCallback`           | Ce que la fonction de rappel définit sur la requête             |

Une `AuthCallback` a ce type :

```ts
type AuthCallback = (args: {
  request: Request;
}) => void | Promise<void>;
```

Elle reçoit la `Request` sortante et la modifie sur place. Le client l'attend
avant d'exécuter les hooks `beforeFetch`. Utilisez-la pour les schémas que les
formes objet ne couvrent pas, comme un en-tête de proxy, ou pour lire un
identifiant frais à chaque requête :

```ts
import { JsonMetaClient } from "json-meta-client";

new JsonMetaClient({
  sessionUrl: "https://jmap.example.com/.well-known/jmap",
  capabilities: ["mail"],
  auth: ({ request }) => {
    request.headers.set("Authorization", "Bearer <token>");
    request.headers.set(
      "X-Proxy-Authorization",
      "<proxy-credential>",
    );
  },
});
```

Si la fonction de rappel lève une exception ou est rejetée, la requête n'est
pas envoyée et son appel est rejeté avec une
[`NetworkError`](./errors.md#networkerror) dont la `cause` est l'erreur de la
fonction de rappel.

Le constructeur valide `auth` et lève une
[`ConfigurationError`](./errors.md#configurationerror) pour un jeton vide ou
composé uniquement d'espaces, un nom d'utilisateur vide, ou un nom
d'utilisateur contenant `:`, que l'authentification Basic ne peut pas encoder.
Les identifiants Basic sont encodés en UTF-8 : les noms d'utilisateur et les
mots de passe non ASCII sont donc envoyés intacts.
