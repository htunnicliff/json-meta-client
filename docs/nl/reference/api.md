---
sourceHash: bbc96b3facc967a1ce767a561857b3e3381f4aac
outline: [2, 3]
---

# API

## `new JsonMetaClient()`

<!--@include: ../../snippets/full-client.md -->

- Parameters: [`Config`](#config)
- Geeft terug: `JsonMetaClient`

## `Config`

### `sessionUrl`

Een `string` of een `URL`-instantie voor het sessie-endpoint van een
JMAP-server.

```ts {2}
new JsonMetaClient({
  sessionUrl: "https://<something>/.well-known/jmap",
  auth: "<token>",
  capabilities: ["mail"],
});
```

### `auth`

Voor authenticatie met een **bearer token**: een `string` met een bearer
token.

```ts {3}
new JsonMetaClient({
  sessionUrl: "https://<something>/.well-known/jmap",
  auth: "<token>",
  capabilities: ["mail"],
});
```

Voor **basic**-authenticatie: een object met de eigenschappen `username` en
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

Voor andere manieren van authenticeren: een functie die elk uitgaand verzoek
aanpast.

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

Een array van de JMAP-capabilities die deze client gebruikt.

Elke capability declareert entiteiten en hun methoden. Een capability hier
noemen maakt die methoden beschikbaar op `client.api`, met hun types.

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

Welke capabilities standaard worden ondersteund, zie je in de
[lijst met ingebouwde capabilities](./capabilities.md#ingebouwd).

### `generateMethodCallId` (optioneel)

Gebruik een synchrone functie om de ID's van methodeaanroepen voor deze client
te genereren, ook voor aanroepen via `client.isolated()`. Ze krijgt de naam van
de JMAP-methode, zoals `Email/query`, en moet een string teruggeven. ID's moeten
uniek zijn binnen een verzoek. Een methodeaanroep met een expliciete `{ id }`
slaat de generator over.

Zonder deze optie gebruikt de client de methodenaam, gevolgd door `::` en acht
willekeurige hexadecimale cijfers.

```ts
let nextId = 0;

new JsonMetaClient({
  sessionUrl: "https://<something>/.well-known/jmap",
  auth: "<token>",
  capabilities: ["mail"],
  generateMethodCallId: () => `call-${++nextId}`,
});
```

### `transport` (optioneel)

Een transport-factory die het transport van de client aanmaakt. Het transport
vervoert JMAP-verzoeken en eventueel statuswijzigingen. Standaard is dat
`httpTransport()`, de aanbevolen keuze. `webSocketTransport()` gebruikt in
plaats daarvan het JMAP-WebSocket-subprotocol, ten koste van een ingewikkelder
verbinding om te beheren. Meer hierover lees je in de
[gids over transports](../advanced/transports.md#een-transport-kiezen).

```ts {7}
import { webSocketTransport } from "json-meta-client";

new JsonMetaClient({
  sessionUrl: "https://<something>/.well-known/jmap",
  auth: "<token>",
  capabilities: ["mail"],
  transport: webSocketTransport({ idleSeconds: 30 }),
});
```

### `onWarning` (optioneel)

Een functie die problemen ontvangt waar de client omheen kan werken, als
[`JsonMetaError`](./errors.md#jsonmetaerror). Op dit moment is de enige
waarschuwing een [`ConfigurationError`](./errors.md#configurationerror) die de
geconfigureerde capabilities noemt die de server niet aanbiedt (zie
[Ondersteuning door de server controleren](../features/capabilities.md#ondersteuning-door-de-server-controleren)).
Standaard is dat `console.warn`. Gebruik de optie om waarschuwingen naar je
eigen logger te sturen, of geef een functie mee die niets doet om ze te
onderdrukken.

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

### `hooks` (optioneel)

Meer over hoe hooks werken lees je in de [gids over hooks](../advanced/hooks.md).

Elke hook-optie accepteert een _array_ van een of meer functies die na elkaar
worden uitgevoerd.

JMAP-hooks krijgen `jmapRequest` en, voor `afterJmapResponse`, `jmapResponse`.
Dat zijn JMAP-enveloppen. Fetch- en event-source-hooks krijgen `httpRequest`
en, voor de after-hooks, `httpResponse`. Dat zijn instanties van `Request` en
`Response` uit Fetch.

#### `hooks.beforeFetch`

Wordt uitgevoerd voor elk fetch-verzoek (zoals sessie, JMAP, blob).

Gebruik deze hook om een fetch-[`Request`](https://developer.mozilla.org/nl/docs/Web/API/Request)
aan te passen voordat het wordt verstuurd.

<<< ../../../src/types.ts#hook-before-fetch

#### `hooks.afterFetch`

Wordt uitgevoerd voor elk fetch-verzoek (zoals sessie, JMAP, blob).

Gebruik deze hook om een fetch-[`Response`](https://developer.mozilla.org/nl/docs/Web/API/Response)
aan te passen nadat het is ontvangen.

<<< ../../../src/types.ts#hook-after-fetch

#### `hooks.beforeJmapRequest`

Gebruik deze hook om een [`JmapRequest`](./types.md#jmaprequest)-object aan
te passen.

<<< ../../../src/types.ts#hook-before-jmap-request

#### `hooks.afterJmapResponse`

Gebruik deze hook om een [`JmapResponse`](./types.md#jmapresponse)-object aan
te passen.

<<< ../../../src/types.ts#hook-after-jmap-response

#### `hooks.beforeEventSourceConnect`

Gebruik deze hook om het fetch-[`Request`](https://developer.mozilla.org/nl/docs/Web/API/Request)
waarmee een event source verbinding maakt aan te passen voordat het wordt
verstuurd. Hij heeft dezelfde signatuur als
[`hooks.beforeFetch`](#hooks-beforefetch).

<<< ../../../src/types.ts#hook-before-event-source-connect

#### `hooks.afterEventSourceConnect`

Gebruik deze hook om de fetch-[`Response`](https://developer.mozilla.org/nl/docs/Web/API/Response)
te bekijken die binnenkomt wanneer een event source verbinding maakt, zoals om
de headers ervan te lezen. De hook kan het antwoord niet vervangen, en hij
moet de body ongelezen laten zodat de client er events uit kan streamen.

<<< ../../../src/types.ts#hook-after-event-source-connect

## `.api`

De getypeerde API voor JMAP-methodeaanroepen. Elke JMAP-methode
`Entity/method` is een functie op `client.api.Entity.method`:

| JMAP                    | Gebruik                                  |
| ----------------------- | ---------------------------------------- |
| `Email/query`           | `client.api.Email.query(args)`           |
| `Mailbox/get`           | `client.api.Mailbox.get(args)`           |
| `Identity/queryChanges` | `client.api.Identity.queryChanges(args)` |

Een methode zonder verplichte argumenten, nadat de client `accountId` heeft
ingevuld, kun je zonder argumenten aanroepen, zoals `client.api.Mailbox.get()`.

`.api` is een [`Proxy`](https://developer.mozilla.org/nl/docs/Web/JavaScript/Reference/Global_Objects/Proxy)
die de entiteit, methode en argumenten van elke aanroep vastlegt. Zie de
[gids over methodeaanroepen](../features/method-calls.md).

## `.session`

Een getter die een promise voor de [`ClientSession`](./types.md#clienttypes)
teruggeeft. De eerste keer lezen haalt de sessie op van `sessionUrl`; latere
keren geven dezelfde gecachete promise terug, dus ze doen geen verzoek.

**Geeft terug:** een promise voor de `ClientSession`. Die wordt afgewezen met
een [fout](./errors.md) als de sessie niet kan worden opgehaald.

```ts
const session = await client.session;

console.log(session.username, session.apiUrl);
```

De cache bewaart de promise, niet alleen een geslaagd resultaat: mislukt de
eerste fetch, dan wordt elke keer lezen van `.session`, en elke methodeaanroep
die de sessie nodig heeft, afgewezen met dezelfde fout totdat
[`refreshSession()`](#refreshsession) wordt aangeroepen.

Wanneer een sessie voor het eerst laadt, vergelijkt de client de
geconfigureerde capabilities met de URN's die de server aanbiedt in
`capabilities` en in de `accountCapabilities` van elk account. Een
geconfigureerde URN die op geen van beide plekken staat, wordt aan
[`onWarning`](#onwarning-optioneel) doorgegeven als een
[`ConfigurationError`](./errors.md#configurationerror), die hem standaard logt
met `console.warn`. De sessie wordt nog steeds geladen. Zie
[Ondersteuning door de server controleren](../features/capabilities.md#ondersteuning-door-de-server-controleren).

## `.refreshSession()`

Haalt de sessie opnieuw op en vervangt de gecachete promise, zodat latere keren
lezen van [`.session`](#session) en latere batches de nieuwe sessie gebruiken.

**Geeft terug:** een promise voor de nieuwe `ClientSession`. Die wordt
afgewezen met een [fout](./errors.md) als de sessie niet kan worden opgehaald.

```ts
const refreshed = await client.refreshSession();

console.log(refreshed.state);
```

Roep de methode aan wanneer de server een nieuwe sessiestatus meldt, zoals
wanneer de `sessionState` van een methodeantwoord verschilt van de `state` van
de gecachete sessie. De methode is aan de client gebonden, dus je kunt haar als
callback meegeven.

## `.blob.upload()` / `.blob.download()`

Dragen binaire gegevens over via de `uploadUrl` en `downloadUrl` van de sessie.
Anders dan methodeaanroepen hebben ze allebei een expliciete `accountId`
nodig. Zie de [gids over blobs](../features/blobs.md).

### `.blob.upload()`

| Parameter          | Type       | Beschrijving                      |
| ------------------ | ---------- | --------------------------------- |
| `body`             | `BodyInit` | De gegevens om te uploaden        |
| `params.accountId` | `string`   | Het account waarnaar de blob gaat |

**Geeft terug:** een promise voor het uploadresultaat van de server:
`accountId`, `blobId`, `type` en `size`. Die wordt afgewezen met een
[fout](./errors.md) als de upload mislukt.

De body wordt verstuurd als body van een `POST`-verzoek. Een `Blob`- of
`File`-body stuurt zijn eigen `type` mee als `Content-Type`.

```ts
const accountId = (await client.session).primaryAccounts[
  "urn:ietf:params:jmap:mail"
]!;

const uploaded = await client.blob.upload(
  new Blob(["Hallo, wereld!"], { type: "text/plain" }),
  { accountId },
);

console.log(uploaded.blobId, uploaded.size);
```

### `.blob.download()`

| Parameter          | Type     | Beschrijving                                   |
| ------------------ | -------- | ---------------------------------------------- |
| `params.accountId` | `string` | Het account dat de blob bevat                  |
| `params.blobId`    | `string` | De blob om te downloaden                       |
| `params.type`      | `string` | Het `Content-Type` om de server om te vragen   |
| `params.name`      | `string` | De bestandsnaam die de server moet voorstellen |

**Geeft terug:** een promise voor de Fetch-`Response`, met de body nog
ongelezen. Die wordt afgewezen met een [fout](./errors.md) als de download
mislukt.

Elke parameter vult de bijbehorende variabele in de `downloadUrl` van de
sessie.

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

Abonneert op statuswijzigingen en roept een handler aan voor elk gewijzigd
entiteitstype in elk account. Wijzigingen komen binnen via WebSocket-push als
de client [`webSocketTransport()`](#websockettransport) gebruikt en de server
dat ondersteunt, en anders via de event stream van de server. Handlers delen
verbindingen: één WebSocket-push-abonnement, of één event stream per
verschillende `pingSeconds`. Zie de [gids over events](../features/events.md).

| Parameter             | Type                   | Beschrijving                                                           |
| --------------------- | ---------------------- | ---------------------------------------------------------------------- |
| `handler`             | `OnStateChangeHandler` | Wordt aangeroepen met elke wijziging, of met een fout                  |
| `options.signal`      | `AbortSignal`          | Optioneel. Beëindigt dit abonnement wanneer het wordt afgebroken       |
| `options.pingSeconds` | `number`               | Optioneel. Hoe vaak de event stream moet pingen. Standaard is dat `30` |

**Geeft terug:** een promise voor een `Disposable`. Die opruimen beëindigt het
abonnement, en de verbinding sluit wanneer er geen handler meer over is. De
promise wordt afgewezen met een [fout](./errors.md) als het abonnement niet kan
worden gestart.

De handler krijgt `(null, change)` voor elke wijziging, waarbij `change` een
[`StateChangePayload`](./types.md#eventtypes) is, of `(error, undefined)` als
de verbinding mislukt of een bericht niet kan worden gelezen. Fouten zijn altijd
een [`StateChangeError`](./errors.md#statechangeerror) en sluiten het
abonnement niet; de verbinding probeert het zelf opnieuw.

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

De client abonneert op elk type en houdt de event stream na elke wijziging open
(`closeafter=no`). Op runtimes zonder `Symbol.dispose` heet de methode van het
teruggegeven object in plaats daarvan `disconnect`.

## `.cancelBatch()`

Wijst elke methodeaanroep af die in de huidige batch van de client wacht, met
een [`CancellationError`](./errors.md#cancellationerror), en laat de batch
vallen zodat hij nooit wordt verstuurd.

**Geeft** niets terug.

```ts
const cancelled = client.api.Mailbox.get({ ids: null });
client.cancelBatch();

await cancelled.catch((error: unknown) =>
  console.log(error),
);
```

Een batch die al is verstuurd, blijft ongemoeid, net als batches die via
[`.isolated()`](#isolated) zijn gemaakt; die hebben hun eigen functie `cancel`.
De methode is aan de client gebonden. Zie
[Annuleren](../advanced/batching.md#annuleren).

## `.isolated()`

Voert een callback uit met een eigen `api`, waarvan de methodeaanroepen apart
worden gebundeld van `client.api` en van elke andere geïsoleerde `api`.
Gebruik hem om een groep aanroepen in een eigen JMAP-verzoek te houden.

| Parameter | Type                 | Beschrijving                                                               |
| --------- | -------------------- | -------------------------------------------------------------------------- |
| `fn`      | `(api, cancel) => R` | Wordt meteen aangeroepen met de geïsoleerde `api` en zijn functie `cancel` |

**Geeft terug:** wat `fn` teruggeeft, ongewijzigd, dus de promise van een
async callback wordt teruggegeven zoals hij is. Een fout die `fn` gooit, wordt
doorgegeven.

```ts
const isolatedMailboxes = client.isolated((api) =>
  api.Mailbox.get({ ids: null }),
);

void client.api.Identity.get({ ids: null });

console.log((await isolatedMailboxes).list.length);
```

Hier worden de twee aanroepen in aparte JMAP-verzoeken verstuurd. `cancel`
werkt als [`.cancelBatch()`](#cancelbatch), maar alleen voor de geïsoleerde
batch. Resultaatverwijzingen kunnen alleen naar aanroepen in dezelfde batch
wijzen, dus een aanroep op een geïsoleerde `api` kan niet verwijzen naar een
aanroep op `client.api`. Zie
[Geïsoleerde wachtrijen](../advanced/batching.md#geisoleerde-wachtrijen).

## `[Symbol.dispose]()`

Geeft de verbindingen van de client vrij. JMAP-verzoeken, blob-overdrachten en
sessieverzoeken die onderweg zijn, worden afgewezen met `CancellationError`,
elk `onStateChange`-abonnement eindigt, en het transport wordt opgeruimd.
Latere methodeaanroepen, blob-overdrachten, sessievernieuwingen en abonnementen
worden afgewezen met `CancellationError`. Op een runtime zonder
`Symbol.dispose` heet deze methode `disconnect`.

## `httpTransport()`

De standaard transport-factory: verstuurt elk JMAP-verzoek als HTTP-`POST`
naar de `apiUrl` van de sessie.

## `webSocketTransport()`

Een transport-factory voor het JMAP-WebSocket-subprotocol (RFC 8887).

::: tip
Kies het standaardtransport [`httpTransport()`](#httptransport), tenzij je het
WebSocket-transport nodig hebt. Zie
[Een transport kiezen](../advanced/transports.md#een-transport-kiezen).
:::

<<< ../../../src/transports/websocket/types.ts#websocket-transport-options

<<< ../../../src/transports/websocket/types.ts#websocket-like

## Openstaande methodeaanroepen

Elke methode op `client.api`, zoals `client.api.Email.get(args)`, geeft een
openstaande methodeaanroep terug: een promise voor de antwoordargumenten van de
methode, met extra leden om naar de aanroep te verwijzen voordat hij klaar is.

| Parameter    | Type     | Beschrijving                                                                                                             |
| ------------ | -------- | ------------------------------------------------------------------------------------------------------------------------ |
| `args`       | `object` | De argumenten van de methode, getypeerd vanuit haar capability                                                           |
| `options.id` | `string` | Optioneel. De ID van de methodeaanroep, gebruikt in plaats van [`generateMethodCallId`](#generatemethodcallid-optioneel) |

**Geeft terug:** een openstaande methodeaanroep. Die wordt vervuld met de
antwoordargumenten van de methode, en afgewezen met een
[`JmapError`](./errors.md#jmaperror) als de server een fout teruggeeft voor de
aanroep, of met een andere [fout](./errors.md) als de aanroep of zijn batch
mislukt.

| Lid                  | Type           | Beschrijving                                                                                                                                         |
| -------------------- | -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `resultRef(pointer)` | `Ref`          | Een resultaatverwijzing naar een pad in het antwoord van deze aanroep                                                                                |
| `createdRef(id)`     | `` `#${id}` `` | Alleen voor `/set`-aanroepen. Een verwijzing naar een object dat deze aanroep aanmaakt                                                               |
| `$id`                | `string`       | De ID van de methodeaanroep                                                                                                                          |
| `$args`              | `object`       | De argumenten zoals verstuurd: namen van resultaatverwijzingen krijgen hun voorvoegsel `#`, en de standaard-`accountId` komt erbij bij het versturen |
| `$method`            | `string`       | De naam van de JMAP-methode, zoals `Email/get`                                                                                                       |

### `resultRef()`

Maakt een resultaatverwijzing volgens RFC 8620 naar de JSON Pointer `pointer`
in het antwoord van deze aanroep. Geef haar in haar geheel mee als argument op
het hoogste niveau van een latere aanroep in dezelfde batch; de client verstuurt
dat argument met het voorvoegsel `#`, en de server vult de waarde in. Pointers
worden gecontroleerd tegen het type van het antwoord, en `*` loopt over elk
element van een array.

```ts
const mailboxQuery = client.api.Mailbox.query({
  filter: { role: "inbox" },
});

const mailboxes = await client.api.Mailbox.get({
  ids: mailboxQuery.resultRef("/ids"),
});

console.log(mailboxes.list[0]!.name);
```

Een aanroep waarvan de verwijzingen de regels van de RFC overtreden, wordt
afgewezen met een [`ResultReferenceError`](./errors.md#resultreferenceerror)
zonder te worden verstuurd. Zie
[Resultaatverwijzingen](../features/method-calls.md#resultaatverwijzingen).

### `createdRef()`

Geeft `` `#${id}` `` terug, de verwijzing die RFC 8620 gebruikt voor een object
dat een `/set`-aanroep aanmaakt, waarbij `id` een sleutel is van het argument
`create` van de aanroep. Gebruik haar overal waar een latere aanroep in dezelfde
batch de ID van dat object verwacht.

```ts
const createMailbox = client.api.Mailbox.set({
  create: { archive: { name: "Archief" } },
});

void client.api.Email.query({
  filter: {
    inMailbox: createMailbox.createdRef("archive"),
  },
});
```

Ze gooit synchroon een
[`CreationReferenceError`](./errors.md#creationreferenceerror) als `create`
zo'n sleutel niet heeft, of als de batch van de aanroep al is verstuurd. Zie
[Aanmaakverwijzingen](../features/method-calls.md#aanmaakverwijzingen).

### `$id`, `$args` en `$method`

Alleen-lezen gegevens van de aanroep, beschikbaar zodra hij is gedaan. `$id`
komt overeen met het derde element van de invocation van de aanroep in het
JMAP-verzoek, wat handig is om verzoeken te herkennen in tests en hooks. Zie
[Metadata van een aanroep](../features/method-calls.md#metadata-van-een-aanroep).

```ts
const identities = client.api.Identity.get({ ids: null });

console.log(identities.$method, identities.$id);
```

## `defineCapability()`

Definieert een capability voor entiteiten en methoden die de bibliotheek niet
ingebouwd heeft. Geef het resultaat mee in [`capabilities`](#capabilities). Zie
de [gids over uitbreiden](../advanced/extending.md).

**Geeft terug:** een object met een methode `withMethods()`, die de
[`Capability`](./types.md#capabilitytypes) teruggeeft. `withMethods()` neemt
geen argumenten, alleen typeargumenten: de methodecontracten, en daarna
optioneel de account- en sessiegegevens.

| Optie            | Type                                | Beschrijving                                                                                            |
| ---------------- | ----------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `urn`            | `string`                            | De URN van de capability, verstuurd in `using`                                                          |
| `entities`       | `string[]`                          | De entiteiten waarvan de capability de methoden declareert                                              |
| `dependsOn`      | `string[]` (optioneel)              | Andere URN's om in `using` mee te sturen met de aanroepen van de capability                             |
| `defaultAccount` | `DefaultAccountSetting` (optioneel) | Welke methoden een standaard-`accountId` krijgen. Weggelaten gebruiken ze allemaal het primaire account |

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

De client controleert elke capability bij het aanmaken, en gooit een
[`CapabilityConfigurationError`](./errors.md#capabilityconfigurationerror)
voor een ongeldige capability, of als twee capabilities dezelfde methode claimen
met verschillende instellingen voor `defaultAccount`.

## `patch()`

Wijzigt alleen enkele sleutels van een object in de `update` van een
`/set`-aanroep. Net als in JMAP is een gewoon object daar de hele nieuwe waarde
van de eigenschap; verpakt in `patch()` wijzigt het alleen de sleutels die het
noemt. Zie
[Alleen enkele sleutels wijzigen](../features/method-calls.md#alleen-enkele-sleutels-wijzigen).

```js
{ mailboxIds: patch({ a: true, b: null }) }
// wordt verstuurd als
{ "mailboxIds/a": true, "mailboxIds/b": null }
```

| Parameter | Type     | Beschrijving                                                                 |
| --------- | -------- | ---------------------------------------------------------------------------- |
| `value`   | `object` | De sleutels om te wijzigen. `null` verwijdert een sleutel, en `patch()` nest |

**Geeft terug:** een markering die de client vóór het versturen omzet in
JSON Pointer-paden, waarbij `~` en `/` in elke sleutel worden geëscapet als
`~0` en `~1`.

## `patchMap()`

Bouwt de patchpaden voor enkele items van een map met ID's als sleutels, zoals
de `mailboxIds` van een e-mail. Zie
[JSON Pointer-paden](../features/method-calls.md#json-pointer-paden).

```js
patchMap("mailboxIds", { a: true, b: null })
// geeft terug
{ "mailboxIds/a": true, "mailboxIds/b": null }
```

| Parameter | Type                    | Beschrijving                                                         |
| --------- | ----------------------- | -------------------------------------------------------------------- |
| `path`    | `string`                | Het pad van de map, zoals `"mailboxIds"`                             |
| `entries` | `Record<string, Value>` | De waarde voor elke sleutel. `null` verwijdert de sleutel uit de map |

**Geeft terug:** een patch met één pad per sleutel. `~` en `/` in een sleutel
worden geëscapet als `~0` en `~1`, zoals JSON Pointer vereist.

### Hoe de types worden gecontroleerd

`patchMap()` controleert `path` en de waarden tegen de patch waarin hij staat.
Binnen de `update` van een `/set`-aanroep is dat het patchtype van de methode,
dus `path` moet een map op dat object zijn, en elke waarde moet er een zijn die
de map accepteert.

Op zichzelf, zoals in een variabele zonder type, heeft hij niets om tegen te
controleren, en is elk `path` een typefout. Geef de variabele een
[`UpdatePatch`](./types.md#jmap-types)-type:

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

## Authenticatie

De optie [`auth`](#auth) accepteert een bearer token als string, een
gebruikersnaam en wachtwoord, of een callback. De client past hem toe op elk
verzoek dat hij verstuurt: sessieontdekking, methodeaanroepen, uploads en
downloads van blobs, en verbindingen met de event stream, inclusief opnieuw
verbinden.

| Waarde van `auth`        | Verstuurt                                                |
| ------------------------ | -------------------------------------------------------- |
| `"<token>"`              | `Authorization: Bearer <token>`                          |
| `{ username, password }` | `Authorization: Basic` met `username:password` als UTF-8 |
| `AuthCallback`           | Wat de callback op het verzoek instelt                   |

Een `AuthCallback` heeft dit type:

```ts
type AuthCallback = (args: {
  request: Request;
}) => void | Promise<void>;
```

Hij krijgt het uitgaande `Request` en past het ter plekke aan. De client wacht
erop voordat hij `beforeFetch`-hooks uitvoert. Gebruik hem voor methoden die de
objectvormen niet dekken, zoals een proxyheader, of om bij elk verzoek een
verse credential te lezen:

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

Gooit de callback een fout of wordt hij afgewezen, dan wordt het verzoek niet
verstuurd en wordt de aanroep afgewezen met een
[`NetworkError`](./errors.md#networkerror) waarvan de `cause` de fout van de
callback is.

De constructor controleert `auth` en gooit een
[`ConfigurationError`](./errors.md#configurationerror) voor een leeg token of
een token van alleen witruimte, een lege gebruikersnaam, of een gebruikersnaam
met `:`, die basic-authenticatie niet kan coderen. Basic-credentials worden als
UTF-8 gecodeerd, dus gebruikersnamen en wachtwoorden met niet-ASCII-tekens
worden ongeschonden verstuurd.
