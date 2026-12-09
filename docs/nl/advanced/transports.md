---
sourceHash: 73cb440c7188f071a0c19c3a223e65c6cfa7c767
---

# Transports

Een transport brengt elke [batch](./batching.md) als één JMAP-verzoek naar de
server en neemt het JMAP-antwoord mee terug. Hij kan ook statuswijzigingen van
de server terugbrengen. De client gebruikt HTTP, tenzij je een andere
transport kiest.

## Een transport kiezen

De optie `transport` neemt een transport-factory. De client roept die één keer
aan, bij het aanmaken, dus twee clients delen nooit een verbinding.

| Factory                | Verzoeken                         | Statuswijzigingen                                                    |
| ---------------------- | --------------------------------- | -------------------------------------------------------------------- |
| `httpTransport()`      | HTTP-`POST` naar `apiUrl`         | De event stream                                                      |
| `webSocketTransport()` | Eén gedeelde WebSocket (RFC 8887) | WebSocket-push als de server die ondersteunt, anders de event stream |

::: tip Kies bij voorkeur de HTTP-transport
Gebruik de standaard `httpTransport()`, tenzij je een specifieke reden hebt om
dat niet te doen. Dat is de eenvoudigere en voorspelbaardere keuze. Elke batch
is een gewoon HTTP-verzoek dat je `auth`, hooks en platformtools allemaal
zien. De WebSocket-transport is een langlopende verbinding met meer bewegende
delen: time-outs voor verzoeken, heartbeats, opnieuw verbinden met toenemende
wachttijd, sluiten bij inactiviteit, en authenticatie die per
`WebSocket`-implementatie verschilt. Kies hem alleen als je iets nodig hebt
wat alleen hij biedt, zoals WebSocket-push of één verbinding die door elke
batch wordt gedeeld.
:::

`httpTransport()` is de standaard, dus deze twee clients gedragen zich
hetzelfde:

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

De client wisselt nooit uit zichzelf van transport. Kies je de
WebSocket-transport en kondigt de sessie `urn:ietf:params:jmap:websocket` niet
aan, dan wordt elke batch geweigerd met een `ConfigurationError`.

## De WebSocket-transport

`webSocketTransport()` opent één socket per client, op de URL uit de
capability `urn:ietf:params:jmap:websocket` van de sessie, met het
subprotocol `jmap`. Elke batch van de client deelt hem, ook batches uit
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

De levenscyclus van de socket:

- **Verbinden.** De socket opent bij de eerste batch. Batches die je doet
  terwijl hij verbinding maakt, wachten erop en delen hem daarna.
- **Antwoorden.** Elk JMAP-verzoek draagt een ID, en elk antwoord handelt het
  verzoek met die ID af, dus de server mag in elke volgorde antwoorden. Een
  `RequestError` van de server weigert alleen zijn eigen verzoek, met een
  `JmapError`.
- **Sluiten.** Sluit de socket onverwacht, dan wordt elk verzoek dat nog
  onderweg is geweigerd met een `NetworkError`. De client verstuurt ze niet
  opnieuw, omdat een `/set`-aanroep misschien al is uitgevoerd. De volgende
  batch maakt opnieuw verbinding.
- **Dode sockets.** Krijgt een verzoek binnen `requestTimeoutSeconds`
  (standaard `60`) geen antwoord, of stuurt de server een bericht dat niet te
  parsen is, dan is de socket niet meer te vertrouwen: de transport sluit hem,
  en elk verzoek erop wordt geweigerd met een `NetworkError`.
- **Time-out bij inactiviteit.** De socket sluit na `idleSeconds` (standaard
  `60`) zonder verzoeken onderweg en zonder pushabonnement. Geef `Infinity` mee
  om hem open te houden tot de client wordt vrijgegeven.
- **Sessie verversen.** Noemt een ververste sessie een andere WebSocket-URL,
  dan gaan nieuwe batches naar een nieuwe socket. De oude sluit zodra zijn
  verzoeken zijn afgehandeld.

### Authenticatie

De transport past `auth` toe op een verzoek voor de socket-URL en geeft de
resulterende headers door aan `createWebSocket`. Wat er daarna gebeurt, hangt
af van de `WebSocket`-implementatie:

- **Het pakket `ws`** accepteert headers als optie, zoals in het voorbeeld
  hierboven.
- **De globale `WebSocket` van Node** heeft geen headers-optie in zijn
  standaardconstructor; gebruik `ws` als de server een header `Authorization`
  nodig heeft.
- **Browsers** kunnen helemaal geen headers op een WebSocket versturen. Zonder
  `createWebSocket` gebruikt de transport de globale `WebSocket` en verstuurt
  hij geen headers, dus de server moet in plaats daarvan de cookies van de
  browser accepteren. Bearer-tokens en Basic-inloggegevens uit `auth` bereiken
  de socket daar niet.

### Push

Stelt de WebSocket-capability van de sessie `supportsPush` in, dan gebruikt
[`onStateChange`](../features/events.md) dezelfde socket: de transport
verstuurt `WebSocketPushEnable` voor elk gegevenstype en levert elke
`StateChange` af bij je handlers. `onStateChange` is klaar zodra de socket open
is en push erop aanstaat.

RFC 8887 kent geen bevestiging voor `WebSocketPushEnable`, dus een wijziging
die een andere client vlak nadat `onStateChange` klaar is doet, kan nog worden
gemist. Een wijziging die daarna over de socket van dezelfde client wordt
verstuurd, niet.

Zolang iemand geabonneerd is, blijft de socket open na de time-out bij
inactiviteit. RFC 8887 kent geen ping, dus de transport stuurt elke
`heartbeatSeconds` (standaard `30`) een `Core/echo`-heartbeat om een socket op
te merken die ongemerkt is weggevallen, zoals nadat een laptop in slaap is
gegaan. Heartbeats draaien de JMAP-hooks niet.

Valt de socket weg of mist hij een heartbeat, dan krijgen handlers een
`StateChangeError`, en maakt de transport opnieuw verbinding en gaat hij verder
vanaf de laatste `pushState` die de server stuurde. De wachttijd tussen
pogingen verdubbelt van één seconde tot 30 seconden, en wordt pas teruggezet
zodra een nieuwe socket een bericht ontvangt, dus een server die sockets
accepteert en daarna sluit, wordt steeds minder vaak opnieuw geprobeerd.

`pingSeconds` geldt alleen voor de event stream.

Ondersteunt de server geen push, dan komen statuswijzigingen van de event
stream, net als bij HTTP.

### Hooks

`beforeJmapRequest` en `afterJmapResponse` draaien voor elke batch, welke
transport je ook gebruikt. `beforeFetch` en `afterFetch` zien geen
WebSocket-verkeer: alleen het sessieverzoek, blob-overdrachten en de event
stream gaan over HTTP.

## De client sluiten

`client[Symbol.dispose]()` geeft de verbindingen van de client vrij. Verzoeken
die onderweg zijn, ook blob-overdrachten en sessieverzoeken, worden geweigerd
met `CancellationError`, elk `onStateChange`-abonnement eindigt, en de
transport sluit zijn sockets. Latere aanroepen worden ook geweigerd met
`CancellationError`. Een client die met `using` is gedeclareerd, wordt
vrijgegeven zodra hij buiten de scope valt:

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

## Een transport schrijven

Een transport-factory krijgt een `TransportContext` en geeft een `Transport`
terug.

<<< ../../../src/transports/types.ts#transport-factory

De context geeft de transport de authenticatie van de client, en een `fetch`
die ook de fetch-hooks draait en weigert met `HttpError` of `NetworkError`:

<<< ../../../src/transports/types.ts#transport-context

<<< ../../../src/transports/types.ts#transport

<<< ../../../src/transports/types.ts#push-events

Een paar regels waaraan een transport zich moet houden:

- `send` krijgt het verzoek nadat `beforeJmapRequest` heeft gedraaid, en het
  antwoord gaat door `afterJmapResponse`. Envelopvelden die de transport op de
  lijn nodig heeft, zijn zijn eigen zaak.
- `send` krijgt bij elke aanroep de huidige sessie, zodat de transport een
  ververste sessie kan volgen.
- Weiger een afgebroken `send` met `CancellationError`. Het signal hoort bij
  die verzending: het wordt nu afgebroken wanneer de client wordt vrijgegeven,
  maar zie het niet als het einde van de transport. De client geeft de
  transport apart vrij.
- Weiger andere fouten met een subklasse van `JsonMetaError`. Elke andere fout
  maakt de client tot een `CancellationError` als het signal is afgebroken, en
  anders tot een `NetworkError`, met het origineel als `cause`. Een `send` die
  iets anders oplevert dan een JMAP-antwoord, wordt geweigerd met
  `UnknownError`.
- De client roept `subscribe` hooguit één keer aan voor al zijn
  `onStateChange`-handlers, en geeft vrij wat het teruggeeft wanneer de laatste
  vertrekt. Geef `null` terug, of laat `subscribe` weg, om de event stream te
  gebruiken. Geef een promise voor de `Disposable` terug om `onStateChange` te
  laten wachten tot het kanaal klaar is.
- Op een runtime zonder `Symbol.dispose` zoekt de client naar een methode
  `disconnect` in plaats van `[Symbol.dispose]`, op de transport en op wat
  `subscribe` teruggeeft. De types staan beide toe: `Transport` heeft een
  optionele `disconnect`, en `subscribe` mag een `DisposableLike` teruggeven.

Deze transport verstuurt elke batch als HTTP-`POST` met eigen logging, en laat
statuswijzigingen over aan de event stream:

```ts
const loggingTransport: TransportFactory = (context) => ({
  send: async (request, { session, signal }) => {
    console.log(
      "Versturen van",
      request.methodCalls.length,
      "methodeaanroepen",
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
