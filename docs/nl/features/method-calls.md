---
sourceHash: dbca84b104104498c1599f6a429f1d4ab7d748bb
---

# Methodeaanroepen

## Methoden aanroepen

Elke JMAP-methode is een functie op `client.api`. De namen van de entiteit en
de methode komen direct overeen met de naam van de JMAP-methode, dus
`client.api.Mailbox.query()` doet een `Mailbox/query`-aanroep:

```ts
const mailboxes = await client.api.Mailbox.query({
  filter: { role: "inbox" },
});
```

Elke aanroep heeft dezelfde vorm:

```
client.api.<Entity>.<method>(args, options?)
```

De argumenten en het resultaat zijn getypeerd op basis van de
[capabilities](./capabilities.md) waarmee de client is geconfigureerd. Een
client met `"mail"` kent de argumenten die `Email/query` accepteert en de vorm
van het antwoord, terwijl een client zonder `"mail"` helemaal geen
`client.api.Email` heeft.

Heeft een methode geen verplichte argumenten meer zodra de client `accountId`
heeft ingevuld, zoals de meeste `/get`- en `/query`-aanroepen, dan kun je de
argumenten weglaten:

```ts
const identities = await client.api.Identity.get();
```

Dat is hetzelfde als `{}` meegeven. Wil je `options` meegeven zonder
argumenten, geef dan `undefined` als argumenten.

Tijdens het uitvoeren is `client.api` een proxy en bevat dus geen lijst met
methoden. Wel controleert hij de entiteit: een aanroep op een entiteit die
geen geconfigureerde capability declareert (of `core`, die altijd aan staat)
wordt geweigerd met [`UnknownEntityError`](../reference/errors.md) en nooit
verstuurd. Methodenamen op een bekende entiteit worden tijdens het uitvoeren
niet gecontroleerd; de server beantwoordt een onbekende methode met een
`unknownMethod`-fout.

## Account-ID's

De meeste JMAP-methoden nemen een `accountId`. Laat een aanroep die weg, dan
vult de client hem in vanuit de capability waar de methode bij hoort, zoals
`contacts` voor `ContactCard`-aanroepen. Hij gebruikt, in volgorde:

1. Het primaire account van de sessie voor de URN van die capability,
   `session.primaryAccounts[urn]`.
2. Anders het enige account waarvan de `accountCapabilities` die URN noemen.

Noemt geen enkel account de URN, dan wordt de aanroep zonder `accountId`
verstuurd en bepaalt de server hoe hij antwoordt.

Noemen meerdere accounts de URN en geeft de sessie geen primair account, dan
kan de client niet kiezen: alleen die aanroep wordt geweigerd met
`ConfigurationError`, waarvan het bericht de methode en de URN noemt. De
aanroep wordt uit het verzoek gelaten en de rest van de batch gaat gewoon
door. Geef `accountId` mee om zelf een account te kiezen.

Een `accountId` die je meegeeft blijft altijd behouden, en kan een
resultaatverwijzing zijn. Aanroepen in één batch kunnen ook verschillende
accounts gebruiken: de primaire accounts voor e-mail en contacten hoeven
bijvoorbeeld niet hetzelfde te zijn. Voedt het resultaat van de ene aanroep
een andere en moeten beide hetzelfde account gebruiken, geef dan aan één kant
`accountId` mee, of verwijs naar de `accountId` van de andere aanroep:

```ts
const session = await client.session;
const [, sharedAccountId] = Object.keys(session.accounts);

const sharedInbox = client.api.Mailbox.query({
  accountId: sharedAccountId!,
  filter: { role: "inbox" },
});

const sharedMailboxes = await client.api.Mailbox.get({
  // Lees uit het account waarin de zoekopdracht zocht
  accountId: sharedInbox.resultRef("/accountId"),
  ids: sharedInbox.resultRef("/ids"),
});
```

Een paar methoden krijgen nooit een standaardwaarde:

- `Blob/copy`, omdat de `accountId` daarvan de bestemming van de kopie is en
  niets in de aanroep zegt welk account dat moet zijn.
- `Core/echo` en `PushSubscription`-aanroepen, die niet aan een account
  gebonden zijn.

Een [eigen capability](../advanced/extending.md#standaardaccount) kiest haar
standaardwaarden met de instelling `defaultAccount`.

De client kiest het account wanneer de batch wordt verstuurd, nadat de sessie
is geladen. Tot dan heeft de [`$args`](#metadata-van-een-aanroep) van de
aanroep geen `accountId`; daarna wel, net als de verzoeken die
[`beforeJmapRequest`-hooks](../advanced/hooks.md) zien.

## Resultaten ophalen

Elke methodeaanroep geeft een promise terug voor het antwoord van de methode:

```ts
const { ids, total } = await client.api.Email.query({
  filter: { notKeyword: "$seen" },
  calculateTotal: true,
});
```

Aanroepen in dezelfde tick worden in een batch verzameld en samen in één
verzoek verstuurd. Wil je meerdere aanroepen bundelen, doe ze dan allemaal
voordat je op een ervan wacht. Zie [Batching](../advanced/batching.md) voor hoe
dat werkt.

## Eigenschappen selecteren

`/get`-methoden accepteren een optionele lijst `properties`. Geef je er een
mee, dan is elk item van `list` getypeerd met alleen die eigenschappen; zo
niet, dan heeft het de standaardeigenschappen van de methode. `id` zit er
altijd bij, omdat JMAP-servers die teruggeven of erom gevraagd is of niet.

```ts
const recent = client.api.Email.query({ limit: 5 });

const subjects = await client.api.Email.get({
  ids: recent.resultRef("/ids"),
  properties: ["subject", "receivedAt"],
});

for (const email of subjects.list) {
  console.log(email.id, email.subject, email.receivedAt);
  // email.from is een typefout: er is niet om gevraagd
}
```

`Email/get` beperkt ook zijn body-onderdelen. Met `bodyProperties` zijn de
onderdelen in `bodyStructure`, `textBody`, `htmlBody` en `attachments`
getypeerd met alleen de eigenschappen die je noemt:

```ts
const withAttachments = await client.api.Email.get({
  ids: recent.resultRef("/ids"),
  properties: ["attachments"],
  bodyProperties: ["blobId", "name", "type", "size"],
});
```

### Header-eigenschappen

`Email/get` kan ook elk headerveld teruggeven, geparset in een van de vormen
die RFC 8621 sectie 4.1.2 definieert. Noem de eigenschap
`header:{name}:{form}`, en voeg `:all` toe om elk voorkomen van de header te
krijgen in plaats van alleen het laatste. Elke eigenschap is getypeerd op
basis van haar vorm:

| Vorm                 | Waarde                |
| -------------------- | --------------------- |
| `asRaw` (geen vorm)  | `string`              |
| `asText`             | `string`              |
| `asAddresses`        | `EmailAddress[]`      |
| `asGroupedAddresses` | `EmailAddressGroup[]` |
| `asMessageIds`       | `string[] \| null`    |
| `asDate`             | `string \| null`      |
| `asURLs`             | `string[] \| null`    |

Een header zonder `:all` is `null` als de e-mail hem niet heeft. Met `:all` is
de waarde een lijst met één item per voorkomen, die leeg is als de header
ontbreekt.

```ts
const headers = await client.api.Email.get({
  ids: recent.resultRef("/ids"),
  properties: [
    "header:List-Unsubscribe:asURLs",
    "header:Received:asText:all",
    "header:X-Spam-Status",
  ],
});

for (const email of headers.list) {
  const unsubscribe: string[] | null =
    email["header:List-Unsubscribe:asURLs"];
  const received: string[] =
    email["header:Received:asText:all"];
  // Geen vorm betekent asRaw
  const spamStatus: string | null =
    email["header:X-Spam-Status"];
  console.log(unsubscribe, received.length, spamStatus);
}
```

`bodyProperties` accepteert ook `header:`-eigenschappen, op dezelfde manier
getypeerd voor elk body-onderdeel. Bij het aanmaken van een e-mail neemt een
`header:`-eigenschap een waarde van haar vorm, nooit `null`:

```ts
await client.api.Email.set({
  create: {
    draft: {
      mailboxIds: { drafts: true },
      subject: "Weekly update",
      "header:List-Id:asText":
        "Team updates <updates.example.com>",
      "header:Keywords:asText:all": ["status", "weekly"],
    },
  },
});
```

`json-meta-client/rfc-types` exporteert deze waardetypes als
`EmailHeaderForms`. `EmailHeaderValue<Property>` geeft het waardetype voor een
eigenschapsnaam.

## Resultaatverwijzingen

Een resultaatverwijzing geeft een deel van het resultaat van de ene aanroep
door aan de argumenten van een andere, binnen hetzelfde verzoek. De server
lost haar op, dus de tweede aanroep heeft geen extra heen-en-weer nodig. Maak
er een met `resultRef()` en een [JSON Pointer](https://www.rfc-editor.org/rfc/rfc6901)
naar het resultaat van de bronaanroep:

```ts
const unread = client.api.Email.query({
  filter: { notKeyword: "$seen" },
  limit: 10,
});

const unreadEmails = await client.api.Email.get({
  ids: unread.resultRef("/ids"),
  properties: ["subject", "from"],
});
```

In het verzoek vervangt de verwijzing de waarde van het argument, en krijgt
de naam van het argument het voorvoegsel `#`. Dit zijn de argumenten van de
`Email/get`-aanroep hierboven:

```json
{
  "#ids": {
    "name": "Email/query",
    "resultOf": "Email/query::1a2b3c4d",
    "path": "/ids"
  },
  "properties": ["subject", "from"],
  "accountId": "<account-id>"
}
```

`name` is de methode van de bronaanroep, `resultOf` haar methodeaanroep-ID en
`path` de pointer. De server vervangt de verwijzing door de waarde waar ze naar
wijst voordat hij de aanroep uitvoert.

De pointer wordt via de types gecontroleerd tegen het resultaat van de
bronaanroep, inclusief de wildcard `*` die over een array loopt, zoals in
`"/list/*/threadId"`. De waarde waar hij naar wijst wordt gecontroleerd tegen
het type van het argument, dus een pointer naar een getal kan niet worden
meegegeven waar een lijst met ID's wordt verwacht.

Een verwijzing moet een volledig argument op het hoogste niveau zijn, en de
bronaanroep moet in dezelfde batch zitten. Een aanroep die een regel breekt,
wordt geweigerd met [`ResultReferenceError`](../reference/errors.md) voordat
hij wordt verstuurd.

Naar één aanroep kan zo vaak als nodig worden verwezen. Hier voedt één
zoekopdracht zowel de e-mails als hun gemarkeerde zoekfragmenten:

```ts
const filter = { text: "invoice" };
const matches = client.api.Email.query({ filter });

const [found, snippets] = await Promise.all([
  client.api.Email.get({
    ids: matches.resultRef("/ids"),
    properties: ["subject"],
  }),
  client.api.SearchSnippet.get({
    filter,
    emailIds: matches.resultRef("/ids"),
  }),
]);
```

## Aanmaakverwijzingen

Als je objecten aanmaakt met een `/set`-aanroep, geef je elk object een
aanmaak-ID: de sleutel in `create`. Andere aanroepen in hetzelfde verzoek
kunnen naar een object verwijzen voordat het bestaat, door die ID door te geven
aan `createdRef()`, dat `"#"` gevolgd door de ID teruggeeft. Dit voorbeeld maakt
een concept aan en verstuurt het in één verzoek, op basis van de ID van de
map met concepten:

```ts
const draftsMailboxId = (
  await client.api.Mailbox.query({
    filter: { role: "drafts" },
  })
).ids[0]!;
```

```ts
const identity = (await client.api.Identity.get()).list[0]!;

const draft = client.api.Email.set({
  create: {
    hello: {
      keywords: { $draft: true },
      mailboxIds: { [draftsMailboxId]: true },
      from: [
        { name: identity.name, email: identity.email },
      ],
      to: [{ name: null, email: "someone@example.com" }],
      subject: "Hello",
    },
  },
});

void client.api.EmailSubmission.set({
  create: {
    send: {
      // De ID van de e-mail die `draft` aanmaakt
      emailId: draft.createdRef("hello"),
      identityId: identity.id,
    },
  },
});
```

`createdRef()` bestaat alleen op `/set`-aanroepen. De aanmaak-ID wordt
gecontroleerd tegen de sleutels van `create`, zowel in de types als tijdens het
uitvoeren. De server kent een aanmaak-ID alleen zolang hij het verzoek
verwerkt dat hem aanmaakt, dus de aanroep die de verwijzing gebruikt, moet in
dezelfde batch zitten.

Roep `createdRef()` aan voordat je op de `/set`-aanroep wacht, en doe de
aanroepen die hem gebruiken voordat je op iets anders wacht. Het voorbeeld
[Een e-mail versturen](../examples.md#een-e-mail-versturen) brengt dit samen.

RFC 8620 deelt één verzameling aanmaak-ID's tussen alle aanroepen in een
verzoek, van welk type ook. Door batching kan code die niets met elkaar te maken
heeft in hetzelfde verzoek terechtkomen, dus kies aanmaak-ID's die niet botsen,
bijvoorbeeld met een voorvoegsel per functie.

Een aanmaakverwijzing wordt alleen opgelost waar de RFC, of de extensie die
een methode definieert, dat zegt: bijvoorbeeld in de objecten van `create` en
`update` van een `/set`-aanroep, of in `onSuccessUpdateEmail` van
`EmailSubmission/set`. Elders, zoals in de `ids` van een `/get`-aanroep, hangt
het van de server af of ze wordt opgelost. Een resultaatverwijzing naar
`/created/<id>/id` van de `/set`-aanroep werkt overal waar een
resultaatverwijzing werkt.

De client gooit een
[`CreationReferenceError`](../reference/errors.md#creationreferenceerror), of
weigert de aanroep daarmee, wanneer:

- `createdRef()` een ID krijgt die geen sleutel van `create` is.
- `createdRef()` wordt aangeroepen nadat de batch van de `/set`-aanroep is
  verstuurd.
- Een `/set`- of `/copy`-aanroep, of `Email/import`, een aanmaak-ID hergebruikt
  van een eerdere aanroep in dezelfde batch. De aanroep wordt zonder versturen
  geweigerd en de rest van de batch gaat door.

## Updates met patches

Het argument `update` van een `/set`-aanroep neemt per ID een patch-object,
zoals in JMAP. Elke sleutel noemt een eigenschap, en de waarde ervan is de
volledige nieuwe waarde van die eigenschap. Dit haalt de e-mail uit elke andere
map en zet hem in het archief:

```ts
const email = subjects.list[0]!;
const [inbox, archive] = await Promise.all([
  client.api.Mailbox.query({ filter: { role: "inbox" } }),
  client.api.Mailbox.query({ filter: { role: "archive" } }),
]);
const inboxId = inbox.ids[0]!;
const archiveId = archive.ids[0]!;

await client.api.Email.set({
  update: {
    [email.id]: { mailboxIds: { [archiveId]: true } },
  },
});
```

Een waarde `null` verwijdert een eigenschap. De sleutels en waarden zijn
getypeerd, dus een verkeerd gespelde eigenschap of een waarde van het
verkeerde type is een typefout.

### Alleen enkele sleutels wijzigen

Wil je sommige sleutels van een object wijzigen en de rest laten staan, verpak
ze dan in `patch()`. Dit voegt de e-mail toe aan het archief, haalt hem uit de
inbox en markeert hem als gelezen, zonder zijn andere mappen of trefwoorden aan
te raken:

```ts
import { patch } from "json-meta-client";

await client.api.Email.set({
  update: {
    [email.id]: {
      mailboxIds: patch({
        [archiveId]: true,
        [inboxId]: null,
      }),
      keywords: patch({ $seen: true }),
    },
  },
});
```

`null` verwijdert een sleutel. De client verstuurt elke sleutel als het JSON
Pointer-pad dat JMAP verwacht, dus de update die hij verstuurt is:

```json
{
  "mailboxIds/<archive-id>": true,
  "mailboxIds/<inbox-id>": null,
  "keywords/$seen": true
}
```

De client escapet `~` en `/` in elke sleutel als `~0` en `~1`, dus ID's en
trefwoorden kun je gebruiken zoals ze zijn. Omdat de sleutels in een object
staan, behouden ID's uit een variabele hun type, en is een waarde die de map
niet accepteert, zoals `false` in `mailboxIds`, een typefout.

Binnen `patch()` zijn waarden weer volledige waarden. Wil je een niveau dieper
patchen, nest dan nog een `patch()`, zoals in `name: patch({ full: "Jane" })`.

### JSON Pointer-paden

Je kunt de paden ook zelf schrijven. Een sleutel met `/` erin wordt verstuurd
zoals hij is, en de types verwachten hem in zijn geëscapete vorm:

```ts
await client.api.Email.set({
  update: {
    [email.id]: {
      "keywords/$seen": true,
      "keywords/$flagged": null,
    },
  },
});
```

Een pad dat uit een variabele is opgebouwd, zoals ``[`mailboxIds/${archiveId}`]``,
verliest zijn type, omdat TypeScript de sleutel als gewone `string` typeert.
Gebruik in plaats daarvan `patch()`, of [`patchMap()`](../reference/api.md#patchmap),
dat dezelfde paden opbouwt als losstaand patch-object:

```ts
import { patchMap } from "json-meta-client";

await client.api.Email.set({
  update: {
    [email.id]: {
      ...patchMap("mailboxIds", { [archiveId]: true }),
      "keywords/$seen": true,
    },
  },
});
```

Arrays worden altijd in hun geheel vervangen, dus een pad kan niet naar een
plek binnen een array wijzen. Wil je een array wijzigen, verstuur dan de hele
nieuwe array. Dit voegt een adres toe aan de `bcc`-lijst van een identiteit:

```ts
const sender = (await client.api.Identity.get()).list[0]!;

await client.api.Identity.set({
  update: {
    [sender.id]: {
      bcc: [
        ...(sender.bcc ?? []),
        { name: null, email: "archive@example.com" },
      ],
    },
  },
});
```

## Metadata van een aanroep

Elke openstaande aanroep draagt zijn gegevens bij zich, al beschikbaar voordat
hij wordt verstuurd:

- `$id`: de methodeaanroep-ID
- `$method`: de naam van de methode, zoals `"Email/get"`
- `$args`: de argumenten zoals ze worden verstuurd

```ts
const probe = client.api.Core.echo(
  { hello: "world" },
  { id: "probe" },
);

console.log(probe.$id); // "probe"
console.log(probe.$method); // "Core/echo"
console.log(probe.$args); // { hello: "world" }
```

De optie `{ id }` stelt de methodeaanroep-ID voor één aanroep in. Wil je
veranderen hoe de client ID's genereert voor alle aanroepen, configureer dan
[`generateMethodCallId`](../reference/api.md#generatemethodcallid-optioneel).

## Methodefouten

Faalt één methode in een batch, dan wordt alleen die aanroep geweigerd, met een
[`JmapError`](../reference/errors.md) waarvan `type` het JMAP-fouttype is. De
andere aanroepen in de batch worden gewoon afgehandeld:

```ts
import { isJmapError } from "json-meta-client";

const [inboxes, sorted] = await Promise.allSettled([
  client.api.Mailbox.query({ filter: { role: "inbox" } }),
  // Servers weigeren sorteren op een eigenschap die ze niet ondersteunen
  client.api.Email.query({
    sort: [{ property: "size", isAscending: false }],
  }),
]);

if (
  sorted.status === "rejected" &&
  isJmapError(sorted.reason)
) {
  console.error(sorted.reason.type); // bijv. "unsupportedSort"
}
// `inboxes` heeft geen last van de fout
```

De [foutreferentie](../reference/errors.md) noemt elke foutklasse en wanneer
die wordt gegooid.
