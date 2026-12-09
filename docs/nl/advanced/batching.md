---
sourceHash: c5eb88cf6a7e6eb62b45062e690ecc15da0a5b38
---

# Batching

Met JMAP kan een client veel methodeaanroepen in één HTTP-verzoek versturen.
De client doet dat voor je: methodeaanroepen die je samen doet, reizen samen,
zodat samenhangend werk één heen-en-weer kost in plaats van meerdere.

## Hoe batching werkt

Elke methodeaanroep komt in een wachtrij in plaats van direct te worden
verstuurd. Zodra de code die draait klaar is met zijn synchrone werk,
verstuurt de client alles in de wachtrij als één JMAP-verzoek, in een
[microtask](https://developer.mozilla.org/en-US/docs/Web/API/HTML_DOM_API/Microtask_guide).

Deze twee aanroepen gebeuren in dezelfde synchrone beurt, dus ze delen één
verzoek:

```ts
const [inboxes, identities] = await Promise.all([
  client.api.Mailbox.query({ filter: { role: "inbox" } }),
  client.api.Identity.get(),
]);
```

Omdat de wachtrij in een microtask wordt verstuurd, gelden een paar regels:

- **Een `await` sluit de batch.** Een aanroep na een `await` draait in een
  latere beurt, nadat de eerdere batch al is vertrokken, dus hij gaat in een
  apart verzoek.
- **Een batch die onderweg is, is gesloten.** Een aanroep die je doet terwijl
  een eerder verzoek nog op zijn antwoord wacht, start een nieuw verzoek. Hij
  wacht niet tot het eerdere klaar is.
- **Verwijzingen blijven binnen een batch.** Een resultaatverwijzing kan alleen
  wijzen naar een eerdere methodeaanroep in dezelfde batch. Een aanroep die naar
  een aanroep uit een andere batch verwijst, wordt geweigerd met
  `ResultReferenceError` en niet verstuurd.

Voordat de eerste batch vertrekt, laadt de client de sessie, die hij daarna in
de cache bewaart. De client vult ook de standaard-`accountId` van elke aanroep
in wanneer de batch wordt verstuurd, dus een aanroep die je doet voordat de
sessie is geladen, krijgt er toch een.

## Code schrijven die goed batcht

Haal het meeste uit batching door de aanroepen die je nodig hebt samen aan te
maken, en alleen te wachten op de resultaten die je gebruikt. Een aanroep
waarvan het resultaat alleen een resultaatverwijzing voedt, heeft helemaal
geen `await` nodig:

```ts
const recent = client.api.Email.query({
  filter: { inMailbox: "<inboxId>" },
  sort: [{ property: "receivedAt", isAscending: false }],
  limit: 10,
});

const { list: recentEmails } = await client.api.Email.get({
  ids: recent.resultRef("/ids"),
  properties: ["subject", "from", "receivedAt"],
});
```

Heb je het resultaat van een aanroep niet nodig, dan kun je de opdracht laten
voorafgaan door `void`, om te laten zien dat de promise bewust wordt
weggegooid. Hier reist het markeren van een e-mail als gelezen mee met het
verzoek dat hem ophaalt:

```ts
void client.api.Email.set({
  update: { "<emailId>": { "keywords/$seen": true } },
});

const { list: openedEmails } = await client.api.Email.get({
  ids: ["<emailId>"],
  properties: ["subject", "bodyValues"],
  fetchAllBodyValues: true,
});
```

Het patroon om te vermijden is op elke aanroep na elkaar wachten. Elke `await`
sluit de batch, dus deze code doet drie keer heen-en-weer waar één keer genoeg
zou zijn:

```ts
// Drie verzoeken, na elkaar
const mailboxQuery = await client.api.Mailbox.query();
const mailboxGet = await client.api.Mailbox.get({
  ids: mailboxQuery.ids,
});
const identityGet = await client.api.Identity.get();
```

De gebundelde versie doet dezelfde aanroepen in één verzoek. De tweede aanroep
leest de ID's van de eerste via een resultaatverwijzing in plaats van erop te
wachten:

```ts
const allMailboxes = client.api.Mailbox.query();

const [mailboxes, senders] = await Promise.all([
  client.api.Mailbox.get({
    ids: allMailboxes.resultRef("/ids"),
  }),
  client.api.Identity.get(),
]);
```

Gebruik `Promise.all` als je meerdere resultaten nodig hebt, zoals hierboven.
Heb je er maar één nodig, wacht dan op die ene aanroep; de andere gaan hoe dan
ook mee.

## Limieten

Servers beperken de grootte van een verzoek. De sessiegegevens van de
core-capability bevatten `maxCallsInRequest`, het maximale aantal
methodeaanroepen in één verzoek, en `maxSizeRequest`, de maximale grootte van
de request-body in bytes. Een verzoek dat een van beide limieten overschrijdt,
faalt in zijn geheel: de server antwoordt met een `limit`-fout op
verzoekniveau, en elke aanroep in de batch wordt geweigerd met een
`HttpError`.

## Gedrag bij fouten

Omdat een batch één HTTP-verzoek is, laat een fout in het verzoek zelf elke
aanroep erin falen. Een fout in één methodeaanroep laat alleen die aanroep
falen:

| Wat er misging                                                                                        | Aanroepen die worden geweigerd | Fout                                           |
| ----------------------------------------------------------------------------------------------------- | ------------------------------ | ---------------------------------------------- |
| Het laden van de sessie, het netwerk, een HTTP-foutstatus of het lezen van het antwoord               | Elke aanroep in de batch       | Dezelfde fout voor elk, zoals `HttpError`      |
| Een `beforeJmapRequest`- of `afterJmapResponse`-[hook](./hooks.md#fouten-in-hooks)                    | Elke aanroep in de batch       | De fout die de hook gooide                     |
| Een methodeaanroep, beantwoord met een `error`-antwoord                                               | Alleen die aanroep             | `JmapError`                                    |
| Een aanroep die een regel voor resultaatverwijzingen breekt, of geen duidelijk standaardaccount heeft | Alleen die aanroep             | `ResultReferenceError` of `ConfigurationError` |

Een aanroep die wordt geweigerd voordat het verzoek vertrekt, zoals in de
laatste rij, wordt uit het verzoek gelaten, en de rest van de batch gaat zonder
hem door. Een batch die faalt, heeft geen invloed op latere batches: de
volgende aanroepen die je doet, worden normaal verstuurd.

Zie de [foutreferentie](../reference/errors.md) voor elke foutklasse.

## Antwoorden koppelen

De server antwoordt met een of meer antwoorden per methodeaanroep, elk
voorzien van de ID van de aanroep. De client koppelt elk antwoord aan zijn
aanroep via die ID, niet via de positie.

Draagt geen enkel antwoord de ID van een aanroep, of zijn de enige antwoorden
met die ID voor een andere methode, dan wordt de aanroep geweigerd met
`MethodCallError`.

::: info
Sommige methoden geven meer dan één antwoord onder dezelfde ID. Zo geeft een
`EmailSubmission/set`-aanroep met `onSuccessDestroyEmail` ook een impliciet
`Email/set`-antwoord voor de e-mails die hij verwijderde. Van de antwoorden die
de ID van een aanroep delen, handelt de client de aanroep af met het antwoord
dat naar zijn methode is genoemd, of met een `error`-antwoord, en negeert hij
de rest.
:::

## Annuleren

`client.cancelBatch()` weigert elke aanroep die nog in de huidige batch wacht
met `CancellationError`, en die batch wordt nooit verstuurd. Omdat een batch
vertrekt zodra het huidige synchrone werk klaar is, kun je alleen aanroepen uit
dezelfde beurt annuleren:

```ts
import { CancellationError } from "json-meta-client";

const draftSearch = client.api.Email.query({
  filter: { text: "<search terms>" },
});

// De zoektermen bleken leeg; laat de batch vallen
client.cancelBatch();

await draftSearch.catch((error: unknown) => {
  if (!(error instanceof CancellationError)) throw error;
});
```

Een verzoek dat al is verstuurd, wordt niet afgebroken, en de aanroepen erin
worden normaal afgehandeld. Annuleren stopt de client ook niet: aanroepen na
`cancelBatch()` gaan zoals gewoonlijk in een nieuwe batch.

## Geïsoleerde wachtrijen

Alle aanroepen via `client.api` delen één wachtrij, dus `cancelBatch()` raakt
ze allemaal. `client.isolated()` geeft je een API met een eigen wachtrij:

```ts
const sidebar = client.isolated((api) => {
  const folders = api.Mailbox.query({
    sort: [{ property: "sortOrder" }],
  });

  return api.Mailbox.get({
    ids: folders.resultRef("/ids"),
    properties: ["name", "unreadEmails"],
  });
});

const { list: sidebarMailboxes } = await sidebar;
```

De callback krijgt:

- `api`, dat werkt zoals `client.api`, met dezelfde capabilities en types.
  Aanroepen die je ermee doet, worden samen gebundeld, los van aanroepen via
  `client.api` of een andere geïsoleerde API, zelfs in dezelfde beurt.
- `cancel`, dat werkt zoals `client.cancelBatch()`, maar alleen voor deze
  wachtrij. `client.cancelBatch()` aanroepen heeft er geen invloed op.

`isolated()` geeft ongewijzigd terug wat de callback teruggeeft. Geef een
openstaande aanroep terug, een object met meerdere, of de promise van een
`async`-callback. Een `async`-callback kan `api` en `cancel` na een `await`
blijven gebruiken, met dezelfde batchregels als `client.api`.

Geïsoleerde wachtrijen helpen wanneer losse onderdelen van een app aanroepen
doen op hun eigen moment, zoals aparte weergaven in een interface. Elk onderdeel
kan zijn eigen openstaande aanroepen annuleren zonder die van een ander weg te
gooien. Bedenk wel dat elke wachtrij haar eigen verzoeken verstuurt, dus
aanroepen die een verzoek zouden kunnen delen, doe je het best via dezelfde
API.
