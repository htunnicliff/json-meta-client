---
sourceHash: 73cb440c7188f071a0c19c3a223e65c6cfa7c767
---

# Transports

Un transport achemine chaque [lot](./batching.md) vers le serveur sous la forme
d'une requête JMAP et en rapporte la réponse JMAP. Il peut aussi rapporter les
changements d'état depuis le serveur. Le client utilise HTTP, sauf si vous
choisissez un autre transport.

## Choisir un transport

L'option `transport` accepte une fabrique de transport. Le client l'appelle une
seule fois, à sa construction : deux clients ne partagent donc jamais une
connexion.

| Fabrique               | Requêtes                        | Changements d'état                                                             |
| ---------------------- | ------------------------------- | ------------------------------------------------------------------------------ |
| `httpTransport()`      | `POST` HTTP vers `apiUrl`       | Le flux d'événements                                                           |
| `webSocketTransport()` | Un WebSocket partagé (RFC 8887) | Le push WebSocket si le serveur le prend en charge, sinon le flux d'événements |

::: tip Préférez le transport HTTP
Utilisez le `httpTransport()` par défaut, sauf raison précise de faire
autrement. C'est le choix le plus simple et le plus prévisible. Chaque lot est
une requête HTTP ordinaire que voient votre `auth`, vos hooks et les outils de
votre plateforme. Le transport WebSocket est une connexion de longue durée qui
comporte davantage de rouages : délais d'expiration des requêtes, battements de
cœur, reconnexions avec temporisation, fermeture en cas d'inactivité, et une
authentification qui varie selon l'implémentation de `WebSocket`.
Choisissez-le uniquement si vous avez besoin de ce que lui seul fournit, comme
le push WebSocket ou une connexion unique partagée par tous les lots.
:::

`httpTransport()` est la valeur par défaut, ces deux clients se comportent
donc de la même façon :

```ts
import {
  httpTransport,
  JsonMetaClient,
  webSocketTransport,
} from "json-meta-client";
import type {
  JmapResponse,
  TransportFactory,
} from "json-meta-client";

const viaDefault = new JsonMetaClient({
  sessionUrl: "https://<something>/.well-known/jmap",
  auth: "<token>",
  capabilities: ["mail"],
});

const viaHttp = new JsonMetaClient({
  sessionUrl: "https://<something>/.well-known/jmap",
  auth: "<token>",
  capabilities: ["mail"],
  transport: httpTransport(),
});
```

Le client ne change jamais de transport de lui-même. Si vous choisissez le
transport WebSocket et que la session n'annonce pas
`urn:ietf:params:jmap:websocket`, chaque lot est rejeté avec une
`ConfigurationError`.

## Le transport WebSocket

`webSocketTransport()` ouvre un socket par client, à l'URL indiquée dans la
capacité `urn:ietf:params:jmap:websocket` de la session, avec le
sous-protocole `jmap`. Tous les lots du client le partagent, y compris ceux de
`client.isolated()`.

```ts
import WebSocket from "ws";

const wsClient = new JsonMetaClient({
  sessionUrl: "https://<something>/.well-known/jmap",
  auth: "<token>",
  capabilities: ["mail"],
  transport: webSocketTransport({
    createWebSocket: (url, protocols, headers) =>
      new WebSocket(url, protocols, { headers }),
  }),
});
```

Le cycle de vie du socket :

- **Connexion.** Le socket s'ouvre au premier lot. Les lots effectués pendant
  la connexion l'attendent, puis le partagent.
- **Réponses.** Chaque requête JMAP porte un identifiant, et chaque réponse
  règle la requête qui porte cet identifiant : le serveur peut donc répondre
  dans n'importe quel ordre. Une `RequestError` du serveur ne rejette que sa
  propre requête, avec une `JmapError`.
- **Fermeture.** Lorsque le socket se ferme de manière inattendue, chaque
  requête encore en cours est rejetée avec une `NetworkError`. Le client ne les
  renvoie pas, car un appel `/set` a peut-être déjà été appliqué. Le lot
  suivant se reconnecte.
- **Sockets morts.** Une requête qui ne reçoit aucune réponse dans le délai
  `requestTimeoutSeconds` (`60` par défaut), ou un message du serveur
  impossible à analyser, signifie que le socket n'est plus fiable : le
  transport le ferme, et chaque requête qui l'utilise est rejetée avec une
  `NetworkError`.
- **Délai d'inactivité.** Le socket se ferme après `idleSeconds` (`60` par
  défaut) sans requête en cours ni abonnement push. Passez `Infinity` pour le
  garder ouvert jusqu'à la libération du client.
- **Actualisation de la session.** Si une session actualisée indique une autre
  URL WebSocket, les nouveaux lots partent vers un nouveau socket. L'ancien se
  ferme une fois ses requêtes réglées.

### Authentification

Le transport applique `auth` à une requête vers l'URL du socket et transmet les
en-têtes obtenus à `createWebSocket`. La suite dépend de l'implémentation de
`WebSocket` :

- **Le paquet `ws`** accepte les en-têtes en option, comme dans l'exemple
  ci-dessus.
- **Le `WebSocket` global de Node** n'a pas d'option d'en-têtes dans son
  constructeur standard ; utilisez `ws` lorsque le serveur exige un en-tête
  `Authorization`.
- **Les navigateurs** ne peuvent pas du tout envoyer d'en-têtes sur un
  WebSocket. Sans `createWebSocket`, le transport utilise le `WebSocket` global
  et n'envoie aucun en-tête : le serveur doit donc accepter les cookies du
  navigateur à la place. Les jetons Bearer et les identifiants Basic issus de
  `auth` n'atteignent pas le socket dans ce cas.

### Push

Lorsque la capacité WebSocket de la session définit `supportsPush`,
[`onStateChange`](../features/events.md) utilise le même socket : le transport
envoie `WebSocketPushEnable` pour tous les types de données et transmet chaque
`StateChange` à vos gestionnaires. `onStateChange` se résout une fois le socket
ouvert et le push activé.

La RFC 8887 ne prévoit aucun accusé de réception pour `WebSocketPushEnable` :
un changement effectué par un autre client juste après la résolution de
`onStateChange` peut donc encore être manqué. Un changement envoyé ensuite sur
le socket du même client ne l'est pas.

Tant que quelqu'un est abonné, le socket reste ouvert au-delà du délai
d'inactivité. La RFC 8887 ne prévoit pas de ping : le transport envoie donc un
battement de cœur `Core/echo` toutes les `heartbeatSeconds` (`30` par défaut)
pour détecter un socket mort silencieusement, comme après la mise en veille
d'un ordinateur portable. Les battements de cœur n'exécutent pas les hooks
JMAP.

Lorsque le socket tombe ou manque un battement de cœur, les gestionnaires
reçoivent une `StateChangeError`, et le transport se reconnecte et reprend à
partir du dernier `pushState` envoyé par le serveur. L'attente entre deux
tentatives double, d'une seconde jusqu'à 30 secondes, et n'est réinitialisée
qu'une fois qu'un nouveau socket reçoit un message : un serveur qui accepte les
sockets puis les ferme est donc sollicité de moins en moins souvent.

`pingSeconds` ne s'applique qu'au flux d'événements.

Lorsque le serveur ne prend pas en charge le push, les changements d'état
proviennent du flux d'événements, comme avec HTTP.

### Hooks

`beforeJmapRequest` et `afterJmapResponse` s'exécutent pour chaque lot, quel
que soit le transport. `beforeFetch` et `afterFetch` ne voient pas le trafic
WebSocket : seuls la requête de session, les transferts de blobs et le flux
d'événements passent par HTTP.

## Fermer le client

`client[Symbol.dispose]()` libère les connexions du client. Les requêtes en
cours, y compris les transferts de blobs et les requêtes de session, sont
rejetées avec `CancellationError`, chaque abonnement `onStateChange` prend fin,
et le transport ferme ses sockets. Les appels ultérieurs sont aussi rejetés
avec `CancellationError`. Un client déclaré avec `using` est libéré lorsqu'il
sort de la portée :

```ts
{
  using scoped = new JsonMetaClient({
    sessionUrl: "https://<something>/.well-known/jmap",
    auth: "<token>",
    capabilities: ["mail"],
    transport: webSocketTransport(),
  });
  await scoped.api.Mailbox.get({ ids: null });
}
```

## Écrire un transport

Une fabrique de transport reçoit un `TransportContext` et renvoie un
`Transport`.

<<< ../../../src/transports/types.ts#transport-factory

Le contexte fournit au transport l'authentification du client, ainsi qu'un
`fetch` qui exécute aussi les hooks fetch et rejette avec `HttpError` ou
`NetworkError` :

<<< ../../../src/transports/types.ts#transport-context

<<< ../../../src/transports/types.ts#transport

<<< ../../../src/transports/types.ts#push-events

Quelques règles qu'un transport doit suivre :

- `send` reçoit la requête après l'exécution de `beforeJmapRequest`, et sa
  réponse passe par `afterJmapResponse`. Les champs d'enveloppe dont le
  transport a besoin sur le réseau ne regardent que lui.
- `send` reçoit la session actuelle à chaque appel : le transport peut donc
  suivre une session actualisée.
- Rejetez un `send` annulé avec `CancellationError`. Le signal appartient à cet
  envoi : il est déclenché aujourd'hui lorsque le client est libéré, mais ne le
  traitez pas comme la fin du transport. Le client libère le transport
  séparément.
- Rejetez les autres échecs avec une sous-classe de `JsonMetaError`. Le client
  transforme toute autre erreur en `CancellationError` une fois le signal
  déclenché, ou en `NetworkError` sinon, avec l'erreur d'origine comme
  `cause`. Un `send` qui se résout avec autre chose qu'une réponse JMAP est
  rejeté avec `UnknownError`.
- Le client appelle `subscribe` au plus une fois pour tous ses gestionnaires
  `onStateChange`, et libère ce qu'il renvoie lorsque le dernier s'en va.
  Renvoyez `null`, ou omettez `subscribe`, pour utiliser le flux d'événements.
  Renvoyez une promesse du `Disposable` pour que `onStateChange` attende que le
  canal soit prêt.
- Sur un environnement d'exécution sans `Symbol.dispose`, le client cherche une
  méthode `disconnect` au lieu de `[Symbol.dispose]`, sur le transport et sur
  ce que renvoie `subscribe`. Les types acceptent les deux : `Transport` a une
  méthode `disconnect` facultative, et `subscribe` peut renvoyer un
  `DisposableLike`.

Ce transport envoie chaque lot sous la forme d'un `POST` HTTP avec sa propre
journalisation, et laisse les changements d'état au flux d'événements :

```ts
const loggingTransport: TransportFactory = (context) => ({
  send: async (request, { session, signal }) => {
    console.log(
      "Envoi de",
      request.methodCalls.length,
      "appels de méthode",
    );
    const response = await context.fetch(session.apiUrl, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(request),
      signal,
    });
    const payload: JmapResponse = await response.json();
    return payload;
  },
});

const loggingClient = new JsonMetaClient({
  sessionUrl: "https://<something>/.well-known/jmap",
  auth: "<token>",
  capabilities: ["mail"],
  transport: loggingTransport,
});
```
