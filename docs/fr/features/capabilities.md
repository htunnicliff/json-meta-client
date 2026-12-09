---
sourceHash: b8bc374f16b03610a24bf78ff783ca4da4b57d6a
---

# Capacités

## Qu'est-ce qu'une capacité

Dans JMAP, une capacité est une URN qui désigne un ensemble de fonctionnalités,
comme `urn:ietf:params:jmap:mail` pour le courrier électronique. Dans
json-meta-client, une capacité réunit cette URN, les entités qu'elle définit et
les types de leurs méthodes. Chaque capacité que vous configurez ajoute ses
entités à `client.api`, avec des arguments et des résultats typés.

## Activer des capacités

Passez les capacités qu'utilise votre application dans l'option
`capabilities` :

```ts
import { JsonMetaClient } from "json-meta-client";

const mailClient = new JsonMetaClient({
  sessionUrl: "https://jmap.example.com/.well-known/jmap",
  auth: "<token>",
  capabilities: ["mail", "submission", "vacationResponse"],
});
```

Les capacités intégrées se configurent par leur nom :

| Nom                       | URN                                        | Ajoute                                        |
| ------------------------- | ------------------------------------------ | --------------------------------------------- |
| `"mail"`                  | `urn:ietf:params:jmap:mail`                | `Mailbox`, `Thread`, `Email`, `SearchSnippet` |
| `"submission"`            | `urn:ietf:params:jmap:submission`          | `Identity`, `EmailSubmission`                 |
| `"vacationResponse"`      | `urn:ietf:params:jmap:vacationresponse`    | `VacationResponse`                            |
| `"mdn"`                   | `urn:ietf:params:jmap:mdn`                 | `MDN`                                         |
| `"smime"`                 | `urn:ietf:params:jmap:smimeverify`         | Propriétés S/MIME sur `Email`                 |
| `"blob"`                  | `urn:ietf:params:jmap:blob`                | Méthodes `Blob` supplémentaires               |
| `"contacts"`              | `urn:ietf:params:jmap:contacts`            | `AddressBook`, `ContactCard`                  |
| `"quota"`                 | `urn:ietf:params:jmap:quota`               | `Quota`                                       |
| `"sharing"`               | `urn:ietf:params:jmap:principals`          | `Principal`, `ShareNotification`              |
| `"sieve"`                 | `urn:ietf:params:jmap:sieve`               | `SieveScript`                                 |
| `"community:maskedEmail"` | `https://www.fastmail.com/dev/maskedemail` | `MaskedEmail`                                 |

::: note
Les noms préfixés par `community:` désignent des capacités qui ne sont pas
définies par une RFC de l'IETF. Elles proviennent d'un éditeur de serveur ou
d'une spécification communautaire, et leur URN est souvent une URL plutôt
qu'une URN `urn:ietf:params:jmap:`. `"community:maskedEmail"`, par exemple,
prend en charge la spécification
[Masked Email de Fastmail](https://www.fastmail.com/dev/maskedemail).
:::

La [référence des capacités](../reference/capabilities.md) liste chaque entité
et chaque méthode qu'ajoute chacune d'elles.

`core` (`urn:ietf:params:jmap:core`) est toujours activée : `Core/echo`,
`Blob/copy` et les méthodes `PushSubscription` sont donc disponibles sur tout
client, sans rien configurer.

Les noms sont sensibles à la casse. Un nom inconnu est une erreur de type, et
à l'exécution le constructeur lève une
[`CapabilityConfigurationError`](../reference/errors.md).

Vous pouvez combiner les noms intégrés avec des capacités que vous définissez
vous-même avec [`defineCapability()`](../advanced/extending.md#definir-une-capacite),
en passant l'objet de capacité dans le même tableau.

### S/MIME

`"smime"` n'ajoute aucune méthode propre. Elle étend `mail` : avec elle, chaque
appel `Email` et `SearchSnippet` envoie aussi l'URN de vérification S/MIME,
`Email/get` est typé avec les propriétés `smime*` de la RFC 9219, et
`Email/query`, `Email/queryChanges` et `SearchSnippet/get` acceptent les
conditions de filtre `hasSmime` et `hasVerifiedSmime`. Un client sans
`"smime"` refuse ces propriétés et ces conditions au niveau des types.

Comme elle étend `mail`, `"smime"` en a besoin. Configurer `"smime"` sans
`"mail"` fait lever une `CapabilityConfigurationError` au constructeur.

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

## Le tableau `using`

Chaque requête JMAP liste les capacités qu'elle utilise dans son tableau
`using`. Le client le construit pour vous à partir des appels de chaque lot :

- Il inclut toujours `urn:ietf:params:jmap:core`.
- Il ajoute l'URN de chaque capacité qui déclare une entité appelée par le lot.
  Une entité déclarée par plusieurs capacités configurées ajoute toutes leurs
  URN : un appel `Blob` sur un client doté de `"blob"` envoie les URN core et
  blob, et un appel `Email` sur un client doté de `"smime"` envoie les URN mail
  et S/MIME.
- Il ajoute les URN dont dépend une capacité. `MDN/send` met à jour des
  e-mails, les appels `"mdn"` envoient donc aussi l'URN mail.
- Chaque URN n'apparaît qu'une fois, quel que soit le nombre d'appels qui en
  ont besoin.

Un lot composé uniquement d'appels `Mailbox` envoie donc ce tableau `using`,
même sur un client qui a aussi `"submission"` configurée :

```json
["urn:ietf:params:jmap:core", "urn:ietf:params:jmap:mail"]
```

## Vérifier la prise en charge par le serveur

Les serveurs ne prennent pas tous en charge les mêmes fonctionnalités. La
première fois que le client charge la session, il compare les capacités
configurées avec celles qu'annonce le serveur. Une URN configurée qui ne figure
ni dans `session.capabilities` ni dans les `accountCapabilities` d'aucun compte
est signalée par une `ConfigurationError` qui liste les URN manquantes.

L'erreur est transmise à l'option
[`onWarning`](../reference/api.md#onwarning-facultatif) du client, qui vaut
`console.warn` par défaut. Il ne s'agit que d'un avertissement : le client
continue de fonctionner, et les appels qui nécessitent une capacité manquante
sont rejetés par le serveur.

Les deux emplacements comptent, car certains serveurs n'annoncent une capacité
que sur les comptes qui peuvent l'utiliser. Stalwart, par exemple, liste
`urn:stalwart:jmap` dans `accountCapabilities` mais pas dans les
`capabilities` de la session.

## Lire les détails d'une capacité

De nombreuses capacités s'accompagnent de détails : des limites et des
réglages que le serveur publie dans la session. Le client les type pour chaque
capacité configurée :

- `session.capabilities[urn]` contient les détails valables pour tout le
  serveur.
- Les `accountCapabilities[urn]` de chaque compte, sous `session.accounts`,
  contiennent les détails propres à ce compte.

Les deux sont `Partial`, car le serveur peut ne pas prendre en charge une
capacité que vous avez configurée, ou ne la prendre en charge que pour certains
comptes. Vérifiez l'absence de `undefined` avant de lire une valeur :

```ts
const session = await client.session;

const core =
  session.capabilities["urn:ietf:params:jmap:core"];
if (core) {
  console.log(
    `Téléversements jusqu'à ${core.maxSizeUpload} octets`,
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
    `Mailboxes can nest ${mailDetails.maxMailboxDepth ?? "any number of"} levels deep`,
  );
}
```
