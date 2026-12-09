---
sourceHash: dbca84b104104498c1599f6a429f1d4ab7d748bb
---

# Appels de méthode

## Appeler des méthodes

Chaque méthode JMAP est une fonction de `client.api`. Les noms de l'entité et
de la méthode correspondent directement au nom de la méthode JMAP, ainsi
`client.api.Mailbox.query()` effectue un appel `Mailbox/query` :

```ts
const mailboxes = await client.api.Mailbox.query({
  filter: { role: "inbox" },
});
```

Chaque appel a la même forme :

```
client.api.<Entity>.<method>(args, options?)
```

Les arguments et le résultat sont typés d'après les
[capacités](./capabilities.md) avec lesquelles le client est configuré. Un
client configuré avec `"mail"` connaît les arguments qu'accepte `Email/query`
et la forme de sa réponse, tandis qu'un client sans cette capacité n'a pas de
`client.api.Email` du tout.

Lorsqu'une méthode n'a plus d'argument obligatoire une fois `accountId`
renseigné par le client, comme la plupart des appels `/get` et `/query`, vous
pouvez omettre les arguments :

```ts
const identities = await client.api.Identity.get();
```

Cela revient à passer `{}`. Pour passer des `options` sans arguments, donnez
`undefined` comme arguments.

À l'exécution, `client.api` est un proxy : il ne contient donc pas de liste de
méthodes. Il vérifie en revanche l'entité : un appel sur une entité qu'aucune
capacité configurée ne déclare (ni `core`, toujours active) est rejeté avec
[`UnknownEntityError`](../reference/errors.md) et n'est jamais envoyé. Les noms
de méthode d'une entité connue ne sont pas vérifiés à l'exécution ; le serveur
répond à une méthode inconnue par une erreur `unknownMethod`.

## Identifiants de compte

La plupart des méthodes JMAP prennent un `accountId`. Lorsqu'un appel l'omet,
le client le renseigne à partir de la capacité à laquelle appartient la
méthode, comme `contacts` pour les appels `ContactCard`. Il utilise, dans
l'ordre :

1. Le compte principal de la session pour l'URN de cette capacité,
   `session.primaryAccounts[urn]`.
2. Sinon, le seul compte dont les `accountCapabilities` listent cette URN.

Si aucun compte ne liste l'URN, l'appel est envoyé sans `accountId`, et le
serveur décide comment y répondre.

Si plusieurs comptes la listent et que la session ne désigne aucun compte
principal, le client ne peut pas choisir : seul cet appel est rejeté avec
`ConfigurationError`, dont le message nomme la méthode et l'URN. L'appel est
retiré de la requête, et le reste du lot est tout de même envoyé. Passez
`accountId` pour choisir un compte vous-même.

Un `accountId` que vous passez est toujours conservé, et il peut s'agir d'une
référence de résultat. Les appels d'un même lot peuvent aussi cibler des
comptes différents : les comptes principaux pour le courrier et les contacts,
par exemple, ne sont pas forcément les mêmes. Lorsque le résultat d'un appel
alimente un autre et que les deux doivent utiliser le même compte, passez
`accountId` d'un côté, ou référencez l'`accountId` de l'autre appel :

```ts
const session = await client.session;
const [, sharedAccountId] = Object.keys(session.accounts);

const sharedInbox = client.api.Mailbox.query({
  accountId: sharedAccountId!,
  filter: { role: "inbox" },
});

const sharedMailboxes = await client.api.Mailbox.get({
  // Lire depuis le compte dans lequel la recherche a eu lieu
  accountId: sharedInbox.resultRef("/accountId"),
  ids: sharedInbox.resultRef("/ids"),
});
```

Quelques méthodes n'ont jamais de valeur par défaut :

- `Blob/copy`, car son `accountId` est la destination de la copie et rien dans
  l'appel n'indique de quel compte il devrait s'agir.
- `Core/echo` et les appels `PushSubscription`, qui ne sont rattachés à aucun
  compte.

Une [capacité personnalisée](../advanced/extending.md#compte-par-defaut) choisit
ses valeurs par défaut avec le réglage `defaultAccount`.

Le client choisit le compte au moment où le lot est envoyé, une fois la
session chargée. Jusque-là, les [`$args`](#metadonnees-d-appel) de l'appel
n'ont pas d'`accountId` ; ensuite, ils en ont un, tout comme les requêtes que
voient les [hooks `beforeJmapRequest`](../advanced/hooks.md).

## Obtenir les résultats

Chaque appel de méthode renvoie une promesse de la réponse de la méthode :

```ts
const { ids, total } = await client.api.Email.query({
  filter: { notKeyword: "$seen" },
  calculateTotal: true,
});
```

Les appels effectués dans le même tick sont rassemblés dans un lot et envoyés
ensemble en une seule requête. Pour regrouper plusieurs appels, effectuez-les
tous avant d'en attendre un seul. Consultez [Regroupement](../advanced/batching.md)
pour savoir comment cela fonctionne.

## Sélectionner des propriétés

Les méthodes `/get` acceptent une liste `properties` facultative. Lorsque vous
en passez une, chaque élément de `list` est typé avec ces seules propriétés ;
sinon, il a les propriétés par défaut de la méthode. `id` est toujours inclus,
car les serveurs JMAP le renvoient qu'il soit demandé ou non.

```ts
const recent = client.api.Email.query({ limit: 5 });

const subjects = await client.api.Email.get({
  ids: recent.resultRef("/ids"),
  properties: ["subject", "receivedAt"],
});

for (const email of subjects.list) {
  console.log(email.id, email.subject, email.receivedAt);
  // email.from est une erreur de type : il n'a pas été demandé
}
```

`Email/get` restreint aussi ses parties de corps. Avec `bodyProperties`, les
parties de `bodyStructure`, `textBody`, `htmlBody` et `attachments` sont typées
avec les seules propriétés que vous nommez :

```ts
const withAttachments = await client.api.Email.get({
  ids: recent.resultRef("/ids"),
  properties: ["attachments"],
  bodyProperties: ["blobId", "name", "type", "size"],
});
```

### Propriétés d'en-tête

`Email/get` peut aussi renvoyer n'importe quel champ d'en-tête, analysé sous
l'une des formes que définit la section 4.1.2 de la RFC 8621. Nommez la
propriété `header:{name}:{form}`, et ajoutez `:all` pour obtenir toutes les
occurrences de l'en-tête plutôt que la dernière seulement. Chaque propriété est
typée d'après sa forme :

| Forme                  | Valeur                |
| ---------------------- | --------------------- |
| `asRaw` (aucune forme) | `string`              |
| `asText`               | `string`              |
| `asAddresses`          | `EmailAddress[]`      |
| `asGroupedAddresses`   | `EmailAddressGroup[]` |
| `asMessageIds`         | `string[] \| null`    |
| `asDate`               | `string \| null`      |
| `asURLs`               | `string[] \| null`    |

Un en-tête nommé sans `:all` vaut `null` lorsque l'e-mail ne le contient pas.
Avec `:all`, la valeur est une liste avec une entrée par occurrence, vide
lorsque l'en-tête est absent.

```ts
const headers = await client.api.Email.get({
  ids: recent.resultRef("/ids"),
  properties: [
    "header:List-Unsubscribe:asURLs",
    "header:Received:asText:all",
    "header:X-Spam-Status",
  ],
});

for (const email of headers.list) {
  const unsubscribe: string[] | null =
    email["header:List-Unsubscribe:asURLs"];
  const received: string[] =
    email["header:Received:asText:all"];
  // Sans forme, c'est asRaw
  const spamStatus: string | null =
    email["header:X-Spam-Status"];
  console.log(unsubscribe, received.length, spamStatus);
}
```

`bodyProperties` accepte aussi les propriétés `header:`, typées de la même
façon sur chaque partie du corps. Lors de la création d'un e-mail, une
propriété `header:` prend une valeur de sa forme, jamais `null` :

```ts
await client.api.Email.set({
  create: {
    draft: {
      mailboxIds: { drafts: true },
      subject: "Weekly update",
      "header:List-Id:asText":
        "Team updates <updates.example.com>",
      "header:Keywords:asText:all": ["status", "weekly"],
    },
  },
});
```

`json-meta-client/rfc-types` exporte ces types de valeur sous le nom
`EmailHeaderForms`. `EmailHeaderValue<Property>` donne le type de valeur pour
un nom de propriété.

## Références de résultat

Une référence de résultat transmet une partie du résultat d'un appel aux
arguments d'un autre appel, au sein de la même requête. Le serveur la résout,
le second appel ne nécessite donc aucun aller-retour supplémentaire. Créez-en
une avec `resultRef()` et un
[JSON Pointer](https://www.rfc-editor.org/rfc/rfc6901) vers le résultat de
l'appel source :

```ts
const unread = client.api.Email.query({
  filter: { notKeyword: "$seen" },
  limit: 10,
});

const unreadEmails = await client.api.Email.get({
  ids: unread.resultRef("/ids"),
  properties: ["subject", "from"],
});
```

Dans la requête, la référence remplace la valeur de l'argument, et le nom de
l'argument reçoit le préfixe `#`. Voici les arguments de l'appel `Email/get`
ci-dessus :

```json
{
  "#ids": {
    "name": "Email/query",
    "resultOf": "Email/query::1a2b3c4d",
    "path": "/ids"
  },
  "properties": ["subject", "from"],
  "accountId": "<account-id>"
}
```

`name` est la méthode de l'appel source, `resultOf` son identifiant d'appel de
méthode, et `path` le pointeur. Le serveur remplace la référence par la valeur
qu'elle désigne avant d'exécuter l'appel.

Le pointeur est vérifié par le typage par rapport au résultat de l'appel
source, y compris le joker `*` qui parcourt un tableau, comme dans
`"/list/*/threadId"`. La valeur désignée est vérifiée par rapport au type de
l'argument : un pointeur vers un nombre ne peut donc pas être passé là où une
liste d'identifiants est attendue.

Une référence doit constituer un argument entier, de premier niveau, et l'appel
source doit faire partie du même lot. Un appel qui enfreint une règle est
rejeté avec [`ResultReferenceError`](../reference/errors.md) avant d'être
envoyé.

Un même appel peut être référencé autant de fois que nécessaire. Ici, une seule
recherche alimente à la fois les e-mails et leurs extraits de recherche
surlignés :

```ts
const filter = { text: "invoice" };
const matches = client.api.Email.query({ filter });

const [found, snippets] = await Promise.all([
  client.api.Email.get({
    ids: matches.resultRef("/ids"),
    properties: ["subject"],
  }),
  client.api.SearchSnippet.get({
    filter,
    emailIds: matches.resultRef("/ids"),
  }),
]);
```

## Références de création

Lorsque vous créez des objets avec un appel `/set`, vous donnez à chacun un
identifiant de création : sa clé dans `create`. D'autres appels de la même
requête peuvent désigner un objet avant qu'il n'existe en passant cet
identifiant à `createdRef()`, qui renvoie `"#"` suivi de l'identifiant. Cet
exemple crée un brouillon et l'envoie en une seule requête, à partir de
l'identifiant de la boîte des brouillons :

```ts
const draftsMailboxId = (
  await client.api.Mailbox.query({
    filter: { role: "drafts" },
  })
).ids[0]!;
```

```ts
const identity = (await client.api.Identity.get()).list[0]!;

const draft = client.api.Email.set({
  create: {
    hello: {
      keywords: { $draft: true },
      mailboxIds: { [draftsMailboxId]: true },
      from: [
        { name: identity.name, email: identity.email },
      ],
      to: [{ name: null, email: "someone@example.com" }],
      subject: "Hello",
    },
  },
});

void client.api.EmailSubmission.set({
  create: {
    send: {
      // L'identifiant de l'e-mail que crée `draft`
      emailId: draft.createdRef("hello"),
      identityId: identity.id,
    },
  },
});
```

`createdRef()` n'existe que sur les appels `/set`. L'identifiant de création
est vérifié par rapport aux clés de `create`, à la fois dans les types et à
l'exécution. Le serveur ne connaît un identifiant de création que pendant le
traitement de la requête qui le crée : l'appel qui utilise la référence doit
donc faire partie du même lot.

Appelez `createdRef()` avant d'attendre l'appel `/set`, et effectuez les appels
qui l'utilisent avant d'attendre quoi que ce soit d'autre. L'exemple
[Envoyer un e-mail](../examples.md#envoyer-un-e-mail) rassemble tout cela.

La RFC 8620 partage un seul ensemble d'identifiants de création entre tous les
appels d'une requête, quel que soit leur type. Le regroupement peut placer du
code sans rapport dans la même requête : choisissez donc des identifiants de
création qui n'entreront pas en collision, par exemple avec un préfixe propre à
chaque fonctionnalité.

Une référence de création n'est résolue que là où la RFC, ou l'extension qui
définit une méthode, le prévoit : par exemple dans les objets de `create` et
`update` d'un appel `/set`, ou dans `onSuccessUpdateEmail` de
`EmailSubmission/set`. Ailleurs, comme dans les `ids` d'un appel `/get`, sa
résolution dépend du serveur. Une référence de résultat vers
`/created/<id>/id` de l'appel `/set` fonctionne partout où une référence de
résultat fonctionne.

Le client lève une exception, ou rejette l'appel, avec une
[`CreationReferenceError`](../reference/errors.md#creationreferenceerror)
lorsque :

- `createdRef()` reçoit un identifiant qui n'est pas une clé de `create`.
- `createdRef()` est appelé après l'envoi du lot de l'appel `/set`.
- Un appel `/set` ou `/copy`, ou `Email/import`, réutilise un identifiant de
  création d'un appel antérieur du même lot. L'appel est rejeté sans être
  envoyé, et le reste de son lot poursuit son cours.

## Mises à jour par patch

L'argument `update` d'un appel `/set` accepte un objet patch pour chaque
identifiant, comme dans JMAP. Chaque clé nomme une propriété, et sa valeur est
la nouvelle valeur complète de la propriété. Ceci retire l'e-mail de toutes
les autres boîtes et le place dans les archives :

```ts
const email = subjects.list[0]!;
const [inbox, archive] = await Promise.all([
  client.api.Mailbox.query({ filter: { role: "inbox" } }),
  client.api.Mailbox.query({ filter: { role: "archive" } }),
]);
const inboxId = inbox.ids[0]!;
const archiveId = archive.ids[0]!;

await client.api.Email.set({
  update: {
    [email.id]: { mailboxIds: { [archiveId]: true } },
  },
});
```

Une valeur `null` supprime une propriété. Les clés et les valeurs sont typées :
une propriété mal orthographiée ou une valeur du mauvais type est une erreur de
type.

### Modifier seulement certaines clés

Pour modifier certaines clés d'un objet sans toucher aux autres, enveloppez-les
dans `patch()`. Ceci ajoute l'e-mail aux archives, le retire de la boîte de
réception et le marque comme lu, sans toucher à ses autres boîtes ni à ses
autres mots-clés :

```ts
import { patch } from "json-meta-client";

await client.api.Email.set({
  update: {
    [email.id]: {
      mailboxIds: patch({
        [archiveId]: true,
        [inboxId]: null,
      }),
      keywords: patch({ $seen: true }),
    },
  },
});
```

`null` supprime une clé. Le client envoie chaque clé sous la forme du chemin
JSON Pointer qu'attend JMAP ; la mise à jour envoyée est donc :

```json
{
  "mailboxIds/<archive-id>": true,
  "mailboxIds/<inbox-id>": null,
  "keywords/$seen": true
}
```

Le client échappe `~` et `/` dans chaque clé en `~0` et `~1`, les identifiants
et les mots-clés peuvent donc être utilisés tels quels. Comme les clés se
trouvent dans un objet, les identifiants issus d'une variable conservent leur
type, et une valeur que la table n'accepte pas, comme `false` dans
`mailboxIds`, est une erreur de type.

Dans `patch()`, les valeurs redeviennent des valeurs complètes. Pour modifier
un niveau plus profond, imbriquez un autre `patch()`, comme dans
`name: patch({ full: "Jane" })`.

### Chemins JSON Pointer

Vous pouvez aussi écrire les chemins vous-même. Une clé qui contient `/` est
envoyée telle quelle, et les types l'attendent sous sa forme échappée :

```ts
await client.api.Email.set({
  update: {
    [email.id]: {
      "keywords/$seen": true,
      "keywords/$flagged": null,
    },
  },
});
```

Un chemin construit à partir d'une variable, comme ``[`mailboxIds/${archiveId}`]``,
perd son type, car TypeScript type la clé comme une simple `string`. Utilisez
plutôt `patch()`, ou [`patchMap()`](../reference/api.md#patchmap), qui construit
les mêmes chemins sous forme d'objet patch autonome :

```ts
import { patchMap } from "json-meta-client";

await client.api.Email.set({
  update: {
    [email.id]: {
      ...patchMap("mailboxIds", { [archiveId]: true }),
      "keywords/$seen": true,
    },
  },
});
```

Les tableaux sont toujours remplacés en entier : un chemin ne peut donc pas
pointer à l'intérieur de l'un d'eux. Pour modifier un tableau, envoyez le
nouveau tableau complet. Ceci ajoute une adresse à la liste `bcc` d'une
identité :

```ts
const sender = (await client.api.Identity.get()).list[0]!;

await client.api.Identity.set({
  update: {
    [sender.id]: {
      bcc: [
        ...(sender.bcc ?? []),
        { name: null, email: "archive@example.com" },
      ],
    },
  },
});
```

## Métadonnées d'appel

Chaque appel en attente porte ses détails, disponibles avant son envoi :

- `$id` : l'identifiant d'appel de méthode
- `$method` : le nom de la méthode, comme `"Email/get"`
- `$args` : les arguments tels qu'ils seront envoyés

```ts
const probe = client.api.Core.echo(
  { hello: "world" },
  { id: "probe" },
);

console.log(probe.$id); // "probe"
console.log(probe.$method); // "Core/echo"
console.log(probe.$args); // { hello: "world" }
```

L'option `{ id }` définit l'identifiant d'appel de méthode pour un seul appel.
Pour changer la façon dont le client génère les identifiants de tous les
appels, configurez
[`generateMethodCallId`](../reference/api.md#generatemethodcallid-facultatif).

## Erreurs de méthode

Lorsqu'une méthode d'un lot échoue, seul cet appel est rejeté, avec une
[`JmapError`](../reference/errors.md) dont le `type` est le type d'erreur JMAP.
Les autres appels du lot sont tout de même résolus :

```ts
import { isJmapError } from "json-meta-client";

const [inboxes, sorted] = await Promise.allSettled([
  client.api.Mailbox.query({ filter: { role: "inbox" } }),
  // Les serveurs refusent le tri sur une propriété qu'ils ne prennent pas en charge
  client.api.Email.query({
    sort: [{ property: "size", isAscending: false }],
  }),
]);

if (
  sorted.status === "rejected" &&
  isJmapError(sorted.reason)
) {
  console.error(sorted.reason.type); // p. ex. "unsupportedSort"
}
// `inboxes` n'est pas affecté par l'échec
```

La [référence des erreurs](../reference/errors.md) liste chaque classe d'erreur
et les cas où chacune est levée.
