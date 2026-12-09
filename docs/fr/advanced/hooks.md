---
sourceHash: 7958a5a4f2f69db7df0649800f2695b41335f77c
---

# Hooks

Les hooks vous permettent d'observer ou de modifier ce que le client envoie et
reçoit. Ils opèrent à deux niveaux : les hooks HTTP voient chaque `Request` et
`Response` Fetch, et les hooks JMAP voient les enveloppes de requête et de
réponse JMAP de chaque lot.

Vous configurez les hooks une fois, dans l'option `hooks` du client :

```ts
import { JsonMetaClient } from "json-meta-client";

const client = new JsonMetaClient({
  auth: "<credentials>",
  sessionUrl: "<server>/.well-known/jmap",
  capabilities: ["mail", "submission"],
  hooks: {
    beforeFetch: [
      ({ httpRequest }) => {
        httpRequest.headers.set(
          "x-request-id",
          crypto.randomUUID(),
        );
        return httpRequest;
      },
    ],
    afterJmapResponse: [
      ({ jmapResponse }) => {
        console.log(
          "État de la session",
          jmapResponse.sessionState,
        );
        return jmapResponse;
      },
    ],
  },
});
```

Les hooks s'appliquent à chaque requête du client, y compris celles effectuées
via des [files d'attente isolées](./batching.md#files-d-attente-isolees).

## Vue d'ensemble du cycle de vie

Chaque requête HTTP du client passe par ces étapes, dans l'ordre :

1. **`auth`** : le client applique l'option [`auth`](../reference/api.md#auth),
   en définissant l'en-tête `authorization` ou en exécutant votre fonction de
   rappel.
2. Les hooks **`beforeFetch`**.
3. Les hooks **`beforeEventSourceConnect`**, pour les connexions au flux
   d'événements uniquement.
4. **`fetch`** : la requête est envoyée.
5. Les hooks **`afterFetch`**.
6. **Validation du flux**, pour les connexions au flux d'événements
   uniquement : sauf si le serveur a répondu `204 No Content`, la réponse doit
   être un `200` avec un type de contenu `text/event-stream` et un corps non
   lu.
7. Les hooks **`afterEventSourceConnect`**, pour les connexions au flux
   d'événements validées uniquement.
8. **Vérification du statut** : une réponse qui n'indique pas un succès devient
   une `HttpError`.
9. **Analyse JSON**, pour les réponses lues en JSON : la session, les appels de
   méthode et les téléversements. Les téléchargements et les flux d'événements
   renvoient la `Response` elle-même.

Un lot d'appels de méthode ajoute des hooks JMAP autour de sa requête HTTP :

1. Les appels du lot sont mis en file d'attente, la session est chargée, et
   chaque appel reçoit son `accountId` par défaut.
2. Les hooks **`beforeJmapRequest`**.
3. Le [transport](./transports.md) envoie l'enveloppe. Avec le
   `httpTransport()` par défaut, il s'agit des étapes HTTP ci-dessus, avec un
   envoi vers l'`apiUrl` de la session. Avec `webSocketTransport()`, elle passe
   par le socket, et aucun hook HTTP ne s'exécute.
4. Les hooks **`afterJmapResponse`**.
5. Chaque appel de méthode se règle à partir de sa
   [réponse](./batching.md#associer-les-reponses) correspondante.

Le premier lot charge aussi la session : sa propre requête HTTP, avec ses
propres hooks `beforeFetch` et `afterFetch`, précède donc les hooks JMAP du
lot.

## Hooks selon le transport

`beforeJmapRequest` et `afterJmapResponse` s'exécutent pour chaque lot, quel
que soit le [transport](./transports.md). Les hooks HTTP ne s'exécutent que
pour les requêtes HTTP :

| Hook                         | `httpTransport()`                       | `webSocketTransport()`                                               |
| ---------------------------- | --------------------------------------- | -------------------------------------------------------------------- |
| `beforeJmapRequest`          | Chaque lot                              | Chaque lot                                                           |
| `afterJmapResponse`          | Chaque lot                              | Chaque lot                                                           |
| `beforeFetch` / `afterFetch` | Session, lots, blobs, flux d'événements | Session, blobs, flux d'événements (pas le socket)                    |
| Hooks event source           | Flux d'événements                       | Flux d'événements, lorsque le serveur ne prend pas en charge le push |

## Règles communes

Chaque option de hook accepte un tableau de fonctions, que le client exécute
une à une, dans l'ordre du tableau. Un hook peut être `async` : le client
l'attend avant d'exécuter le suivant.

Chaque hook reçoit ce que le précédent a renvoyé, et doit renvoyer la valeur à
utiliser par la suite : la requête ou la réponse qu'il a reçue, une version
modifiée, ou une nouvelle. L'exception est `afterEventSourceConnect`, qui se
contente d'observer et ne renvoie rien.

## `beforeFetch` / `afterFetch`

Les hooks fetch s'exécutent sur chaque requête HTTP du client : le chargement
de la session, l'envoi d'un lot d'appels de méthode, le téléversement et le
téléchargement de blobs, et la connexion au flux d'événements, y compris chaque
reconnexion. Ils ne voient pas le trafic WebSocket : avec
`webSocketTransport()`, les lots passent par le socket.

`beforeFetch` reçoit la `httpRequest` authentifiée et renvoie la `Request` à
envoyer. Ses en-têtes peuvent être définis directement. Pour modifier autre
chose, renvoyez une nouvelle `Request` construite à partir d'elle.

`afterFetch` reçoit la `httpResponse` et renvoie la `Response` avec laquelle
le client poursuit. Il s'exécute avant la vérification du statut et avant
l'analyse du corps : il peut donc réécrire ou réparer une réponse. Il reçoit
aussi `httpRequest`, une copie de la requête envoyée, prise avant le fetch, dont
le corps peut donc encore être lu.

Ce hook relance une requête une fois lorsque le serveur est momentanément
indisponible :

```ts
import type { AfterFetchHook } from "json-meta-client";

const retryUnavailable: AfterFetchHook = async ({
  httpRequest,
  httpResponse,
}) => {
  if (httpResponse.status !== 503) return httpResponse;
  await new Promise((resolve) =>
    setTimeout(resolve, 1_000),
  );
  return fetch(httpRequest);
};
```

La requête relancée porte déjà l'en-tête `auth` et les modifications de
`beforeFetch`, et elle est envoyée avec le `fetch` global : les hooks ne
s'exécutent donc pas une seconde fois sur elle.

## `beforeJmapRequest` / `afterJmapResponse`

Les hooks JMAP s'exécutent une fois par lot, sur l'enveloppe entière plutôt
que sur la requête HTTP. Ils ne s'exécutent pas sur les autres requêtes HTTP,
comme le chargement de la session ou le transfert de blobs.

`beforeJmapRequest` reçoit la `jmapRequest` sur le point d'être envoyée, avec
ses URN `using` et ses `methodCalls`. Les identifiants de compte par défaut y
sont déjà renseignés. Renvoyez l'enveloppe à envoyer, par exemple avec
`createdIds` ajouté :

```ts
import type { BeforeJmapRequestHook } from "json-meta-client";

const sendCreatedIds: BeforeJmapRequestHook = ({
  jmapRequest,
}) => ({
  ...jmapRequest,
  createdIds: {},
});
```

`afterJmapResponse` reçoit la `jmapResponse` analysée, ainsi que la
`jmapRequest` envoyée après l'exécution de tous les hooks `beforeJmapRequest`.
Il s'exécute avant le règlement de tout appel de méthode : ce qu'il renvoie est
donc ce à partir de quoi les appels sont réglés. Ce hook journalise les méthodes
de chaque lot :

```ts
import type { AfterJmapResponseHook } from "json-meta-client";

const logBatch: AfterJmapResponseHook = ({
  jmapRequest,
  jmapResponse,
}) => {
  const methods = jmapRequest.methodCalls.map(
    ([method]) => method,
  );
  console.debug(
    methods.join(", "),
    "→",
    jmapResponse.sessionState,
  );
  return jmapResponse;
};
```

Un lot dont tous les appels ont été rejetés avant l'envoi, par exemple par
[`cancelBatch()`](./batching.md#annuler), n'envoie aucune requête et n'exécute
aucun hook JMAP.

## `beforeEventSourceConnect` / `afterEventSourceConnect`

Les hooks event source s'exécutent sur la connexion qu'ouvre
[`onStateChange()`](../features/events.md#s-abonner), à chaque connexion, y
compris chaque reconnexion.

`beforeEventSourceConnect` fonctionne comme `beforeFetch`, et s'exécute après
lui. Utilisez-le pour les modifications dont seul le flux d'événements a
besoin :

```ts
import type { BeforeEventSourceConnectHook } from "json-meta-client";

const markStream: BeforeEventSourceConnectHook = ({
  httpRequest,
}) => {
  httpRequest.headers.set(
    "x-client-stream",
    "state-changes",
  );
  return httpRequest;
};
```

`afterEventSourceConnect` s'exécute une fois la connexion validée comme flux
d'événements ouvert, après `afterFetch`. Il ne s'exécute pas lorsque le serveur
répond `204 No Content` ou par une réponse qui n'est pas un flux d'événements.
Il peut observer la réponse, comme ses en-têtes, mais ne peut pas la remplacer.
Ne lisez pas le corps : le client en lit les événements en flux une fois le
hook terminé.

```ts
import type { AfterEventSourceConnectHook } from "json-meta-client";

const logConnect: AfterEventSourceConnectHook = ({
  httpResponse,
}) => {
  console.debug(
    "Flux d'événements connecté",
    httpResponse.headers.get("date"),
  );
};
```

## Erreurs dans les hooks

Ce que devient une erreur levée dans un hook dépend du moment où le hook
s'exécute :

- **Avant le fetch**, dans `auth`, `beforeFetch` ou
  `beforeEventSourceConnect`, le client enveloppe l'erreur dans une
  `NetworkError` dont la `cause` est l'erreur d'origine. Une erreur qui est
  déjà l'une de celles de la bibliothèque, une `JsonMetaError`, est transmise
  telle quelle.
- **Après le fetch**, dans `afterFetch` ou `afterEventSourceConnect`, l'erreur
  est transmise telle quelle.
- **Dans un hook JMAP**, l'erreur rejette chaque appel de méthode du lot, telle
  quelle.

L'erreur parvient à ce qui a effectué la requête : la promesse `session`, les
appels de méthode en attente, ou la promesse de la méthode de blob. Pour le flux
d'événements, le gestionnaire de `onStateChange()` reçoit une
`StateChangeError` dont la `cause` est cette erreur.

## Recettes

### Journalisation

Journalisez chaque requête HTTP avec son statut, à l'aide de `afterFetch`, qui
voit à la fois la requête et la réponse :

```ts
const logHttp: AfterFetchHook = ({
  httpRequest,
  httpResponse,
}) => {
  console.debug(
    httpRequest.method,
    httpRequest.url,
    httpResponse.status,
  );
  return httpResponse;
};
```

Pour journaliser les appels de méthode plutôt que les requêtes HTTP, utilisez
`afterJmapResponse` comme dans le hook `logBatch` ci-dessus.

### Identifiants de requête et en-têtes de traçage

Ajoutez un en-tête dans `beforeFetch` pour étiqueter chaque requête, comme le
fait le client en haut de cette page avec `x-request-id`. Chaque reconnexion du
flux d'événements exécute de nouveau le hook : chaque connexion reçoit donc son
propre identifiant.

### Inspecter le corps des requêtes

Pour capturer la requête JMAP qu'envoie un lot, par exemple pour un instantané
de test, lisez-la dans `beforeJmapRequest`, où elle est déjà un objet :

```ts
const sentRequests: unknown[] = [];

const recordRequest: BeforeJmapRequestHook = ({
  jmapRequest,
}) => {
  sentRequests.push(structuredClone(jmapRequest));
  return jmapRequest;
};
```

Pour voir plutôt le corps HTTP brut, lisez une copie dans `beforeFetch`, comme
`await httpRequest.clone().json()`, et renvoyez l'original. Lire le corps de la
requête d'origine ne laisserait plus rien à envoyer.

### Actualiser les jetons

N'actualisez pas les identifiants dans un hook. Passez plutôt une fonction de
rappel comme option [`auth`](../reference/api.md#auth). Elle s'exécute avant
chaque requête HTTP, y compris les reconnexions du flux d'événements, et peut
attendre l'actualisation d'un jeton avant de définir l'en-tête.
