---
sourceHash: 336d548a2227cfa6298a304bf3af1fe2ded169ca
---

# Erreurs

Chaque erreur créée par la bibliothèque étend `JsonMetaError`, qui étend
`Error`. Chaque classe s'accompagne d'une garde de type, comme `isHttpError()`,
qui restreint une valeur `unknown` ; les gardes utilisent `instanceof` : la
garde d'une classe parente correspond donc aussi à ses sous-classes. Les
classes et les gardes sont exportées depuis `json-meta-client`.

## Hiérarchie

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

## Classes d'erreur

### `JsonMetaError`

La classe de base de toutes les erreurs ci-dessous. Utilisez
`isJsonMetaError()` pour distinguer les erreurs de la bibliothèque des autres,
comme une `TypeError` levée par votre propre code.

- Garde de type : `isJsonMetaError()`

### `ConfigurationError`

La configuration du client ne peut pas être utilisée telle quelle, par exemple
une option invalide passée au constructeur, ou un appel de méthode dont le
compte ne peut pas être déterminé à partir de la configuration et de la
session. Son message indique ce qu'il faut modifier.

- Garde de type : `isConfigurationError()`

### `CapabilityConfigurationError`

Une sous-classe de `ConfigurationError` pour un problème lié à l'option
`capabilities`, comme un nom intégré inconnu ou une capacité personnalisée mal
formée.

| Propriété           | Type                | Description                            |
| ------------------- | ------------------- | -------------------------------------- |
| `givenCapability`   | `unknown`           | Le nom ou l'objet de capacité invalide |
| `availableBuiltIns` | `readonly string[]` | Tous les noms de capacités intégrées   |

- Garde de type : `isCapabilityConfigurationError()`

### `HttpError`

Le serveur a répondu à une requête par une réponse HTTP qui n'indique pas un
succès. Lorsque la requête transportait un lot, chaque appel de méthode qu'il
contient est rejeté avec la même erreur. Les erreurs JMAP au niveau de la
requête arrivent ainsi, avec leurs « problem details » dans `responseData`.

| Propriété      | Type       | Description                                                               |
| -------------- | ---------- | ------------------------------------------------------------------------- |
| `request`      | `Request`  | La requête envoyée                                                        |
| `response`     | `Response` | La réponse, dont le corps n'a pas été lu                                  |
| `responseData` | `unknown`  | Le corps, analysé en JSON pour un type de contenu JSON, ou sinon en texte |
| `status`       | `number`   | Le code de statut de la réponse                                           |

- Garde de type : `isHttpError()`

### `NetworkError`

Une requête a échoué sans réponse HTTP exploitable, par exemple parce que le
serveur était injoignable. `cause` contient l'erreur sous-jacente.

| Propriété | Type                   | Description                                                                           |
| --------- | ---------------------- | ------------------------------------------------------------------------------------- |
| `request` | `Request \| undefined` | La requête, ou `undefined` lorsqu'elle n'a pas pu être construite à partir de son URL |
| `cause`   | `unknown`              | L'erreur d'origine                                                                    |

- Garde de type : `isNetworkError()`

### `JmapError`

Le serveur a répondu à un appel de méthode par une erreur au niveau de la
méthode (section 3.6.2 de la RFC 8620). Seul cet appel de méthode est rejeté ;
les autres appels de son lot se règlent à partir de leurs propres réponses.

| Propriété      | Type                      | Description                                                     |
| -------------- | ------------------------- | --------------------------------------------------------------- |
| `type`         | `string`                  | Le type d'erreur, comme `invalidArguments`                      |
| `detail`       | `string \| undefined`     | La description fournie par le serveur                           |
| `status`       | `number \| undefined`     | Un code de statut, si le serveur en a envoyé un                 |
| `limit`        | `string \| undefined`     | La limite dépassée, pour les erreurs de limite                  |
| `methodCallId` | `string \| undefined`     | Un identifiant d'appel de méthode, si le serveur en a envoyé un |
| `instance`     | `string \| undefined`     | Une URI pour cette occurrence, si le serveur en a envoyé une    |
| `methodCall`   | `MethodCall \| undefined` | Les `method`, `args` et `id` de l'appel rejeté                  |

La méthode statique `JmapError.isProblemDetails(value)` vérifie si une valeur
possède un `type` de type chaîne, la forme des « problem details ». Utilisez-la
pour lire le `responseData` d'une `HttpError`.

- Garde de type : `isJmapError()`

### `MethodCallError`

La réponse du serveur à un appel de méthode n'a pas pu être associée à l'appel
ou comprise : le client ne peut donc pas le régler avec un résultat ou une
`JmapError`.

| Propriété      | Type         | Description                                       |
| -------------- | ------------ | ------------------------------------------------- |
| `methodCall`   | `MethodCall` | Les `method`, `args` et `id` de l'appel           |
| `responseData` | `unknown`    | Les arguments de la réponse, lorsqu'il y en avait |

- Garde de type : `isMethodCallError()`

### `CancellationError`

Un appel de méthode a été annulé avant l'envoi de son lot, par exemple avec
[`cancelBatch()`](./api.md#cancelbatch), ou une requête était encore en cours
lorsque le client a été [libéré](./api.md#symbol-dispose).

- Garde de type : `isCancellationError()`

### `StateChangeError`

Un problème lié à un abonnement aux changements d'état. Elle est transmise au
gestionnaire de [`onStateChange()`](./api.md#onstatechange) au lieu d'être
levée, et sa `cause` contient l'erreur sous-jacente.

- Garde de type : `isStateChangeError()`

### `InvalidUriTemplateError`

Un modèle d'URL de la session, comme `uploadUrl` ou `downloadUrl`, ne contient
pas une variable que le client doit renseigner. Cela indique généralement un
serveur qui ne respecte pas la RFC 8620.

| Propriété             | Type                     | Description                                     |
| --------------------- | ------------------------ | ----------------------------------------------- |
| `uriTemplate`         | `string`                 | Le modèle issu de la session                    |
| `givenParameters`     | `Record<string, string>` | Les valeurs que le client a tenté de renseigner |
| `availableParameters` | `readonly string[]`      | Les variables que contient réellement le modèle |

- Garde de type : `isInvalidUriTemplateError()`

### `ResultReferenceError`

Un appel de méthode utilise une référence de résultat d'une manière que la
section 3.7 de la RFC 8620 n'autorise pas. L'appel est rejeté avant son envoi,
et le reste de son lot poursuit son cours.

| Propriété    | Type         | Description                   |
| ------------ | ------------ | ----------------------------- |
| `reason`     | `string`     | La règle que l'appel enfreint |
| `methodCall` | `MethodCall` | L'appel rejeté                |

| `reason`               | Signification                                                                        |
| ---------------------- | ------------------------------------------------------------------------------------ |
| `"nested"`             | Une référence de résultat se trouve à l'intérieur d'un argument au lieu d'en être un |
| `"duplicate-argument"` | Un argument est fourni à la fois comme valeur et comme référence de résultat         |
| `"cross-batch"`        | La référence désigne un appel qui ne le précède pas dans le même lot                 |
| `"duplicate-id"`       | Un autre appel du même lot a le même identifiant d'appel de méthode                  |

- Garde de type : `isResultReferenceError()`

### `CreationReferenceError`

Un identifiant de création ne peut pas être référencé de la manière qu'autorise
la section 5.3 de la RFC 8620. `createdRef()` la lève de manière synchrone pour
les raisons `"unknown-id"` et `"batch-sent"`. Un appel qui réutilise un
identifiant de création est rejeté avec elle avant son envoi, et le reste de son
lot poursuit son cours.

| Propriété    | Type         | Description                                  |
| ------------ | ------------ | -------------------------------------------- |
| `reason`     | `string`     | La règle enfreinte                           |
| `methodCall` | `MethodCall` | L'appel qui crée, ou créerait, l'identifiant |
| `creationId` | `string`     | L'identifiant de création                    |

| `reason`         | Signification                                                                                     |
| ---------------- | ------------------------------------------------------------------------------------------------- |
| `"unknown-id"`   | Le `create` de l'appel `/set` ne contient pas cette clé                                           |
| `"batch-sent"`   | Le lot de l'appel `/set` a déjà été envoyé : aucun appel ultérieur ne peut utiliser l'identifiant |
| `"duplicate-id"` | Un appel antérieur du même lot utilise déjà l'identifiant de création                             |

- Garde de type : `isCreationReferenceError()`

### `UnknownEntityError`

Un appel sur `client.api` nomme une entité qu'aucune capacité configurée ne
déclare. L'appel n'est jamais envoyé. Les types détectent normalement ce cas en
premier.

| Propriété | Type     | Description        |
| --------- | -------- | ------------------ |
| `entity`  | `string` | L'entité appelée   |
| `method`  | `string` | La méthode appelée |

- Garde de type : `isUnknownEntityError()`

### `UnknownError`

Une solution de repli pour une erreur que la bibliothèque ne sait pas classer.

- Garde de type : `isUnknownError()`

## Erreurs non enveloppées par la bibliothèque

Toutes les erreurs ne sont pas des `JsonMetaError`. Les erreurs de votre propre
code, comme un hook, et certaines erreurs de la plateforme, comme une
`SyntaxError` pour une réponse de session ou de téléversement qui n'est pas du
JSON valide, peuvent vous parvenir telles quelles. Une erreur dans la façon
d'appeler une méthode, comme un argument invalide, peut aussi lever une
`TypeError` ou une `RangeError` standard à l'endroit de l'appel.

Utilisez `isJsonMetaError()` pour distinguer les erreurs de la bibliothèque, et
consultez [Erreurs dans les hooks](../advanced/hooks.md#erreurs-dans-les-hooks)
pour les erreurs levées par les hooks.

## Modèles de gestion

Un appel de méthode est rejeté avec une `HttpError` ou une `NetworkError`
lorsque tout son lot échoue, et avec une `JmapError` lorsque le serveur rejette
cet appel seul. Vérifiez d'abord les cas les plus précis :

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
      "Le serveur a refusé les arguments :",
      error.detail,
    );
  } else if (isHttpError(error)) {
    const problem = JmapError.isProblemDetails(
      error.responseData,
    )
      ? error.responseData.type
      : undefined;
    console.error(
      `La requête a échoué avec le statut ${error.status}`,
      problem,
    );
  } else if (isNetworkError(error)) {
    console.error(
      "Le serveur est injoignable :",
      error.cause,
    );
  } else {
    throw error;
  }
}
```

Les erreurs portant sur des objets individuels d'un appel `/set`, comme une
entrée `notCreated`, font partie d'une réponse réussie : elles ne rejettent donc
pas l'appel. Lisez-les dans les propriétés `notCreated`, `notUpdated` et
`notDestroyed` du résultat.

### Types d'erreur au niveau de la requête

La RFC 8620 définit ces types au niveau de la requête. Ils arrivent dans le
`responseData.type` d'une `HttpError` :

| `type`                                         | Signification                                                              |
| ---------------------------------------------- | -------------------------------------------------------------------------- |
| `urn:ietf:params:jmap:error:unknownCapability` | `using` nomme une capacité que le serveur ne prend pas en charge           |
| `urn:ietf:params:jmap:error:notJSON`           | Le corps n'est pas du JSON valide                                          |
| `urn:ietf:params:jmap:error:notRequest`        | Le corps n'est pas une requête JMAP valide                                 |
| `urn:ietf:params:jmap:error:limit`             | La requête dépasse une limite du serveur, nommée dans `responseData.limit` |

### Types d'erreur au niveau de la méthode

La RFC 8620 définit ces types courants au niveau de la méthode, et d'autres
spécifications en ajoutent. Ils arrivent comme `type` d'une `JmapError` :

| `type`                        | Signification                                                                   |
| ----------------------------- | ------------------------------------------------------------------------------- |
| `serverUnavailable`           | Un problème temporaire du serveur ; l'appel peut être relancé plus tard         |
| `serverFail`                  | Une erreur inattendue du serveur                                                |
| `serverPartialFail`           | Certaines modifications ont été appliquées avant l'erreur ; resynchronisez      |
| `unknownMethod`               | Le serveur ne reconnaît pas la méthode                                          |
| `invalidArguments`            | Un argument est manquant, du mauvais type, ou invalide pour une autre raison    |
| `invalidResultReference`      | Une référence de résultat n'a pas pu être résolue                               |
| `forbidden`                   | L'utilisateur n'est pas autorisé à effectuer l'appel                            |
| `accountNotFound`             | L'`accountId` ne correspond à aucun compte                                      |
| `accountNotSupportedByMethod` | Le compte ne prend pas en charge la méthode                                     |
| `accountReadOnly`             | L'appel modifierait un compte en lecture seule                                  |
| `requestTooLarge`             | Un appel `/get` ou `/set` nomme trop d'objets                                   |
| `stateMismatch`               | `ifInState` ne correspond pas à l'état actuel                                   |
| `cannotCalculateChanges`      | Le serveur ne peut pas calculer les changements depuis l'état donné ; rechargez |
| `anchorNotFound`              | L'`anchor` d'un appel `/query` ne figure pas dans les résultats                 |
| `unsupportedSort`             | Le `sort` d'un appel `/query` n'est pas pris en charge                          |
| `unsupportedFilter`           | Le `filter` d'un appel `/query` n'est pas pris en charge                        |
| `tooManyChanges`              | Plus de changements que n'en autorise `maxChanges`                              |
| `fromAccountNotFound`         | Le `fromAccountId` d'un appel `/copy` ne correspond à aucun compte              |
