---
sourceHash: 52b7851a0183af3d80d58a942659211b5997ba1d
---

# Blobs

Dans JMAP, les données binaires comme les pièces jointes et les messages bruts
sont stockées dans des blobs. Les appels de méthode désignent un blob par son
`blobId`, et les données elles-mêmes transitent par des URL de téléversement et
de téléchargement distinctes, fournies par la session. Le client enveloppe ces
URL dans `client.blob`.

## Téléverser

`client.blob.upload()` prend les données et le compte vers lequel les
téléverser, et se résout avec les détails du nouveau blob :

```ts
const session = await client.session;
const mailAccountId =
  session.primaryAccounts["urn:ietf:params:jmap:mail"]!;

const file = new Blob(["Chiffres trimestriels…"], {
  type: "text/plain",
});
const uploaded = await client.blob.upload(file, {
  accountId: mailAccountId,
});

console.log(uploaded.blobId, uploaded.type, uploaded.size);
```

Le résultat comporte `accountId`, `blobId`, `type` et `size`. Le corps peut
être tout ce que `fetch` accepte comme corps de requête : un `Blob`, un `File`,
un `ArrayBuffer`, un tableau typé, un `ReadableStream` ou une chaîne. Le
`Content-Type` du téléversement provient du corps : un `Blob` ou un `File` est
donc téléversé avec son `type`.

`accountId` est obligatoire. Un blob appartient à un seul compte, et le bon
compte dépend de l'usage du blob : une pièce jointe d'e-mail va dans le compte
de messagerie, tandis qu'une photo de contact va dans le compte des contacts.
Le client ne devine pas : passez donc le compte où le blob sera utilisé.

## Télécharger

`client.blob.download()` prend le compte, l'identifiant du blob, ainsi que le
type et le nom de fichier sous lesquels le télécharger. Il se résout avec la
`Response` brute, ce qui vous permet de lire le corps en flux ou de la manière
qui vous convient :

```ts
const response = await client.blob.download({
  accountId: mailAccountId,
  blobId: uploaded.blobId,
  type: "text/plain",
  name: "numbers.txt",
});

const text = await response.text();
// ou : response.blob(), response.arrayBuffer(), response.body
```

Le serveur utilise `type` et `name` pour le `Content-Type` et le nom de fichier
du téléchargement.

Un téléchargement qui échoue, par exemple avec un `blobId` inconnu, est rejeté
avec une [`HttpError`](../reference/errors.md).

## Utiliser des blobs dans les appels de méthode

Une fois téléversé, un blob s'utilise par son identifiant dans les appels de
méthode sur le même compte :

- **`Email/set`** accepte les blobs téléversés comme pièces jointes, avec une
  partie de corps dont le `blobId` est celui du téléversement. Consultez
  [Envoyer une pièce jointe](../examples.md#envoyer-une-piece-jointe).
- **`Email/import`** ajoute à des boîtes un message brut, téléversé sous forme
  de blob.
- **`Email/parse`** lit un blob de message sans l'importer, comme un e-mail
  `message/rfc822` joint.

Les parties de corps renvoyées par `Email/get` ont aussi un `blobId`, ce qui
permet de télécharger les pièces jointes. Consultez
[Obtenir les pièces jointes d'un e-mail](../examples.md#obtenir-les-pieces-jointes-d-un-e-mail).

```ts
const raw = new Blob(
  [
    "From: someone@example.com\r\nSubject: Imported\r\n\r\nHello!\r\n",
  ],
  { type: "message/rfc822" },
);
const message = await client.blob.upload(raw, {
  accountId: mailAccountId,
});
const inboxId = (
  await client.api.Mailbox.query({
    filter: { role: "inbox" },
  })
).ids[0]!;

void client.api.Email.import({
  emails: {
    message: {
      blobId: message.blobId,
      mailboxIds: { [inboxId]: true },
    },
  },
});
```

## Copier entre comptes

Un identifiant de blob n'est valable que dans son propre compte. Pour utiliser
un blob dans un autre compte, copiez-le avec `Blob/copy`. Cette méthode fait
partie de `core`, tous les clients en disposent donc :

```ts
void client.api.Blob.copy({
  fromAccountId: mailAccountId,
  accountId: "<destination-account-id>",
  blobIds: [uploaded.blobId],
});
```

## Gestion des blobs (RFC 9404)

La capacité `"blob"` ajoute les méthodes de la
[RFC 9404](https://www.rfc-editor.org/rfc/rfc9404), pour les serveurs qui les
prennent en charge :

- **`Blob/upload`** crée des blobs au sein d'un appel de méthode, à partir de
  texte en ligne, de données base64 ou de plages de blobs existants : les
  petits blobs ne nécessitent donc pas de requête de téléversement séparée.
- **`Blob/get`** lit les données d'un blob sous forme de texte ou de base64,
  éventuellement pour une plage d'octets avec `offset` et `length`, et peut
  renvoyer des empreintes comme `digest:sha`.
- **`Blob/lookup`** trouve les objets qui font référence à un blob, comme les
  e-mails qui l'utilisent.

<<< @/snippets/blob-management.ts

`createdRef()` n'existe que sur les appels `/set` : l'appel `Blob/get`
ci-dessus désigne donc le nouveau blob en écrivant son identifiant de création
en toutes lettres, `"#note"`. Contrairement à `client.blob.upload()` et à
`Blob/copy`, ces méthodes reçoivent un `accountId` par défaut, comme décrit
dans [Identifiants de compte](./method-calls.md#identifiants-de-compte).

## Erreurs

- Si le modèle d'URL de téléversement ou de téléchargement de la session ne
  contient pas un paramètre que le client doit renseigner, comme `{accountId}`
  ou `{blobId}`, l'appel est rejeté avec
  [`InvalidUriTemplateError`](../reference/errors.md) avant toute requête.
- Si le serveur refuse un téléversement, l'appel est rejeté avec `HttpError`.
  Un téléversement qui dépasse la taille maximale du serveur reçoit
  généralement le statut `413` ; `maxSizeUpload` dans la session indique cette
  limite.

```ts
import { isHttpError } from "json-meta-client";

try {
  await client.blob.upload(file, {
    accountId: mailAccountId,
  });
} catch (error) {
  if (isHttpError(error) && error.status === 413) {
    console.error(
      "Ce fichier est trop volumineux pour être téléversé",
    );
  }
}
```
