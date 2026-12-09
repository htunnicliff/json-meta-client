---
sourceHash: 336d548a2227cfa6298a304bf3af1fe2ded169ca
---

# Fouten

Elke fout die de bibliotheek aanmaakt, breidt `JsonMetaError` uit, dat zelf
`Error` uitbreidt. Bij elke klasse hoort een type guard, zoals `isHttpError()`,
die een waarde van type `unknown` versmalt; de guards gebruiken `instanceof`,
dus een guard voor een bovenliggende klasse herkent ook de subklassen ervan.
Klassen en guards worden geëxporteerd uit `json-meta-client`.

## Hiërarchie

```
Error
└── JsonMetaError
    ├── ConfigurationError
    │   └── CapabilityConfigurationError
    ├── HttpError
    ├── NetworkError
    ├── JmapError
    ├── MethodCallError
    ├── CancellationError
    ├── StateChangeError
    ├── InvalidUriTemplateError
    ├── ResultReferenceError
    ├── CreationReferenceError
    ├── UnknownEntityError
    └── UnknownError
```

## Foutklassen

### `JsonMetaError`

De basisklasse van elke fout hieronder. Gebruik `isJsonMetaError()` om de
fouten van de bibliotheek te onderscheiden van andere, zoals een `TypeError`
die je eigen code gooit.

- Type guard: `isJsonMetaError()`

### `ConfigurationError`

De configuratie van de client is niet bruikbaar zoals ze is opgegeven, zoals
een ongeldige optie voor de constructor, of een methodeaanroep waarvan het
account niet uit de configuratie en de sessie valt af te leiden. De melding
zegt wat je moet aanpassen.

- Type guard: `isConfigurationError()`

### `CapabilityConfigurationError`

Een subklasse van `ConfigurationError` voor een probleem met de optie
`capabilities`, zoals een onbekende ingebouwde naam of een ongeldige eigen
capability.

| Eigenschap          | Type                | Beschrijving                                      |
| ------------------- | ------------------- | ------------------------------------------------- |
| `givenCapability`   | `unknown`           | De naam of het object van de ongeldige capability |
| `availableBuiltIns` | `readonly string[]` | Elke naam van een ingebouwde capability           |

- Type guard: `isCapabilityConfigurationError()`

### `HttpError`

De server beantwoordde een verzoek met een mislukt HTTP-antwoord. Bevatte het
verzoek een batch, dan wordt elke methodeaanroep erin afgewezen met dezelfde
fout. JMAP-fouten op verzoekniveau komen zo binnen, met hun probleemdetails in
`responseData`.

| Eigenschap     | Type       | Beschrijving                                                             |
| -------------- | ---------- | ------------------------------------------------------------------------ |
| `request`      | `Request`  | Het verstuurde verzoek                                                   |
| `response`     | `Response` | Het antwoord, met de body nog ongelezen                                  |
| `responseData` | `unknown`  | De body, geparset als JSON bij een JSON-contenttype, en anders als tekst |
| `status`       | `number`   | De statuscode van het antwoord                                           |

- Type guard: `isHttpError()`

### `NetworkError`

Een verzoek mislukte zonder bruikbaar HTTP-antwoord, bijvoorbeeld omdat de
server niet bereikbaar was. `cause` bevat de onderliggende fout.

| Eigenschap | Type                   | Beschrijving                                                             |
| ---------- | ---------------------- | ------------------------------------------------------------------------ |
| `request`  | `Request \| undefined` | Het verzoek, of `undefined` als het niet uit de URL kon worden opgebouwd |
| `cause`    | `unknown`              | De oorspronkelijke fout                                                  |

- Type guard: `isNetworkError()`

### `JmapError`

De server beantwoordde een methodeaanroep met een fout op methodeniveau
(RFC 8620 sectie 3.6.2). Alleen die methodeaanroep wordt afgewezen; de andere
in de batch worden afgehandeld op basis van hun eigen antwoorden.

| Eigenschap     | Type                      | Beschrijving                                                |
| -------------- | ------------------------- | ----------------------------------------------------------- |
| `type`         | `string`                  | Het fouttype, zoals `invalidArguments`                      |
| `detail`       | `string \| undefined`     | De beschrijving van de server                               |
| `status`       | `number \| undefined`     | Een statuscode, als de server die meestuurde                |
| `limit`        | `string \| undefined`     | De overschreden limiet, bij limietfouten                    |
| `methodCallId` | `string \| undefined`     | Een ID van een methodeaanroep, als de server die meestuurde |
| `instance`     | `string \| undefined`     | Een URI voor dit voorval, als de server die meestuurde      |
| `methodCall`   | `MethodCall \| undefined` | De `method`, `args` en `id` van de afgewezen aanroep        |

De statische methode `JmapError.isProblemDetails(value)` controleert of een
waarde een `type` van het type string heeft, de vorm van probleemdetails.
Gebruik haar om de `responseData` van een `HttpError` te lezen.

- Type guard: `isJmapError()`

### `MethodCallError`

Het antwoord van de server op een methodeaanroep kon niet aan de aanroep worden
gekoppeld of niet worden begrepen, dus de client kan hem niet afhandelen met een
resultaat of een `JmapError`.

| Eigenschap     | Type         | Beschrijving                               |
| -------------- | ------------ | ------------------------------------------ |
| `methodCall`   | `MethodCall` | De `method`, `args` en `id` van de aanroep |
| `responseData` | `unknown`    | De antwoordargumenten, als die er waren    |

- Type guard: `isMethodCallError()`

### `CancellationError`

Een methodeaanroep werd geannuleerd voordat zijn batch werd verstuurd,
bijvoorbeeld met [`cancelBatch()`](./api.md#cancelbatch), of een verzoek was
nog onderweg toen de client werd [opgeruimd](./api.md#symbol-dispose).

- Type guard: `isCancellationError()`

### `StateChangeError`

Een probleem met een abonnement op statuswijzigingen. De fout wordt aan de
handler van [`onStateChange()`](./api.md#onstatechange) doorgegeven in plaats
van gegooid, en `cause` bevat de onderliggende fout.

- Type guard: `isStateChangeError()`

### `InvalidUriTemplateError`

Een URL-template uit de sessie, zoals `uploadUrl` of `downloadUrl`, mist een
variabele die de client moet invullen. Dit wijst meestal op een server die zich
niet aan RFC 8620 houdt.

| Eigenschap            | Type                     | Beschrijving                                    |
| --------------------- | ------------------------ | ----------------------------------------------- |
| `uriTemplate`         | `string`                 | De template uit de sessie                       |
| `givenParameters`     | `Record<string, string>` | De waarden die de client probeerde in te vullen |
| `availableParameters` | `readonly string[]`      | De variabelen die de template wel bevat         |

- Type guard: `isInvalidUriTemplateError()`

### `ResultReferenceError`

Een methodeaanroep gebruikt een resultaatverwijzing op een manier die RFC 8620
sectie 3.7 niet toestaat. De aanroep wordt afgewezen voordat hij wordt
verstuurd, en de rest van de batch gaat door.

| Eigenschap   | Type         | Beschrijving                      |
| ------------ | ------------ | --------------------------------- |
| `reason`     | `string`     | Welke regel de aanroep overtreedt |
| `methodCall` | `MethodCall` | De afgewezen aanroep              |

| `reason`               | Betekenis                                                                      |
| ---------------------- | ------------------------------------------------------------------------------ |
| `"nested"`             | Een resultaatverwijzing staat binnen een argument in plaats van er een te zijn |
| `"duplicate-argument"` | Een argument is zowel als waarde als als resultaatverwijzing opgegeven         |
| `"cross-batch"`        | De verwijzing noemt een aanroep die niet eerder in dezelfde batch staat        |
| `"duplicate-id"`       | Een andere aanroep in dezelfde batch heeft dezelfde ID                         |

- Type guard: `isResultReferenceError()`

### `CreationReferenceError`

Naar een aanmaak-ID kan niet worden verwezen op de manier die RFC 8620 sectie
5.3 toestaat. `createdRef()` gooit deze fout synchroon om de redenen
`"unknown-id"` en `"batch-sent"`. Een aanroep die een aanmaak-ID hergebruikt,
wordt ermee afgewezen voordat hij wordt verstuurd, en de rest van de batch gaat
door.

| Eigenschap   | Type         | Beschrijving                                   |
| ------------ | ------------ | ---------------------------------------------- |
| `reason`     | `string`     | Welke regel wordt overtreden                   |
| `methodCall` | `MethodCall` | De aanroep die de ID aanmaakt, of zou aanmaken |
| `creationId` | `string`     | De aanmaak-ID                                  |

| `reason`         | Betekenis                                                                                   |
| ---------------- | ------------------------------------------------------------------------------------------- |
| `"unknown-id"`   | De `create` van de `/set`-aanroep heeft zo'n sleutel niet                                   |
| `"batch-sent"`   | De batch van de `/set`-aanroep is al verstuurd, dus geen latere aanroep kan de ID gebruiken |
| `"duplicate-id"` | Een eerdere aanroep in dezelfde batch gebruikt de aanmaak-ID al                             |

- Type guard: `isCreationReferenceError()`

### `UnknownEntityError`

Een aanroep op `client.api` noemt een entiteit die geen enkele geconfigureerde
capability declareert. De aanroep wordt nooit verstuurd. Normaal vangen de
types dit eerder af.

| Eigenschap | Type     | Beschrijving                     |
| ---------- | -------- | -------------------------------- |
| `entity`   | `string` | De entiteit die werd aangeroepen |
| `method`   | `string` | De methode die werd aangeroepen  |

- Type guard: `isUnknownEntityError()`

### `UnknownError`

Een terugvaloptie voor een fout die de bibliotheek niet kan indelen.

- Type guard: `isUnknownError()`

## Fouten die de bibliotheek niet verpakt

Niet elke fout is een `JsonMetaError`. Fouten uit je eigen code, zoals een hook,
en sommige fouten van het platform, zoals een `SyntaxError` voor een sessie- of
uploadantwoord dat geen geldige JSON is, kunnen je bereiken zoals ze zijn. Een
vergissing in hoe een methode wordt aangeroepen, zoals een ongeldig argument,
kan ook een standaard `TypeError` of `RangeError` gooien op de plek van de
aanroep.

Gebruik `isJsonMetaError()` om de fouten van de bibliotheek te onderscheiden,
en zie [Fouten in hooks](../advanced/hooks.md#fouten-in-hooks) voor fouten die
hooks gooien.

## Fouten afhandelen

Een methodeaanroep wordt afgewezen met een `HttpError` of `NetworkError` als
zijn hele batch mislukt, en met een `JmapError` als de server alleen die
aanroep afwijst. Controleer eerst de meest specifieke gevallen:

```ts
import {
  isHttpError,
  isJmapError,
  isNetworkError,
  JmapError,
} from "json-meta-client";

try {
  await client.api.Email.query({
    filter: { inMailbox: "unknown" },
  });
} catch (error) {
  if (
    isJmapError(error) &&
    error.type === "invalidArguments"
  ) {
    console.error(
      "De server heeft de argumenten afgewezen:",
      error.detail,
    );
  } else if (isHttpError(error)) {
    const problem = JmapError.isProblemDetails(
      error.responseData,
    )
      ? error.responseData.type
      : undefined;
    console.error(
      `Het verzoek is mislukt met ${error.status}`,
      problem,
    );
  } else if (isNetworkError(error)) {
    console.error(
      "De server was niet bereikbaar:",
      error.cause,
    );
  } else {
    throw error;
  }
}
```

Fouten voor afzonderlijke objecten in een `/set`-aanroep, zoals een item in
`notCreated`, horen bij een geslaagd antwoord, dus ze wijzen de aanroep niet af.
Lees ze uit de eigenschappen `notCreated`, `notUpdated` en `notDestroyed` van
het resultaat.

### Fouttypes op verzoekniveau

RFC 8620 definieert deze types op verzoekniveau. Ze komen binnen in de
`responseData.type` van een `HttpError`:

| `type`                                         | Betekenis                                                                          |
| ---------------------------------------------- | ---------------------------------------------------------------------------------- |
| `urn:ietf:params:jmap:error:unknownCapability` | `using` noemt een capability die de server niet ondersteunt                        |
| `urn:ietf:params:jmap:error:notJSON`           | De body is geen geldige JSON                                                       |
| `urn:ietf:params:jmap:error:notRequest`        | De body is geen geldig JMAP-verzoek                                                |
| `urn:ietf:params:jmap:error:limit`             | Het verzoek overschrijdt een limiet van de server, genoemd in `responseData.limit` |

### Fouttypes op methodeniveau

RFC 8620 definieert deze gangbare types op methodeniveau, en andere
specificaties voegen er meer toe. Ze komen binnen als de `type` van een
`JmapError`:

| `type`                        | Betekenis                                                                           |
| ----------------------------- | ----------------------------------------------------------------------------------- |
| `serverUnavailable`           | Een tijdelijk probleem met de server; de aanroep kan later opnieuw worden gedaan    |
| `serverFail`                  | Een onverwachte fout van de server                                                  |
| `serverPartialFail`           | Er zijn wijzigingen doorgevoerd vóór de fout; synchroniseer opnieuw                 |
| `unknownMethod`               | De server kent de methode niet                                                      |
| `invalidArguments`            | Een argument ontbreekt, heeft het verkeerde type of is anderszins ongeldig          |
| `invalidResultReference`      | Een resultaatverwijzing kon niet worden opgelost                                    |
| `forbidden`                   | De gebruiker mag de aanroep niet doen                                               |
| `accountNotFound`             | De `accountId` komt niet overeen met een account                                    |
| `accountNotSupportedByMethod` | Het account ondersteunt de methode niet                                             |
| `accountReadOnly`             | De aanroep zou een alleen-lezen account wijzigen                                    |
| `requestTooLarge`             | Een `/get`- of `/set`-aanroep noemt te veel objecten                                |
| `stateMismatch`               | `ifInState` komt niet overeen met de huidige status                                 |
| `cannotCalculateChanges`      | De server kan geen wijzigingen berekenen vanaf de opgegeven status; haal opnieuw op |
| `anchorNotFound`              | Het `anchor` van een `/query`-aanroep staat niet in de resultaten                   |
| `unsupportedSort`             | De `sort` van een `/query`-aanroep wordt niet ondersteund                           |
| `unsupportedFilter`           | Het `filter` van een `/query`-aanroep wordt niet ondersteund                        |
| `tooManyChanges`              | Meer wijzigingen dan `maxChanges` toestaat                                          |
| `fromAccountNotFound`         | De `fromAccountId` van een `/copy`-aanroep komt niet overeen met een account        |
