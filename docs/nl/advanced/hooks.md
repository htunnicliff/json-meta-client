---
sourceHash: 7958a5a4f2f69db7df0649800f2695b41335f77c
---

# Hooks

Met hooks kun je bekijken of veranderen wat de client verstuurt en ontvangt.
Ze werken op twee niveaus: HTTP-hooks zien elk Fetch-`Request` en -`Response`,
en JMAP-hooks zien de JMAP-envelop van het verzoek en het antwoord van elke
batch.

Je configureert hooks één keer, in de optie `hooks` van de client:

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
          "Sessiestatus",
          jmapResponse.sessionState,
        );
        return jmapResponse;
      },
    ],
  },
});
```

De hooks gelden voor elk verzoek dat de client doet, ook voor verzoeken via
[geïsoleerde wachtrijen](./batching.md#geisoleerde-wachtrijen).

## Overzicht van de levenscyclus

Elk HTTP-verzoek van de client doorloopt deze stappen, in volgorde:

1. **`auth`**: de client past de optie [`auth`](../reference/api.md#auth) toe,
   door de header `authorization` te zetten of je callback uit te voeren.
2. **`beforeFetch`**-hooks.
3. **`beforeEventSourceConnect`**-hooks, alleen voor event stream-verbindingen.
4. **`fetch`**: het verzoek wordt verstuurd.
5. **`afterFetch`**-hooks.
6. **Controle van de stream**, alleen voor event stream-verbindingen: tenzij de
   server `204 No Content` antwoordde, moet het antwoord een `200` zijn met
   content type `text/event-stream` en een ongelezen body.
7. **`afterEventSourceConnect`**-hooks, alleen voor gecontroleerde event
   stream-verbindingen.
8. **Statuscontrole**: een antwoord dat niet succesvol is, wordt een
   `HttpError`.
9. **JSON parsen**, voor antwoorden die als JSON worden gelezen: de sessie,
   methodeaanroepen en uploads. Downloads en event streams geven de `Response`
   zelf terug.

Een batch methodeaanroepen voegt JMAP-hooks toe rond zijn HTTP-verzoek:

1. De aanroepen van de batch komen in de wachtrij, de sessie wordt geladen en
   elke aanroep krijgt zijn standaard-`accountId`.
2. **`beforeJmapRequest`**-hooks.
3. De [transport](./transports.md) verstuurt de envelop. Met de standaard
   `httpTransport()` zijn dat de HTTP-stappen hierboven, met een post naar de
   `apiUrl` van de sessie. Met `webSocketTransport()` gaat hij over de socket,
   en draaien er geen HTTP-hooks.
4. **`afterJmapResponse`**-hooks.
5. Elke methodeaanroep wordt afgehandeld met het bijbehorende
   [antwoord](./batching.md#antwoorden-koppelen).

De eerste batch laadt ook de sessie, dus diens eigen HTTP-verzoek, met eigen
`beforeFetch`- en `afterFetch`-hooks, komt vóór de JMAP-hooks van de batch.

## Hooks per transport

`beforeJmapRequest` en `afterJmapResponse` draaien voor elke batch, welke
[transport](./transports.md) je ook gebruikt. De HTTP-hooks draaien alleen voor
HTTP-verzoeken:

| Hook                         | `httpTransport()`                    | `webSocketTransport()`                            |
| ---------------------------- | ------------------------------------ | ------------------------------------------------- |
| `beforeJmapRequest`          | Elke batch                           | Elke batch                                        |
| `afterJmapResponse`          | Elke batch                           | Elke batch                                        |
| `beforeFetch` / `afterFetch` | Sessie, batches, blobs, event stream | Sessie, blobs, event stream (niet de socket)      |
| Event source-hooks           | Event stream                         | Event stream, als de server geen push ondersteunt |

## Algemene regels

Elke hook-optie neemt een array van functies, en de client voert ze één voor
één uit, in de volgorde van de array. Een hook mag `async` zijn: de client
wacht erop voordat hij de volgende uitvoert.

Elke hook krijgt wat de vorige teruggaf, en moet de waarde teruggeven die
vanaf dan wordt gebruikt: het verzoek of antwoord dat hij kreeg, een aangepaste
versie, of een nieuwe. De uitzondering is `afterEventSourceConnect`, die alleen
meekijkt en niets teruggeeft.

## `beforeFetch` / `afterFetch`

De fetch-hooks draaien op elk HTTP-verzoek van de client: de sessie laden, een
batch methodeaanroepen versturen, blobs uploaden en downloaden, en verbinding
maken met de event stream, inclusief elke nieuwe verbinding. WebSocket-verkeer
zien ze niet: met `webSocketTransport()` gaan batches over de socket.

`beforeFetch` krijgt de geauthenticeerde `httpRequest` en geeft het `Request`
terug dat moet worden verstuurd. Headers kun je er direct op zetten. Wil je
iets anders veranderen, geef dan een nieuw `Request` terug dat erop is
gebaseerd.

`afterFetch` krijgt de `httpResponse` en geeft de `Response` terug waarmee de
client verdergaat. Hij draait vóór de statuscontrole en vóór het parsen van de
body, dus hij kan een antwoord herschrijven of repareren. Hij krijgt ook
`httpRequest`, een kopie van het verstuurde verzoek die vóór de fetch is
gemaakt, zodat de body ervan nog kan worden gelezen.

Deze hook probeert een verzoek één keer opnieuw als de server even
onbeschikbaar is:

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

Het herhaalde verzoek heeft de `auth`-header en de wijzigingen van
`beforeFetch` al, en wordt verstuurd met de globale `fetch`, dus de hooks
draaien er niet nog een keer op.

## `beforeJmapRequest` / `afterJmapResponse`

De JMAP-hooks draaien één keer per batch, op de hele envelop in plaats van op
het HTTP-verzoek. Ze draaien niet op andere HTTP-verzoeken, zoals het laden van
de sessie of het overdragen van blobs.

`beforeJmapRequest` krijgt het `jmapRequest` dat op het punt staat verstuurd te
worden, met zijn URN's in `using` en zijn `methodCalls`. Standaard-account-ID's
zijn al ingevuld. Geef de envelop terug die moet worden verstuurd, bijvoorbeeld
met `createdIds` erbij:

```ts
import type { BeforeJmapRequestHook } from "json-meta-client";

const sendCreatedIds: BeforeJmapRequestHook = ({
  jmapRequest,
}) => ({
  ...jmapRequest,
  createdIds: {},
});
```

`afterJmapResponse` krijgt het geparste `jmapResponse`, samen met het
`jmapRequest` dat is verstuurd nadat alle `beforeJmapRequest`-hooks hebben
gedraaid. Hij draait voordat er een methodeaanroep wordt afgehandeld, dus wat
hij teruggeeft, is waarmee de aanroepen worden afgehandeld. Deze hook logt de
methoden in elke batch:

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

Een batch waarvan alle aanroepen vóór het versturen zijn geweigerd, zoals door
[`cancelBatch()`](./batching.md#annuleren), verstuurt geen verzoek en draait
geen JMAP-hooks.

## `beforeEventSourceConnect` / `afterEventSourceConnect`

De event source-hooks draaien op de verbinding die
[`onStateChange()`](../features/events.md#abonneren) opent, elke keer dat die
verbinding maakt, inclusief elke nieuwe verbinding.

`beforeEventSourceConnect` werkt zoals `beforeFetch`, en draait erna. Gebruik
hem voor wijzigingen die alleen de event stream nodig heeft:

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

`afterEventSourceConnect` draait zodra de verbinding is gecontroleerd als open
event stream, na `afterFetch`. Hij draait niet als de server `204 No Content`
antwoordt, of met een antwoord dat geen event stream is. Hij kan het antwoord
bekijken, zoals de headers, maar kan het niet vervangen. Lees de body niet: de
client streamt er events uit zodra de hook klaar is.

```ts
import type { AfterEventSourceConnectHook } from "json-meta-client";

const logConnect: AfterEventSourceConnectHook = ({
  httpResponse,
}) => {
  console.debug(
    "Event stream verbonden",
    httpResponse.headers.get("date"),
  );
};
```

## Fouten in hooks

Wat een fout die in een hook wordt gegooid wordt, hangt af van wanneer de hook
draait:

- **Vóór de fetch**, in `auth`, `beforeFetch` of `beforeEventSourceConnect`,
  verpakt de client de fout in een `NetworkError` waarvan `cause` de
  oorspronkelijke fout is. Een fout die al een van de bibliotheek zelf is, een
  `JsonMetaError`, wordt in plaats daarvan ongewijzigd doorgegeven.
- **Na de fetch**, in `afterFetch` of `afterEventSourceConnect`, wordt de fout
  ongewijzigd doorgegeven.
- **In een JMAP-hook** weigert de fout ongewijzigd elke methodeaanroep in de
  batch.

De fout bereikt datgene wat het verzoek deed: de promise `session`, de
openstaande methodeaanroepen of de promise van de blobmethode. Bij de event
stream krijgt de handler van `onStateChange()` een `StateChangeError` waarvan
`cause` die fout is.

## Recepten

### Loggen

Log elk HTTP-verzoek met zijn status via `afterFetch`, die zowel het verzoek als
het antwoord ziet:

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

Wil je methodeaanroepen loggen in plaats van HTTP-verzoeken, gebruik dan
`afterJmapResponse`, zoals in de hook `logBatch` hierboven.

### Verzoek-ID's en tracing-headers

Voeg in `beforeFetch` een header toe om elk verzoek te labelen, zoals de client
bovenaan deze pagina doet met `x-request-id`. Bij elke nieuwe verbinding van de
event stream draait de hook opnieuw, dus elke verbinding krijgt een eigen ID.

### Request-bodies inspecteren

Wil je het JMAP-verzoek opvangen dat een batch verstuurt, bijvoorbeeld voor
een testsnapshot, lees het dan in `beforeJmapRequest`, waar het al een object
is:

```ts
const sentRequests: unknown[] = [];

const recordRequest: BeforeJmapRequestHook = ({
  jmapRequest,
}) => {
  sentRequests.push(structuredClone(jmapRequest));
  return jmapRequest;
};
```

Wil je in plaats daarvan de ruwe HTTP-body zien, lees dan een kopie in
`beforeFetch`, zoals `await httpRequest.clone().json()`, en geef het origineel
terug. Lees je de body van het oorspronkelijke verzoek, dan blijft er niets
over om te versturen.

### Tokens verversen

Ververs inloggegevens niet in een hook. Geef in plaats daarvan een callback
mee als optie [`auth`](../reference/api.md#auth). Die draait vóór elk
HTTP-verzoek, ook bij nieuwe verbindingen van de event stream, en kan wachten
op het verversen van een token voordat hij de header zet.
