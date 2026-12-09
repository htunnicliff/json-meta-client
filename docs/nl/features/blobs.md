---
sourceHash: 52b7851a0183af3d80d58a942659211b5997ba1d
---

# Blobs

In JMAP staan binaire gegevens, zoals bijlagen en ruwe berichten, in blobs.
Methodeaanroepen verwijzen naar een blob via zijn `blobId`, en de gegevens zelf
gaan via aparte upload- en download-URL's die de sessie aanlevert. De client
verpakt die URL's in `client.blob`.

## Uploaden

`client.blob.upload()` neemt de gegevens en het account om naar te uploaden,
en levert de gegevens van de nieuwe blob op:

```ts
const session = await client.session;
const mailAccountId =
  session.primaryAccounts["urn:ietf:params:jmap:mail"]!;

const file = new Blob(["Kwartaalcijfers…"], {
  type: "text/plain",
});
const uploaded = await client.blob.upload(file, {
  accountId: mailAccountId,
});

console.log(uploaded.blobId, uploaded.type, uploaded.size);
```

Het resultaat heeft `accountId`, `blobId`, `type` en `size`. De body kan alles
zijn wat `fetch` als request-body accepteert, zoals een `Blob`, `File`,
`ArrayBuffer`, typed array, `ReadableStream` of string. Het `Content-Type` van
de upload komt van de body, dus een `Blob` of `File` wordt geüpload met zijn
`type`.

`accountId` is verplicht. Een blob hoort bij één account, en welk account het
juiste is, hangt af van waar de blob voor is: een bijlage voor een e-mail gaat
naar het e-mailaccount, een contactfoto naar het contactenaccount. De client
gokt niet, dus geef het account mee waar de blob gebruikt gaat worden.

## Downloaden

`client.blob.download()` neemt het account, de ID van de blob, en het type en
de bestandsnaam waaronder je hem wilt downloaden. Het levert de ruwe
`Response` op, zodat je de body kunt streamen of kunt lezen zoals je wilt:

```ts
const response = await client.blob.download({
  accountId: mailAccountId,
  blobId: uploaded.blobId,
  type: "text/plain",
  name: "numbers.txt",
});

const text = await response.text();
// of: response.blob(), response.arrayBuffer(), response.body
```

De server gebruikt `type` en `name` voor het `Content-Type` en de bestandsnaam
van de download.

Een mislukte download, zoals bij een onbekende `blobId`, wordt geweigerd met
[`HttpError`](../reference/errors.md).

## Blobs gebruiken in methodeaanroepen

Eenmaal geüpload gebruik je een blob via zijn ID in methodeaanroepen op
hetzelfde account:

- **`Email/set`** accepteert geüploade blobs als bijlagen, met een
  body-onderdeel waarvan de `blobId` die van de upload is. Zie
  [Een bijlage versturen](../examples.md#een-bijlage-versturen).
- **`Email/import`** voegt een ruw e-mailbericht, geüpload als blob, toe aan
  mappen.
- **`Email/parse`** leest een berichtblob zonder hem te importeren, zoals een
  bijgevoegde `message/rfc822`-e-mail.

Body-onderdelen die `Email/get` teruggeeft, hebben ook een `blobId`, zodat je
bijlagen kunt downloaden. Zie
[Bijlagen van een e-mail ophalen](../examples.md#bijlagen-van-een-e-mail-ophalen).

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

## Kopiëren tussen accounts

Een blob-ID is alleen geldig in zijn eigen account. Wil je een blob in een
ander account gebruiken, kopieer hem dan met `Blob/copy`. Die hoort bij
`core`, dus elke client heeft hem:

```ts
void client.api.Blob.copy({
  fromAccountId: mailAccountId,
  accountId: "<destination-account-id>",
  blobIds: [uploaded.blobId],
});
```

## Blobbeheer (RFC 9404)

De capability `"blob"` voegt de methoden van
[RFC 9404](https://www.rfc-editor.org/rfc/rfc9404) toe, voor servers die ze
ondersteunen:

- **`Blob/upload`** maakt blobs aan binnen een methodeaanroep, uit inline
  tekst, base64-gegevens of delen van bestaande blobs, zodat kleine blobs geen
  apart uploadverzoek nodig hebben.
- **`Blob/get`** leest blobgegevens als tekst of base64, eventueel voor een
  bytebereik met `offset` en `length`, en kan hashes teruggeven, zoals
  `digest:sha`.
- **`Blob/lookup`** vindt de objecten die naar een blob verwijzen, zoals de
  e-mails die hem gebruiken.

<<< @/snippets/blob-management.ts

`createdRef()` bestaat alleen op `/set`-aanroepen, dus de `Blob/get`-aanroep
hierboven verwijst naar de nieuwe blob door de aanmaak-ID uit te schrijven als
`"#note"`. Anders dan `client.blob.upload()` en `Blob/copy` krijgen deze
methoden een standaard-`accountId`, zoals beschreven in
[Account-ID's](./method-calls.md#account-id-s).

## Fouten

- Mist het upload- of download-URL-sjabloon van de sessie een parameter die de
  client moet invullen, zoals `{accountId}` of `{blobId}`, dan wordt de aanroep
  geweigerd met [`InvalidUriTemplateError`](../reference/errors.md) voordat er
  een verzoek wordt gedaan.
- Weigert de server een upload, dan wordt de aanroep geweigerd met
  `HttpError`. Een upload boven de maximale grootte van de server krijgt
  meestal status `413`; `maxSizeUpload` in de sessie is die limiet.

```ts
import { isHttpError } from "json-meta-client";

try {
  await client.blob.upload(file, {
    accountId: mailAccountId,
  });
} catch (error) {
  if (isHttpError(error) && error.status === 413) {
    console.error("Dat bestand is te groot om te uploaden");
  }
}
```
