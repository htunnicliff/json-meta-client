---
sourceHash: 0e3d2edc67c8c727ff5303029e052c5bf863c64c
---

# Introduction

Merci d'essayer cette bibliothèque ! J'espère qu'elle rendra votre travail
avec JMAP intuitif, simple, et peut-être même un peu amusant.

Ce guide de premiers pas vous accompagne à travers quelques étapes de base
pour installer la bibliothèque, la configurer, puis l'utiliser pour commencer
à travailler avec JMAP.

::: note

Si vous découvrez le JSON Meta Application Protocol (JMAP), pas d'inquiétude.
La bibliothèque est entièrement typée, votre éditeur peut donc vous guider à
travers chaque méthode et ses arguments.

Pour en savoir plus sur les standards sous-jacents, [JMAP.io](https://jmap.io/)
est un excellent point de départ.

:::

## Prérequis

- **Node.js 22 ou plus récent**, ou une version actuelle de Deno, de Bun ou
  d'un navigateur moderne. Le paquet est publié sous forme de modules ES2023
  et s'appuie sur les API globales `fetch`, `AbortController` et `URL`.
- **TypeScript 5.4 ou plus récent**, si vous utilisez TypeScript.

## Installation

Installez la bibliothèque avec un gestionnaire de paquets :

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

Ou importez-la depuis un CDN dans un script de module :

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

## Configuration

Pour commencer, créez un `JsonMetaClient` avec une URL de session, des
identifiants et des capacités :

::: code-group

<<< @/snippets/auth-bearer.ts [Bearer Auth]

<<< @/snippets/auth-basic.ts [Basic Auth]

<<< @/snippets/auth-custom.ts [Authentification personnalisée]

:::

`sessionUrl` est l'adresse où le client récupère la session JMAP, qui décrit
le serveur, ses comptes et ses capacités. De nombreux serveurs la publient à
`/.well-known/jmap`.

`auth` authentifie chaque requête envoyée par le client. Elle accepte un jeton
Bearer, un nom d'utilisateur et un mot de passe pour l'authentification Basic,
ou une fonction de rappel qui modifie chaque
[`Request`](https://developer.mozilla.org/fr/docs/Web/API/Request) sortante.
Consultez la [référence de `auth`](./reference/api.md#auth) pour en savoir plus.

`capabilities` détermine les entités et les méthodes que votre client peut
utiliser. Les serveurs ne prennent pas tous en charge les mêmes, listez donc
celles dont votre application a besoin. Consultez le
[guide des capacités](./features/capabilities.md) pour en savoir plus.

Pour ces options et les autres, consultez [`Config`](./reference/api.md#config)
dans la référence de l'API.

## Utilisation

Une fois le client configuré, vous pouvez appeler des méthodes sur `client.api` :

```ts
await client.api.Mailbox.query({
  filter: { role: "inbox" },
});
```

Cet appel envoie la requête JMAP suivante :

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
Le client renseigne `accountId` pour vous, généralement avec le compte
principal du serveur pour la capacité à laquelle appartient la méthode.
Consultez [Identifiants de compte](./features/method-calls.md#identifiants-de-compte)
pour les détails.
:::

Pour transmettre le résultat d'un appel de méthode à un autre, utilisez une
[référence de résultat](./features/method-calls.md#references-de-resultat) :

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

Les deux appels partent dans une seule requête JMAP, et le serveur transmet
les identifiants de la recherche à `Email/get` sans aller-retour
supplémentaire :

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

Pour récupérer les nouveaux e-mails dès leur arrivée, abonnez-vous avec
`onStateChange()`. Un changement d'état indique seulement que l'état du serveur
a évolué : conservez donc le dernier état connu et demandez à `Email/changes`
ce qui s'est passé depuis :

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
      console.log("Nouvel e-mail :", subject);
    }
  }
});
```

Vous pouvez aussi téléverser et télécharger des fichiers. Un transfert de blob
précise son compte, lisez donc le compte de messagerie depuis la session :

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
// ou : response.text(), response.arrayBuffer(), response.body
```

## Étapes suivantes

| Je veux...                                       | Lire                                                   |
| ------------------------------------------------ | ------------------------------------------------------ |
| Envoyer des requêtes JMAP                        | [Appels de méthode](./features/method-calls.md)        |
| Choisir des capacités                            | [Capacités](./features/capabilities.md)                |
| Écouter les changements d'état                   | [Événements](./features/events.md)                     |
| Téléverser et télécharger des fichiers           | [Blobs](./features/blobs.md)                           |
| Voir des exemples complets                       | [Exemples](./examples.md)                              |
| Écrire des tests avec cette bibliothèque         | [Tests](./testing.md)                                  |
| Comprendre l'API                                 | [API](./reference/api.md)                              |
| Gérer les échecs                                 | [Erreurs](./reference/errors.md)                       |
| Comprendre le regroupement des appels de méthode | [Regroupement](./advanced/batching.md)                 |
| Intervenir dans le cycle de vie des requêtes     | [Hooks](./advanced/hooks.md)                           |
| Utiliser les WebSockets                          | [Transports](./advanced/transports.md)                 |
| Définir des capacités personnalisées             | [Extensions](./advanced/extending.md)                  |
| Migrer depuis jmap-jam                           | [Migrer depuis jmap-jam](./migrating-from-jmap-jam.md) |
