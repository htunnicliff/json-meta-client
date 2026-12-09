---
sourceHash: 61a6be497748c9ff3a9afa4b596877914f29f04a
---

# Événements

## S'abonner

Un serveur JMAP peut envoyer une notification chaque fois que des données
changent, par exemple à l'arrivée d'un nouvel e-mail. Abonnez-vous avec
`client.onStateChange()` :

```ts
let mailboxState = (
  await client.api.Mailbox.get({ ids: [] })
).state;

const subscription = await client.onStateChange(
  async (error, change) => {
    if (error) {
      console.error(error);
      return;
    }

    // Actualiser les compteurs de non-lus seulement quand les boîtes ont de nouvelles données
    if (
      change.entity === "Mailbox" &&
      change.state !== mailboxState
    ) {
      mailboxState = change.state;
      const mailboxes = await client.api.Mailbox.get({
        properties: ["name", "unreadEmails"],
      });
      for (const { name, unreadEmails } of mailboxes.list) {
        console.log(`${name} : ${unreadEmails} non lus`);
      }
    }
  },
);
```

Avec le transport HTTP par défaut, le client se connecte à l'`eventSourceUrl`
de la session, un [flux d'événements](https://www.rfc-editor.org/rfc/rfc8620#section-7.3)
qui reste ouvert. Il s'abonne à tous les types (`types: "*"`) et garde la
connexion ouverte après chaque changement (`closeafter: "no"`).

Le client lit le flux lui-même. Il se reconnecte lorsque le flux se termine ou
que le réseau échoue, en envoyant `Last-Event-ID` lorsque le serveur a donné un
`id` aux événements. Il attend le délai `retry` du serveur (2 secondes par
défaut) avant de se reconnecter, et espace ses tentatives, avec une part
d'aléatoire, après des échecs consécutifs. Si rien n'arrive pendant deux
intervalles de ping, le client considère la connexion comme morte et se
reconnecte.

Si le serveur refuse la connexion, avec une erreur HTTP ou une réponse qui
n'est pas un flux d'événements, le client signale une `StateChangeError` et
s'arrête. Chaque échec parvient à votre gestionnaire sous la forme d'une
`StateChangeError`.

::: note
Le client lit le flux avec `fetch` plutôt qu'avec l'`EventSource` intégré au
navigateur, car `EventSource` ne peut pas envoyer d'en-têtes personnalisés.
Sans eux, le flux d'événements ne pourrait pas porter l'en-tête
`Authorization` que [`auth`](../reference/api.md#auth) définit sur toutes les
autres requêtes.
:::

`onStateChange()` accepte un second argument facultatif :

- **`signal`** : un `AbortSignal` qui ferme la connexion lorsqu'il est
  déclenché. Consultez [Se désabonner](#se-desabonner).
- **`pingSeconds`** : la fréquence, en secondes, à laquelle le serveur doit
  envoyer un ping pour maintenir le flux d'événements actif. Vaut `30` par
  défaut. Le push WebSocket l'ignore et envoie son propre battement de cœur ;
  consultez [Transports](../advanced/transports.md#push).

## Canaux de push

Les changements d'état arrivent par l'un de deux canaux de push :

- **Le push WebSocket**, lorsque le client utilise `webSocketTransport()` et
  que la capacité WebSocket de la session définit `supportsPush`. Il partage
  le socket qui transporte les appels de méthode. Consultez
  [Transports](../advanced/transports.md#push).
- **Le flux d'événements** dans les autres cas, comme décrit ci-dessus.

Avec le transport HTTP par défaut, qui est le choix recommandé, les
changements d'état utilisent le flux d'événements. Vous n'avez pas besoin du
transport WebSocket pour les recevoir.

Les gestionnaires partagent un canal. Le client ouvre un seul abonnement push
WebSocket pour tous, ou un flux d'événements pour chaque valeur distincte de
`pingSeconds`, et le ferme lorsque le dernier gestionnaire s'en va. Un
gestionnaire qui lève une exception n'interrompt pas la distribution aux
autres.

## Le gestionnaire

Le gestionnaire est appelé à la manière de Node, avec une erreur en premier et
le changement en second. Lorsque `error` vaut `null`, `change` est un
`StateChangePayload` :

| Propriété          | Type      | Description                                                |
| ------------------ | --------- | ---------------------------------------------------------- |
| `accountId`        | `string`  | Le compte où le changement a eu lieu                       |
| `entity`           | `string`  | Le type qui a changé, comme `"Email"` ou `"Mailbox"`       |
| `state`            | `string`  | Le nouvel état de ce type                                  |
| `isPrimaryAccount` | `boolean` | Indique si le compte est le compte par défaut pour ce type |

Un message `StateChange` du serveur peut signaler plusieurs types dans
plusieurs comptes à la fois. Le client appelle le gestionnaire une fois pour
chaque type de chaque compte.

`isPrimaryAccount` est déterminé type par type. Il vaut `true` lorsqu'un appel
`Entity/get` sans `accountId` irait vers ce compte, selon les règles qu'utilise
le client pour [renseigner les identifiants de compte](./method-calls.md#identifiants-de-compte).
Ainsi, si le compte principal pour le courrier est A et celui pour les
contacts est B :

- Un changement `Email` dans A et un changement `ContactCard` dans B sont
  principaux.
- Un changement `Email` dans B et un changement `ContactCard` dans A ne le
  sont pas.

`isPrimaryAccount` vaut `false` lorsque le compte par défaut serait ambigu :
plusieurs comptes conviennent et la session ne désigne aucun compte principal.

## Réagir aux changements

Un changement d'état indique seulement que quelque chose a changé. Pour savoir
quoi, conservez le dernier état que vous avez vu, passez-le comme `sinceState`
à la méthode `/changes` du type, puis mémorisez le nouvel `state` :

```ts
let emailState = (await client.api.Email.get({ ids: [] }))
  .state;

await client.onStateChange(async (error, change) => {
  if (
    error ||
    change.entity !== "Email" ||
    !change.isPrimaryAccount
  ) {
    return;
  }

  const changes = client.api.Email.changes({
    sinceState: emailState,
  });
  emailState = change.state;

  const created = await client.api.Email.get({
    ids: changes.resultRef("/created"),
    properties: ["subject", "from"],
  });
  for (const email of created.list) {
    console.log("Nouvel e-mail :", email.subject);
  }
});
```

`Email/changes` et `Email/get` sont envoyés ensemble en une seule requête, les
identifiants créés étant transmis par une
[référence de résultat](./method-calls.md#references-de-resultat).

## Erreurs

Les problèmes du flux parviennent au gestionnaire sous la forme d'une
[`StateChangeError`](../reference/errors.md), avec `change` à `undefined` :

- Un message que le client ne peut pas lire, comme du JSON mal formé, produit
  une `StateChangeError` dont la `cause` est l'erreur d'analyse. La
  distribution reprend avec le message suivant.
- Une connexion qui échoue produit une `StateChangeError` dont la `cause` est
  une `HttpError`, lorsque le serveur répond avec un statut d'erreur ou une
  réponse qui n'est pas un flux d'événements, ou une `NetworkError`, lorsque
  la requête n'a pas pu être effectuée.

```ts
import { isHttpError } from "json-meta-client";

await client.onStateChange((error, _change) => {
  if (
    error &&
    isHttpError(error.cause) &&
    error.cause.status === 401
  ) {
    console.error(
      "Reconnectez-vous pour continuer à recevoir les changements",
    );
  }
});
```

Fermer la connexion vous-même, avec le signal ou en libérant l'abonnement,
n'est pas signalé comme une erreur.

## Reconnexions

Lorsque la connexion tombe, le flux se reconnecte automatiquement. Chaque
reconnexion est une nouvelle requête qui repasse par
[`auth`](../reference/api.md#auth) et par les
[hooks fetch et event source](../advanced/hooks.md) : une fonction de rappel
qui actualise les identifiants garde donc le flux authentifié.

Si le serveur répond à une connexion par HTTP `204 No Content`, le flux
s'arrête et ne se reconnecte pas.

Le push WebSocket signale un socket perdu au gestionnaire sous la forme d'une
`StateChangeError`, puis se reconnecte en espaçant ses tentatives et reprend à
partir du dernier `pushState` envoyé par le serveur.

## Se désabonner

`onStateChange()` se résout en un `Disposable`. Libérez-le pour fermer la
connexion. Avec une déclaration `using`, cela se produit à la fin de la
portée :

```ts
async function watchFor(ms: number) {
  using _subscription = await client.onStateChange(
    (error, change) => {
      if (!error) console.log(change.entity, change.state);
    },
  );
  await new Promise((resolve) => setTimeout(resolve, ms));
} // La connexion se ferme ici
```

Libérer le client avec `client[Symbol.dispose]()` met fin à tous les
abonnements. Vous pouvez aussi en fermer un directement, ou avec un signal
d'annulation :

```ts
subscription[Symbol.dispose]();

const controller = new AbortController();
await client.onStateChange(() => {}, {
  signal: controller.signal,
});
controller.abort();
```
