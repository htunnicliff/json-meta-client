---
sourceHash: c5eb88cf6a7e6eb62b45062e690ecc15da0a5b38
---

# Regroupement

JMAP permet à un client d'envoyer de nombreux appels de méthode dans une seule
requête HTTP. Le client s'en charge pour vous : les appels de méthode que vous
effectuez ensemble voyagent ensemble, de sorte qu'un travail lié coûte un seul
aller-retour au lieu de plusieurs.

## Fonctionnement du regroupement

Chaque appel de méthode rejoint une file d'attente au lieu d'être envoyé
immédiatement. Dès que le code en cours d'exécution a terminé son travail
synchrone, le client envoie tout le contenu de la file en une seule requête
JMAP, dans une
[microtâche](https://developer.mozilla.org/fr/docs/Web/API/HTML_DOM_API/Microtask_guide).

Ces deux appels sont effectués dans le même tour synchrone, ils partagent donc
une même requête :

```ts
const [inboxes, identities] = await Promise.all([
  client.api.Mailbox.query({ filter: { role: "inbox" } }),
  client.api.Identity.get(),
]);
```

L'envoi de la file dans une microtâche entraîne quelques règles :

- **Un `await` ferme le lot.** Un appel effectué après un `await` s'exécute
  dans un tour ultérieur, une fois le lot précédent parti : il part donc dans
  une requête distincte.
- **Un lot en cours d'envoi est fermé.** Un appel effectué pendant qu'une
  requête précédente attend encore sa réponse démarre une nouvelle requête. Il
  n'attend pas la fin de la précédente.
- **Les références restent au sein d'un lot.** Une référence de résultat ne
  peut désigner qu'un appel de méthode antérieur du même lot. Un appel qui
  référence un appel d'un autre lot est rejeté avec `ResultReferenceError` et
  n'est pas envoyé.

Avant l'envoi du premier lot, le client charge la session, qu'il met ensuite en
cache. Le client renseigne aussi l'`accountId` par défaut de chaque appel au
moment de l'envoi du lot : un appel effectué avant le chargement de la session
en reçoit donc tout de même un.

## Écrire du code adapté au regroupement

Pour tirer le meilleur parti du regroupement, créez ensemble les appels dont
vous avez besoin, et n'attendez que les résultats que vous utilisez. Un appel
dont le résultat ne sert qu'à alimenter une référence de résultat n'a besoin
d'aucun `await` :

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

Lorsque vous n'avez pas besoin du résultat d'un appel, vous pouvez préfixer
l'instruction par `void` pour montrer que la promesse est ignorée
volontairement. Ici, le marquage d'un e-mail comme lu accompagne la requête qui
le récupère :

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

L'erreur à éviter consiste à attendre chaque appel l'un après l'autre. Chaque
`await` ferme le lot : ce code effectue donc trois allers-retours là où un seul
suffirait :

```ts
// Trois requêtes, l'une après l'autre
const mailboxQuery = await client.api.Mailbox.query();
const mailboxGet = await client.api.Mailbox.get({
  ids: mailboxQuery.ids,
});
const identityGet = await client.api.Identity.get();
```

La version regroupée effectue les mêmes appels en une seule requête. Le second
appel lit les identifiants du premier par une référence de résultat au lieu de
les attendre :

```ts
const allMailboxes = client.api.Mailbox.query();

const [mailboxes, senders] = await Promise.all([
  client.api.Mailbox.get({
    ids: allMailboxes.resultRef("/ids"),
  }),
  client.api.Identity.get(),
]);
```

Utilisez `Promise.all` lorsque vous avez besoin de plusieurs résultats, comme
ci-dessus. Lorsque vous n'en avez besoin que d'un, attendez cet appel-là ; les
autres partent avec lui de toute façon.

## Limites

Les serveurs limitent la taille d'une requête. Les détails de session de la
capacité core comprennent `maxCallsInRequest`, le nombre maximal d'appels de
méthode dans une requête, et `maxSizeRequest`, la taille maximale du corps
d'une requête en octets. Une requête qui dépasse l'une de ces limites échoue
dans son ensemble : le serveur répond par une erreur `limit` au niveau de la
requête, et chaque appel du lot est rejeté avec une `HttpError`.

## Comportement en cas d'échec

Comme un lot est une seule requête HTTP, l'échec de la requête elle-même fait
échouer tous ses appels. L'échec d'un appel de méthode ne fait échouer que cet
appel :

| Ce qui a échoué                                                                               | Appels rejetés         | Erreur                                         |
| --------------------------------------------------------------------------------------------- | ---------------------- | ---------------------------------------------- |
| Le chargement de la session, le réseau, un statut d'erreur HTTP ou la lecture de la réponse   | Tous les appels du lot | La même erreur pour chacun, comme `HttpError`  |
| Un [hook](./hooks.md#erreurs-dans-les-hooks) `beforeJmapRequest` ou `afterJmapResponse`       | Tous les appels du lot | L'erreur levée par le hook                     |
| Un appel de méthode, auquel le serveur répond par une réponse `error`                         | Cet appel seulement    | `JmapError`                                    |
| Un appel qui enfreint une règle de référence de résultat, ou sans compte par défaut déterminé | Cet appel seulement    | `ResultReferenceError` ou `ConfigurationError` |

Un appel rejeté avant l'envoi de la requête, comme dans la dernière ligne, est
retiré de la requête, et le reste du lot part sans lui. Un lot qui échoue
n'affecte pas les lots suivants : les prochains appels que vous effectuez sont
envoyés normalement.

Consultez la [référence des erreurs](../reference/errors.md) pour chaque classe
d'erreur.

## Associer les réponses

Le serveur répond par une ou plusieurs réponses par appel de méthode, chacune
étiquetée avec l'identifiant de l'appel. Le client associe chaque réponse à son
appel d'après cet identifiant, et non d'après sa position.

Si aucune réponse ne porte l'identifiant d'un appel, ou si les seules réponses
qui le portent concernent une autre méthode, l'appel est rejeté avec
`MethodCallError`.

::: info
Certaines méthodes produisent plusieurs réponses sous le même identifiant. Par
exemple, un appel `EmailSubmission/set` avec `onSuccessDestroyEmail` renvoie
aussi une réponse `Email/set` implicite pour les e-mails qu'il a supprimés.
Parmi les réponses qui partagent l'identifiant d'un appel, le client règle
l'appel avec celle qui porte le nom de sa méthode, ou avec une réponse `error`,
et ignore les autres.
:::

## Annuler

`client.cancelBatch()` rejette chaque appel encore en attente dans le lot
actuel avec `CancellationError`, et ce lot n'est jamais envoyé. Comme un lot
part dès que le travail synchrone en cours se termine, seuls les appels
effectués dans le même tour peuvent être annulés :

```ts
import { CancellationError } from "json-meta-client";

const draftSearch = client.api.Email.query({
  filter: { text: "<search terms>" },
});

// Les termes de recherche se sont révélés vides ; abandonner le lot
client.cancelBatch();

await draftSearch.catch((error: unknown) => {
  if (!(error instanceof CancellationError)) throw error;
});
```

Une requête déjà envoyée n'est pas interrompue, et ses appels se règlent
normalement. L'annulation n'arrête pas non plus le client : les appels
effectués après `cancelBatch()` partent dans un nouveau lot, comme d'habitude.

## Files d'attente isolées

Tous les appels effectués via `client.api` partagent une même file d'attente :
`cancelBatch()` les affecte donc tous. `client.isolated()` vous donne une API
dotée de sa propre file :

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

La fonction de rappel reçoit :

- `api`, qui fonctionne comme `client.api`, avec les mêmes capacités et les
  mêmes types. Les appels effectués par son intermédiaire sont regroupés
  ensemble, séparément des appels effectués via `client.api` ou toute autre API
  isolée, même dans le même tour.
- `cancel`, qui fonctionne comme `client.cancelBatch()` mais uniquement pour
  cette file. Appeler `client.cancelBatch()` ne l'affecte pas.

`isolated()` renvoie ce que renvoie la fonction de rappel, sans modification.
Renvoyez un appel en attente, un objet en contenant plusieurs, ou la promesse
d'une fonction de rappel `async`. Une fonction de rappel `async` peut continuer
à utiliser `api` et `cancel` après un `await`, avec les mêmes règles de
regroupement que `client.api`.

Les files isolées sont utiles lorsque différentes parties d'une application
effectuent des appels à leur propre rythme, comme des vues distinctes d'une
interface. Chaque partie peut annuler ses propres appels en attente sans
abandonner ceux d'une autre. Gardez à l'esprit que chaque file envoie ses
propres requêtes : il vaut donc mieux effectuer via la même API les appels qui
pourraient partager une requête.
