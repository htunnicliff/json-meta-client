---
sourceHash: 38004e85774f8e452112835bc9454f143a39f5f3
---

# Types

Elk type op deze pagina wordt geëxporteerd uit `json-meta-client` en kan worden
geïmporteerd met `import type`. De meeste code noemt ze nooit: de client leidt
de types van argumenten en resultaten af uit de geconfigureerde capabilities.

## Configuratietypes

### `Config`

De opties van [`new JsonMetaClient()`](./api.md#config). De typeparameter is
de array `capabilities`, die de constructor afleidt als een readonly tuple.

| Eigenschap             | Type                               | Beschrijving                                                                   |
| ---------------------- | ---------------------------------- | ------------------------------------------------------------------------------ |
| `sessionUrl`           | `string \| URL`                    | Het sessie-endpoint van JMAP                                                   |
| `auth`                 | `Auth`                             | Hoe verzoeken worden geauthenticeerd                                           |
| `capabilities`         | `ReadonlyArray<CapabilityOption>`  | Namen van ingebouwde capabilities en eigen capabilities                        |
| `generateMethodCallId` | `(method: string) => string`       | Optioneel. Genereert de ID van een methodeaanroep uit een naam als `Email/get` |
| `transport`            | `TransportFactory`                 | Optioneel. Zie [Transporttypes](#transporttypes)                               |
| `onWarning`            | `(warning: JsonMetaError) => void` | Optioneel. Ontvangt problemen waar de client omheen kan werken                 |
| `hooks`                | object met arrays van hooks        | Optioneel. Zie [Hooktypes](#hooktypes)                                         |

### `Auth`

```ts
type Auth =
  | AuthCallback
  | string
  | { username: string; password: string };
```

Een string wordt verstuurd als bearer token, en een gebruikersnaam en
wachtwoord als basic-credentials. Zie [Authenticatie](./api.md#authenticatie).

### `AuthCallback`

```ts
type AuthCallback = (args: {
  request: Request;
}) => void | Promise<void>;
```

Krijgt elk uitgaand `Request` en past het ter plekke aan, zoals door de header
`Authorization` in te stellen. De client wacht erop voordat hij een
`beforeFetch`-hook uitvoert.

## Transporttypes

Zie [Een transport schrijven](../advanced/transports.md#een-transport-schrijven)
voor `TransportFactory`, `TransportContext`, `Transport`, `PushEvents` en
`DisposableLike`, en [`webSocketTransport()`](./api.md#websockettransport) voor
`WebSocketLike` en `WebSocketTransportOptions`.

## Fallbacktypes voor dispose

Op een runtime zonder `Symbol.dispose` heet de methode die een object opruimt
`disconnect`. `DisposeFallback` typeert die als een optionele
`disconnect(): void`. De client, de interface `Transport` en de abonnementen
die `onStateChange()` oplevert, hebben hem allemaal. `DisposableLike` is wat
de `subscribe` van een transport mag teruggeven: een `Disposable`, of een
object met een methode `disconnect`.

## Hooktypes

Elke optie in `hooks` neemt een array van deze functies, die op volgorde worden
uitgevoerd. Zie [`hooks`](./api.md#hooks-optioneel) voor wanneer elke hook
wordt uitgevoerd, en de [gids over hooks](../advanced/hooks.md).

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

Met een eigen type kun je een hook los van de client definiëren:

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

## Capabilitytypes

### `Capability`

Het object dat [`defineCapability()`](./api.md#definecapability) teruggeeft.
Tijdens het uitvoeren bevat het `urn`, `entities`, en de optionele `dependsOn`
en `defaultAccount`. De typeparameters bevatten, in volgorde, de namen van de
entiteiten, de methodecontracten, de URN, de accountgegevens, de sessiegegevens
en de instelling voor het standaardaccount.

### `MethodContract`

```ts
interface MethodContract {
  input: unknown;
  output: unknown;
}
```

Beschrijft één methode: de argumenten die ze accepteert en het antwoord dat ze
oplevert. De `output` van een contract kan `this["input"]` lezen om af te
hangen van de argumenten die zijn meegegeven. Zo beperken de ingebouwde
`/get`-contracten hun resultaten tot de gevraagde `properties`. Zie
[Methodecontracten](../advanced/extending.md#methodecontracten).

### `DefaultAccount` en `DefaultAccountSetting`

```ts
type DefaultAccount = "primary" | null;
```

`DefaultAccountSetting` koppelt methodenamen (`Entity/method`), of `"*"` voor
alle methoden van een capability, aan een `DefaultAccount`. `"primary"` vult
het primaire account van de sessie in voor de URN van de capability; `null`
laat `accountId` over aan de aanroeper. Zie
[Standaardaccount](../advanced/extending.md#standaardaccount).

### `CapabilityOption`

Eén item van de optie `capabilities`: `Capability | BuiltInCapabilityName`,
waarbij `BuiltInCapabilityName` de union is van de
[namen van de ingebouwde capabilities](./capabilities.md#ingebouwd), zoals
`"mail"`.

### `ResolveCapability`

`ResolveCapability<C>` zet een `CapabilityOption` om in zijn `Capability`: een
ingebouwde naam wordt het type van die ingebouwde capability, en een eigen
capability blijft zoals hij is.

### `InferMethodsFromCapability`

`InferMethodsFromCapability<C>` haalt de methodecontracten van een capability
op, met als sleutels de entiteit en daarna de methodenaam:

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

## Clienttypes

### `ClientApi`

`ClientApi<Capabilities>` is het type van `client.api` voor een lijst met
capability-opties: elke entiteit, met elke methode getypeerd vanuit haar
contract. `client.api` bevat ook de methoden van `core`.

### `ClientSession`

`ClientSession<Capabilities>` is het type dat [`.session`](./api.md#session)
oplevert: de sessie uit RFC 8620, met `capabilities` en de
`accountCapabilities` van elk account getypeerd voor de geconfigureerde
capabilities. Beide zijn `Partial`, omdat een server misschien niet elke
geconfigureerde capability ondersteunt.

### Een helper typeren

Schrijf je een functie die de API of de sessie van een client neemt, noem dan
alleen de capabilities die ze nodig heeft. Een client met meer capabilities kan
nog steeds worden meegegeven:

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

Wil je de hele client accepteren, noem hem dan bij zijn capabilities. Een
client die is aangemaakt met `capabilities: ["mail"]` heeft het type
`JsonMetaClient<["mail"]>`:

```ts
import type { JsonMetaClient } from "json-meta-client";

function describeClient(
  mailClient: JsonMetaClient<["mail"]>,
) {
  return mailClient.api.Mailbox.get();
}
```

## Eventtypes

### `StateChangePayload`

Eén gewijzigd entiteitstype in één account, doorgegeven aan een handler van
[`onStateChange()`](./api.md#onstatechange).

| Eigenschap         | Type      | Beschrijving                                                                |
| ------------------ | --------- | --------------------------------------------------------------------------- |
| `accountId`        | `string`  | Het account waarin de wijziging plaatsvond                                  |
| `entity`           | `string`  | Het type dat is gewijzigd, zoals `Email`                                    |
| `state`            | `string`  | De nieuwe status, om mee te geven aan de `/changes`-methode van de entiteit |
| `isPrimaryAccount` | `boolean` | Of een `Entity/get`-aanroep zonder `accountId` naar dit account zou gaan    |

`isPrimaryAccount` volgt dezelfde regels als de standaard-`accountId` van
methodeaanroepen. Voor een type zonder `/get`-methode, zoals `EmailDelivery`,
is hij `true` als het account het primaire account is van een geconfigureerde
capability, of het enige account van de sessie. Hij is `false` als het
standaardaccount niet eenduidig is.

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

Na een controle op `error` is `change` een `StateChangePayload`.

### `OnStateChangeOptions`

| Eigenschap    | Type          | Beschrijving                                                           |
| ------------- | ------------- | ---------------------------------------------------------------------- |
| `signal`      | `AbortSignal` | Optioneel. Beëindigt dit abonnement wanneer het wordt afgebroken       |
| `pingSeconds` | `number`      | Optioneel. Hoe vaak de event stream moet pingen. Standaard is dat `30` |

## JMAP-types

De types van de JMAP-standaarden worden geëxporteerd uit een apart entrypoint
met alleen types, `json-meta-client/rfc-types`. Dat bevat de objecten, zoals
`Mailbox`, `ReadableEmail` en `Session`, de capability-gegevens, en de
methode-hulptypes, zoals `MethodGet` en `MethodSet`, waaruit de ingebouwde
capabilities zijn opgebouwd. De types van JSContact (RFC 9553) staan in de
namespace `JSContact`, omdat sommige van hun namen ook namen van JMAP-types
zijn.

Het hoofdentrypoint exporteert ook `JmapRequest`, `JmapResponse`, `Session`,
`StateChange` en de berichttypes van RFC 8887, die een
[eigen transport](../advanced/transports.md#een-transport-schrijven) nodig
heeft.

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

`Request` en `Response` delen hun namen met de globals van Fetch, dus geef ze
bij het importeren een andere naam:

```ts
import type { Request as JmapRequest } from "json-meta-client/rfc-types";

const echo: JmapRequest = {
  using: ["urn:ietf:params:jmap:core"],
  methodCalls: [["Core/echo", { hello: true }, "c1"]],
};
```

Hoe je met deze types contracten bouwt voor een eigen capability, lees je in
[RFC-hulptypes hergebruiken](../advanced/extending.md#rfc-hulptypes-hergebruiken).

### Types van een resultaat

Het resultaat van een methode kan smaller zijn dan het RFC-object: een
`/get`-aanroep die `properties` meegeeft, bevat alleen die eigenschappen. Leid
het type af uit het resultaat zelf:

```ts
const summaries = await client.api.Email.get({
  ids: null,
  properties: ["id", "subject", "receivedAt"],
});

type EmailSummary = (typeof summaries)["list"][number];
```

Voor een `header:`-eigenschap van `Email` geeft `EmailHeaderValue` het type van
de waarde op basis van de naam van de eigenschap. Zie
[Header-eigenschappen](../features/method-calls.md#header-eigenschappen).

```ts
import type { EmailHeaderValue } from "json-meta-client/rfc-types";

// string[] | null
type Unsubscribe =
  EmailHeaderValue<"header:List-Unsubscribe:asURLs">;
```

### Enveloptypes

De [JMAP-hooks](#hooktypes) krijgen deze enveloppen. Het hoofdentrypoint
exporteert ze als `JmapRequest` en `JmapResponse`, en
`json-meta-client/rfc-types` exporteert ze als `Request` en `Response`.

#### `JmapRequest`

<<< ../../../src/rfc-types/core/rfc8620-jmap.ts#jmap-request

#### `Invocation`

<<< ../../../src/rfc-types/core/rfc8620-jmap.ts#invocation

#### `JmapResponse`

<<< ../../../src/rfc-types/core/rfc8620-jmap.ts#jmap-response
