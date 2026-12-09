---
sourceHash: 61a6be497748c9ff3a9afa4b596877914f29f04a
---

# Events

## Abonneren

Een JMAP-server kan een melding sturen wanneer gegevens veranderen,
bijvoorbeeld wanneer er een nieuwe e-mail binnenkomt. Abonneer je met
`client.onStateChange()`:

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

    // Ververs de aantallen ongelezen alleen als mappen nieuwe gegevens hebben
    if (
      change.entity === "Mailbox" &&
      change.state !== mailboxState
    ) {
      mailboxState = change.state;
      const mailboxes = await client.api.Mailbox.get({
        properties: ["name", "unreadEmails"],
      });
      for (const { name, unreadEmails } of mailboxes.list) {
        console.log(`${name}: ${unreadEmails} ongelezen`);
      }
    }
  },
);
```

Met de standaard HTTP-transport maakt de client verbinding met de
`eventSourceUrl` van de sessie, een
[event stream](https://www.rfc-editor.org/rfc/rfc8620#section-7.3) die open
blijft. Hij abonneert zich op elk type (`types: "*"`) en houdt de verbinding
open na elke wijziging (`closeafter: "no"`).

De client leest de stream zelf. Hij maakt opnieuw verbinding als de stream
eindigt of het netwerk faalt, en stuurt daarbij `Last-Event-ID` mee als de
server de events een `id` heeft gegeven. Hij wacht de `retry`-tijd van de
server (standaard 2 seconden) voordat hij opnieuw verbinding maakt, en wacht
na opeenvolgende fouten steeds langer, met wat willekeurige spreiding. Komt er
twee ping-intervallen lang niets binnen, dan beschouwt de client de verbinding
als dood en maakt hij opnieuw verbinding.

Weigert de server de verbinding, met een HTTP-fout of een antwoord dat geen
event stream is, dan meldt de client een `StateChangeError` en stopt hij. Elke
fout bereikt je handler als een `StateChangeError`.

::: note
De client leest de stream met `fetch` in plaats van met de ingebouwde
`EventSource` van de browser, omdat `EventSource` geen eigen headers kan
versturen. Zonder die headers zou de event stream de header `Authorization`
niet kunnen meesturen die [`auth`](../reference/api.md#auth) op elk ander
verzoek zet.
:::

`onStateChange()` accepteert een optioneel tweede argument:

- **`signal`**: een `AbortSignal` dat de verbinding sluit wanneer het wordt
  afgebroken. Zie [Afmelden](#afmelden).
- **`pingSeconds`**: hoe vaak, in seconden, de server een ping moet sturen om
  de event stream levend te houden. Standaard `30`. WebSocket-push negeert dit
  en stuurt een eigen heartbeat; zie
  [Transports](../advanced/transports.md#push).

## Pushkanalen

Statuswijzigingen komen binnen via een van twee pushkanalen:

- **WebSocket-push**, als de client `webSocketTransport()` gebruikt en de
  WebSocket-capability van de sessie `supportsPush` instelt. Die deelt de
  socket die de methodeaanroepen vervoert. Zie
  [Transports](../advanced/transports.md#push).
- **De event stream** in alle andere gevallen, zoals hierboven beschreven.

Met de standaard HTTP-transport, de aanbevolen keuze, gebruiken
statuswijzigingen de event stream. Je hebt de WebSocket-transport niet nodig
om ze te ontvangen.

Handlers delen een kanaal. De client opent één WebSocket-pushabonnement voor
allemaal, of één event stream per afwijkende waarde van `pingSeconds`, en
sluit het wanneer de laatste handler vertrekt. Een handler die een fout gooit,
houdt de aflevering aan de andere niet tegen.

## De handler

De handler wordt in Node-stijl aangeroepen, met eerst een fout en dan de
wijziging. Als `error` `null` is, is `change` een `StateChangePayload`:

| Eigenschap         | Type      | Beschrijving                                            |
| ------------------ | --------- | ------------------------------------------------------- |
| `accountId`        | `string`  | Het account waarin de wijziging plaatsvond              |
| `entity`           | `string`  | Het type dat veranderde, zoals `"Email"` of `"Mailbox"` |
| `state`            | `string`  | De nieuwe status van dat type                           |
| `isPrimaryAccount` | `boolean` | Of het account het standaardaccount voor dat type is    |

Een `StateChange`-bericht van een server kan meerdere types in meerdere
accounts tegelijk melden. De client roept de handler één keer aan voor elk type
in elk account.

`isPrimaryAccount` wordt per type bepaald. Het is `true` als een
`Entity/get`-aanroep zonder `accountId` naar dat account zou gaan, volgens
dezelfde regels die de client gebruikt om
[account-ID's in te vullen](./method-calls.md#account-id-s). Is het primaire
account voor e-mail dus A en dat voor contacten B, dan:

- Zijn een `Email`-wijziging in A en een `ContactCard`-wijziging in B
  primair.
- Zijn een `Email`-wijziging in B en een `ContactCard`-wijziging in A dat
  niet.

`isPrimaryAccount` is `false` als het standaardaccount dubbelzinnig zou zijn:
meerdere accounts komen in aanmerking en de sessie geeft geen primair account.

## Reageren op wijzigingen

Een statuswijziging zegt alleen dat er iets veranderd is. Wil je weten wat,
bewaar dan de laatste status die je hebt gezien, geef die als `sinceState` mee
aan de `/changes`-methode van het type, en onthoud daarna de nieuwe `state`:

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
    console.log("Nieuwe e-mail:", email.subject);
  }
});
```

`Email/changes` en `Email/get` worden samen in één verzoek verstuurd, waarbij
de aangemaakte ID's via een
[resultaatverwijzing](./method-calls.md#resultaatverwijzingen) worden
doorgegeven.

## Fouten

Problemen met de stream bereiken de handler als een
[`StateChangeError`](../reference/errors.md), met `change` op `undefined`:

- Een bericht dat de client niet kan lezen, zoals ongeldige JSON, geeft een
  `StateChangeError` waarvan `cause` de parseerfout is. De aflevering gaat
  verder met het volgende bericht.
- Een mislukte verbinding geeft een `StateChangeError` waarvan `cause` een
  `HttpError` is, als de server antwoordt met een foutstatus of een antwoord
  dat geen event stream is, of een `NetworkError`, als het verzoek niet kon
  worden gedaan.

```ts
import { isHttpError } from "json-meta-client";

await client.onStateChange((error, _change) => {
  if (
    error &&
    isHttpError(error.cause) &&
    error.cause.status === 401
  ) {
    console.error(
      "Log opnieuw in om wijzigingen te blijven ontvangen",
    );
  }
});
```

Sluit je de verbinding zelf, met het signal of door het abonnement vrij te
geven, dan wordt dat niet als fout gemeld.

## Opnieuw verbinden

Valt de verbinding weg, dan maakt de stream automatisch opnieuw verbinding.
Elke nieuwe verbinding is een nieuw verzoek dat opnieuw door
[`auth`](../reference/api.md#auth) en de
[fetch- en event source-hooks](../advanced/hooks.md) gaat, dus een callback die
inloggegevens ververst, houdt de stream geauthenticeerd.

Antwoordt de server op een verbinding met HTTP `204 No Content`, dan stopt de
stream en maakt hij geen nieuwe verbinding.

WebSocket-push meldt een weggevallen socket aan de handler als een
`StateChangeError`, maakt daarna met toenemende wachttijd opnieuw verbinding
en gaat verder vanaf de laatste `pushState` die de server stuurde.

## Afmelden

`onStateChange()` levert een `Disposable` op. Geef die vrij om de verbinding te
sluiten. Met een `using`-declaratie gebeurt dat aan het einde van de scope:

```ts
async function watchFor(ms: number) {
  using _subscription = await client.onStateChange(
    (error, change) => {
      if (!error) console.log(change.entity, change.state);
    },
  );
  await new Promise((resolve) => setTimeout(resolve, ms));
} // De verbinding sluit hier
```

Geef je de client vrij met `client[Symbol.dispose]()`, dan eindigt elk
abonnement. Je kunt er ook één direct sluiten, of met een abort signal:

```ts
subscription[Symbol.dispose]();

const controller = new AbortController();
await client.onStateChange(() => {}, {
  signal: controller.signal,
});
controller.abort();
```
