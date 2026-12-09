---
sourceHash: b8bc374f16b03610a24bf78ff783ca4da4b57d6a
---

# Capabilities

## Wat een capability is

In JMAP is een capability een URN die een verzameling functies benoemt, zoals
`urn:ietf:params:jmap:mail` voor e-mail. In json-meta-client is een capability
die URN samen met de entiteiten die ze definieert en de types van hun
methoden. Elke capability die je configureert, voegt haar entiteiten toe aan
`client.api`, met getypeerde argumenten en resultaten.

## Capabilities inschakelen

Geef de capabilities die je app gebruikt mee in de optie `capabilities`:

```ts
import { JsonMetaClient } from "json-meta-client";

const mailClient = new JsonMetaClient({
  sessionUrl: "https://jmap.example.com/.well-known/jmap",
  auth: "<token>",
  capabilities: ["mail", "submission", "vacationResponse"],
});
```

De ingebouwde capabilities configureer je met hun naam:

| Naam                      | URN                                        | Voegt toe                                     |
| ------------------------- | ------------------------------------------ | --------------------------------------------- |
| `"mail"`                  | `urn:ietf:params:jmap:mail`                | `Mailbox`, `Thread`, `Email`, `SearchSnippet` |
| `"submission"`            | `urn:ietf:params:jmap:submission`          | `Identity`, `EmailSubmission`                 |
| `"vacationResponse"`      | `urn:ietf:params:jmap:vacationresponse`    | `VacationResponse`                            |
| `"mdn"`                   | `urn:ietf:params:jmap:mdn`                 | `MDN`                                         |
| `"smime"`                 | `urn:ietf:params:jmap:smimeverify`         | S/MIME-eigenschappen op `Email`               |
| `"blob"`                  | `urn:ietf:params:jmap:blob`                | Meer `Blob`-methoden                          |
| `"contacts"`              | `urn:ietf:params:jmap:contacts`            | `AddressBook`, `ContactCard`                  |
| `"quota"`                 | `urn:ietf:params:jmap:quota`               | `Quota`                                       |
| `"sharing"`               | `urn:ietf:params:jmap:principals`          | `Principal`, `ShareNotification`              |
| `"sieve"`                 | `urn:ietf:params:jmap:sieve`               | `SieveScript`                                 |
| `"community:maskedEmail"` | `https://www.fastmail.com/dev/maskedemail` | `MaskedEmail`                                 |

::: note
Namen met het voorvoegsel `community:` zijn capabilities die niet in een
IETF-RFC zijn gedefinieerd. Ze komen van een serverleverancier of een
specificatie uit de community, en hun URN is vaak een URL in plaats van een
`urn:ietf:params:jmap:`-URN. `"community:maskedEmail"` ondersteunt
bijvoorbeeld de specificatie
[Masked Email van Fastmail](https://www.fastmail.com/dev/maskedemail).
:::

De [referentie van capabilities](../reference/capabilities.md) noemt elke
entiteit en methode die ze toevoegen.

`core` (`urn:ietf:params:jmap:core`) staat altijd aan, dus `Core/echo`,
`Blob/copy` en de `PushSubscription`-methoden zijn op elke client beschikbaar
zonder iets te configureren.

Namen zijn hoofdlettergevoelig. Een onbekende naam is een typefout, en tijdens
het uitvoeren gooit de constructor een
[`CapabilityConfigurationError`](../reference/errors.md).

Je kunt ingebouwde namen combineren met capabilities die je zelf definieert met
[`defineCapability()`](../advanced/extending.md#een-capability-definieren), door
het capability-object in dezelfde array mee te geven.

### S/MIME

`"smime"` voegt zelf geen methoden toe. Ze breidt `mail` uit: daarmee verstuurt
elke `Email`- en `SearchSnippet`-aanroep ook de URN voor S/MIME-verificatie, is
`Email/get` getypeerd met de `smime*`-eigenschappen uit RFC 9219, en accepteren
`Email/query`, `Email/queryChanges` en `SearchSnippet/get` de filtervoorwaarden
`hasSmime` en `hasVerifiedSmime`. Een client zonder `"smime"` weigert die
eigenschappen en voorwaarden op typeniveau.

Omdat ze `mail` uitbreidt, heeft `"smime"` die nodig. Configureer je `"smime"`
zonder `"mail"`, dan gooit de constructor een `CapabilityConfigurationError`.

```ts
const smimeClient = new JsonMetaClient({
  sessionUrl: "https://jmap.example.com/.well-known/jmap",
  auth: "<token>",
  capabilities: ["mail", "smime"],
});

const signed = smimeClient.api.Email.query({
  filter: { hasVerifiedSmime: true },
});

void smimeClient.api.Email.get({
  ids: signed.resultRef("/ids"),
  properties: ["subject", "smimeStatus"],
});
```

## De array `using`

Elk JMAP-verzoek noemt de capabilities die het gebruikt in zijn array
`using`. De client stelt die voor je samen op basis van de aanroepen in elke
batch:

- Hij bevat altijd `urn:ietf:params:jmap:core`.
- Hij voegt de URN toe van elke capability die een entiteit declareert die de
  batch aanroept. Een entiteit die door meer dan één geconfigureerde capability
  wordt gedeclareerd, voegt al hun URN's toe: een `Blob`-aanroep op een client
  met `"blob"` verstuurt zowel de core- als de blob-URN, en een `Email`-aanroep
  op een client met `"smime"` verstuurt zowel de mail- als de S/MIME-URN.
- Hij voegt de URN's toe waarvan een capability afhangt. `MDN/send` werkt
  e-mails bij, dus `"mdn"`-aanroepen versturen ook de mail-URN.
- Elke URN komt één keer voor, hoeveel aanroepen hem ook nodig hebben.

Een batch met alleen `Mailbox`-aanroepen verstuurt dus deze array `using`, ook
op een client waarop ook `"submission"` is geconfigureerd:

```json
["urn:ietf:params:jmap:core", "urn:ietf:params:jmap:mail"]
```

## Ondersteuning door de server controleren

Servers ondersteunen niet allemaal hetzelfde. De eerste keer dat de client de
sessie laadt, vergelijkt hij de geconfigureerde capabilities met wat de server
aankondigt. Een geconfigureerde URN die noch in `session.capabilities` noch in
de `accountCapabilities` van een account staat, wordt gemeld als een
`ConfigurationError` die de ontbrekende URN's noemt.

De fout gaat naar de optie
[`onWarning`](../reference/api.md#onwarning-optioneel) van de client, die
standaard `console.warn` is. Het is alleen een waarschuwing: de client blijft
werken, en aanroepen die een ontbrekende capability nodig hebben, worden door
de server geweigerd.

Beide plekken tellen, omdat sommige servers een capability alleen aankondigen
op de accounts die haar kunnen gebruiken. Stalwart noemt bijvoorbeeld
`urn:stalwart:jmap` in `accountCapabilities`, maar niet in de `capabilities`
van de sessie.

## Gegevens van een capability lezen

Veel capabilities hebben gegevens: limieten en instellingen die de server in de
sessie publiceert. De client typeert ze voor elke geconfigureerde capability:

- `session.capabilities[urn]` bevat gegevens voor de hele server.
- De `accountCapabilities[urn]` van elk account, onder `session.accounts`,
  bevatten de gegevens voor dat account.

Beide zijn `Partial`, omdat de server een capability die je hebt
geconfigureerd misschien niet ondersteunt, of alleen voor sommige accounts.
Controleer op `undefined` voordat je een waarde leest:

```ts
const session = await client.session;

const core =
  session.capabilities["urn:ietf:params:jmap:core"];
if (core) {
  console.log(
    `Uploads mogen tot ${core.maxSizeUpload} bytes groot zijn`,
  );
}

const mailAccountId =
  session.primaryAccounts["urn:ietf:params:jmap:mail"];
const mailDetails = mailAccountId
  ? session.accounts[mailAccountId]?.accountCapabilities[
      "urn:ietf:params:jmap:mail"
    ]
  : undefined;
if (mailDetails) {
  console.log(
    `Mappen kunnen ${mailDetails.maxMailboxDepth ?? "onbeperkt veel"} niveaus diep genest worden`,
  );
}
```
