---
sourceHash: 38004e85774f8e452112835bc9454f143a39f5f3
---

# Types

Chaque type de cette page est exporté depuis `json-meta-client` et peut être
importé avec `import type`. La plupart du code n'a jamais à les nommer : le
client infère les types des arguments et des résultats à partir des capacités
configurées.

## Types de configuration

### `Config`

Les options de [`new JsonMetaClient()`](./api.md#config). Son paramètre de type
est le tableau `capabilities`, que le constructeur infère comme un tuple en
lecture seule.

| Propriété              | Type                               | Description                                                                   |
| ---------------------- | ---------------------------------- | ----------------------------------------------------------------------------- |
| `sessionUrl`           | `string \| URL`                    | Le point de terminaison de la session JMAP                                    |
| `auth`                 | `Auth`                             | La façon dont les requêtes sont authentifiées                                 |
| `capabilities`         | `ReadonlyArray<CapabilityOption>`  | Noms de capacités intégrées et capacités personnalisées                       |
| `generateMethodCallId` | `(method: string) => string`       | Facultatif. Génère un identifiant d'appel à partir d'un nom comme `Email/get` |
| `transport`            | `TransportFactory`                 | Facultatif. Consultez [Types de transport](#types-de-transport)               |
| `onWarning`            | `(warning: JsonMetaError) => void` | Facultatif. Reçoit les problèmes que le client peut contourner                |
| `hooks`                | objet de tableaux de hooks         | Facultatif. Consultez [Types de hooks](#types-de-hooks)                       |

### `Auth`

```ts
type Auth =
  | AuthCallback
  | string
  | { username: string; password: string };
```

Une chaîne est envoyée comme jeton Bearer, et un nom d'utilisateur et un mot de
passe comme identifiants Basic. Consultez
[Authentification](./api.md#authentification).

### `AuthCallback`

```ts
type AuthCallback = (args: {
  request: Request;
}) => void | Promise<void>;
```

Reçoit chaque `Request` sortante et la modifie sur place, par exemple en
définissant son en-tête `Authorization`. Le client l'attend avant d'exécuter
tout hook `beforeFetch`.

## Types de transport

Consultez [Écrire un transport](../advanced/transports.md#ecrire-un-transport)
pour `TransportFactory`, `TransportContext`, `Transport`, `PushEvents` et
`DisposableLike`, et [`webSocketTransport()`](./api.md#websockettransport) pour
`WebSocketLike` et `WebSocketTransportOptions`.

## Types de repli pour la libération

Sur un environnement d'exécution sans `Symbol.dispose`, la méthode qui libère
un objet s'appelle `disconnect`. `DisposeFallback` la type comme une méthode
facultative `disconnect(): void`. Le client, l'interface `Transport` et les
abonnements en lesquels se résout `onStateChange()` l'incluent tous.
`DisposableLike` est ce que peut renvoyer le `subscribe` d'un transport : un
`Disposable`, ou un objet doté d'une méthode `disconnect`.

## Types de hooks

Chaque option `hooks` accepte un tableau de ces fonctions, qui s'exécutent dans
l'ordre. Consultez [`hooks`](./api.md#hooks-facultatif) pour savoir quand
chacune s'exécute, ainsi que le [guide des hooks](../advanced/hooks.md).

### `BeforeFetchHook`

<<< ../../../src/types.ts#hook-before-fetch

### `AfterFetchHook`

<<< ../../../src/types.ts#hook-after-fetch

### `BeforeJmapRequestHook`

<<< ../../../src/types.ts#hook-before-jmap-request

### `AfterJmapResponseHook`

<<< ../../../src/types.ts#hook-after-jmap-response

### `BeforeEventSourceConnectHook`

<<< ../../../src/types.ts#hook-before-event-source-connect

### `AfterEventSourceConnectHook`

<<< ../../../src/types.ts#hook-after-event-source-connect

Typer un hook isolément vous permet de le définir à part du client :

```ts
import type { BeforeFetchHook } from "json-meta-client";

const addTraceHeader: BeforeFetchHook = ({
  httpRequest,
}) => {
  httpRequest.headers.set(
    "X-Trace-Id",
    crypto.randomUUID(),
  );
  return httpRequest;
};
```

## Types de capacité

### `Capability`

L'objet que renvoie [`defineCapability()`](./api.md#definecapability). À
l'exécution, il contient `urn`, `entities`, ainsi que les champs facultatifs
`dependsOn` et `defaultAccount`. Ses paramètres de type portent, dans l'ordre,
les noms d'entités, les contrats de méthode, l'URN, les détails de compte, les
détails de session et le réglage de compte par défaut.

### `MethodContract`

```ts
interface MethodContract {
  input: unknown;
  output: unknown;
}
```

Décrit une méthode : les arguments qu'elle accepte et la réponse avec laquelle
elle se résout. L'`output` d'un contrat peut lire `this["input"]` pour dépendre
des arguments passés ; c'est ainsi que les contrats `/get` intégrés restreignent
leurs résultats aux `properties` demandées. Consultez
[Contrats de méthode](../advanced/extending.md#contrats-de-methode).

### `DefaultAccount` et `DefaultAccountSetting`

```ts
type DefaultAccount = "primary" | null;
```

`DefaultAccountSetting` associe des noms de méthode (`Entity/method`), ou `"*"`
pour toutes les méthodes d'une capacité, à un `DefaultAccount`. `"primary"`
renseigne le compte principal de la session pour l'URN de la capacité ; `null`
laisse à l'appelant le soin de passer `accountId`. Consultez
[Compte par défaut](../advanced/extending.md#compte-par-defaut).

### `CapabilityOption`

Une entrée de l'option `capabilities` : `Capability | BuiltInCapabilityName`,
où `BuiltInCapabilityName` est l'union des
[noms de capacités intégrées](./capabilities.md#integrees), comme `"mail"`.

### `ResolveCapability`

`ResolveCapability<C>` transforme une `CapabilityOption` en sa `Capability` :
un nom intégré devient le type de cette capacité intégrée, et une capacité
personnalisée reste inchangée.

### `InferMethodsFromCapability`

`InferMethodsFromCapability<C>` extrait les contrats de méthode d'une capacité,
indexés par entité puis par nom de méthode :

```ts
import {
  defineCapability,
  type InferMethodsFromCapability,
} from "json-meta-client";

const tasks = defineCapability({
  urn: "urn:example:tasks",
  entities: ["Task"],
}).withMethods<{
  Task: {
    get: {
      input: { ids: string[] };
      output: { list: { id: string }[] };
    };
  };
}>();

type TaskGetOutput = InferMethodsFromCapability<
  typeof tasks
>["Task"]["get"]["output"];
```

## Types du client

### `ClientApi`

`ClientApi<Capabilities>` est le type de `client.api` pour une liste d'options
de capacité : chaque entité, avec chaque méthode typée d'après son contrat.
`client.api` inclut aussi les méthodes de `core`.

### `ClientSession`

`ClientSession<Capabilities>` est le type avec lequel se résout
[`.session`](./api.md#session) : la session RFC 8620, avec `capabilities` et les
`accountCapabilities` de chaque compte typés pour les capacités configurées.
Les deux sont `Partial`, car un serveur peut ne pas prendre en charge toutes les
capacités configurées.

### Typer une fonction utilitaire

Pour écrire une fonction qui prend l'API ou la session d'un client, ne nommez
que les capacités dont elle a besoin. Un client configuré avec davantage de
capacités peut tout de même lui être passé :

```ts
import type {
  ClientApi,
  ClientSession,
} from "json-meta-client";

async function countMailboxes(
  api: ClientApi<["mail"]>,
): Promise<number> {
  const mailboxes = await api.Mailbox.get({ ids: null });
  return mailboxes.list.length;
}

function primaryMailAccount(
  session: ClientSession<["mail"]>,
): string | undefined {
  return session.primaryAccounts[
    "urn:ietf:params:jmap:mail"
  ];
}

console.log(
  await countMailboxes(client.api),
  primaryMailAccount(await client.session),
);
```

Pour accepter le client entier, nommez-le par ses capacités. Un client construit
avec `capabilities: ["mail"]` a le type `JsonMetaClient<["mail"]>` :

```ts
import type { JsonMetaClient } from "json-meta-client";

function describeClient(
  mailClient: JsonMetaClient<["mail"]>,
) {
  return mailClient.api.Mailbox.get();
}
```

## Types d'événements

### `StateChangePayload`

Un type d'entité modifié dans un compte, transmis à un gestionnaire de
[`onStateChange()`](./api.md#onstatechange).

| Propriété          | Type      | Description                                                            |
| ------------------ | --------- | ---------------------------------------------------------------------- |
| `accountId`        | `string`  | Le compte dans lequel le changement a eu lieu                          |
| `entity`           | `string`  | Le type qui a changé, comme `Email`                                    |
| `state`            | `string`  | Le nouvel état, à passer à la méthode `/changes` de l'entité           |
| `isPrimaryAccount` | `boolean` | Indique si un appel `Entity/get` sans `accountId` irait vers ce compte |

`isPrimaryAccount` suit les mêmes règles que l'`accountId` par défaut des appels
de méthode. Pour un type sans méthode `/get`, comme `EmailDelivery`, il vaut
`true` lorsque le compte est le compte principal d'une capacité configurée
quelconque, ou le seul compte de la session. Il vaut `false` lorsque le compte
par défaut est ambigu.

### `OnStateChangeHandler`

```ts
import type {
  StateChangeError,
  StateChangePayload,
} from "json-meta-client";

type OnStateChangeHandler = (
  ...params:
    | [error: null, change: StateChangePayload]
    | [error: StateChangeError, change: undefined]
) => void;
```

Vérifier `error` restreint `change` à un `StateChangePayload`.

### `OnStateChangeOptions`

| Propriété     | Type          | Description                                                                |
| ------------- | ------------- | -------------------------------------------------------------------------- |
| `signal`      | `AbortSignal` | Facultatif. Met fin à cet abonnement lorsqu'il est déclenché               |
| `pingSeconds` | `number`      | Facultatif. Fréquence des pings du flux d'événements. Vaut `30` par défaut |

## Types JMAP

Les types des standards JMAP sont exportés depuis un point d'entrée distinct,
qui ne contient que des types : `json-meta-client/rfc-types`. Il contient les
objets, comme `Mailbox`, `ReadableEmail` et `Session`, les détails de capacité,
et les utilitaires de méthode, comme `MethodGet` et `MethodSet`, à partir
desquels sont construites les capacités intégrées. Les types JSContact
(RFC 9553) se trouvent dans l'espace de noms `JSContact`, car certains de leurs
noms sont aussi des noms de types JMAP.

Le point d'entrée principal exporte aussi `JmapRequest`, `JmapResponse`,
`Session`, `StateChange` et les types de messages de la RFC 8887, dont a besoin
un [transport personnalisé](../advanced/transports.md#ecrire-un-transport).

```ts
import type {
  JSContact,
  Mailbox,
  ReadableEmail,
} from "json-meta-client/rfc-types";

function describe(
  mailbox: Mailbox,
  email: ReadableEmail,
  card: JSContact.Card,
) {
  console.log(mailbox.name, email.subject, card.name?.full);
}
```

`Request` et `Response` portent le même nom que les globales Fetch :
renommez-les donc lors de l'import :

```ts
import type { Request as JmapRequest } from "json-meta-client/rfc-types";

const echo: JmapRequest = {
  using: ["urn:ietf:params:jmap:core"],
  methodCalls: [["Core/echo", { hello: true }, "c1"]],
};
```

Pour construire les contrats d'une capacité personnalisée à partir de ces
types, consultez
[Réutiliser les types utilitaires des RFC](../advanced/extending.md#reutiliser-les-types-utilitaires-des-rfc).

### Types d'un résultat

Le résultat d'une méthode peut être plus restreint que l'objet de la RFC : un
appel `/get` qui passe `properties` ne liste que ces propriétés. Dérivez le type
du résultat lui-même :

```ts
const summaries = await client.api.Email.get({
  ids: null,
  properties: ["id", "subject", "receivedAt"],
});

type EmailSummary = (typeof summaries)["list"][number];
```

Pour une propriété `header:` de `Email`, `EmailHeaderValue` donne le type de la
valeur à partir du nom de la propriété. Consultez
[Propriétés d'en-tête](../features/method-calls.md#proprietes-d-en-tete).

```ts
import type { EmailHeaderValue } from "json-meta-client/rfc-types";

// string[] | null
type Unsubscribe =
  EmailHeaderValue<"header:List-Unsubscribe:asURLs">;
```

### Types d'enveloppe

Les [hooks JMAP](#types-de-hooks) reçoivent ces enveloppes. Le point d'entrée
principal les exporte sous les noms `JmapRequest` et `JmapResponse`, et
`json-meta-client/rfc-types` sous les noms `Request` et `Response`.

#### `JmapRequest`

<<< ../../../src/rfc-types/core/rfc8620-jmap.ts#jmap-request

#### `Invocation`

<<< ../../../src/rfc-types/core/rfc8620-jmap.ts#invocation

#### `JmapResponse`

<<< ../../../src/rfc-types/core/rfc8620-jmap.ts#jmap-response
