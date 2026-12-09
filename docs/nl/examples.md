---
sourceHash: 952fd9a7205b1d22298dae0934314b1b1df30385
---

# Voorbeelden

Deze voorbeelden gebruiken de `client` die is geconfigureerd in
[Instellen](./getting-started.md#instellen), en elk voorbeeld bouwt voort op de
waarden die de voorbeelden ervoor hebben gevonden.

## De sessie ophalen

De client haalt de sessie één keer op en bewaart haar in de cache. Roep
`refreshSession()` aan om haar opnieuw op te halen, bijvoorbeeld nadat de
server een nieuwe sessiestatus meldt.

```ts
// De huidige sessie ophalen (uit de cache)
const session = await client.session;

// Een verse sessie ophalen
const freshSession = await client.refreshSession();
```

## De inbox vinden

```ts
const queryMailboxes = client.api.Mailbox.query({
  filter: { role: "inbox" },
});

const getMailboxes = await client.api.Mailbox.get({
  ids: queryMailboxes.resultRef("/ids"),
  properties: ["id", "name"],
});

const inboxId = getMailboxes.list[0]!.id;

for (const mailbox of getMailboxes.list) {
  console.log(mailbox.id, mailbox.name);
}
```

## Ongelezen e-mails tonen

```ts
const queryEmails = client.api.Email.query({
  filter: {
    operator: "AND",
    conditions: [
      { inMailbox: inboxId },
      { notKeyword: "$seen" },
      { notKeyword: "$draft" },
    ],
  },
});

const getEmails = await client.api.Email.get({
  ids: queryEmails.resultRef("/ids"),
  properties: ["from", "subject", "sentAt"],
});

for (const email of getEmails.list) {
  console.log(email);
}
```

## Een e-mail versturen

### Voorbereiding

Voor het versturen moeten de map met concepten en de afzenderidentiteit
bekend zijn.

```ts
const [mailboxes, identities] = await Promise.all([
  client.api.Mailbox.query({
    filter: { role: "drafts" },
  }),
  // Zonder `ids` krijg je alle identiteiten
  client.api.Identity.get(),
]);

const draftMailboxId = mailboxes.ids[0]!;
const identity = identities.list[0]!;
```

### Opstellen en versturen

De sleutels van `create`, zoals `draft` hieronder, zijn aanmaak-ID's. Ze geven
elk nieuw object een naam, zodat het antwoord, en latere aanroepen in hetzelfde
verzoek, ernaar kunnen verwijzen. Een aanmaak-ID kan elke string zijn; korte,
beschrijvende ID's zijn makkelijker te volgen bij het debuggen.

```ts
const bodyId = "body";

const draft = client.api.Email.set({
  create: {
    draft: {
      // Markeer de e-mail als concept
      keywords: { $draft: true },

      // Zet het concept in de map met concepten
      mailboxIds: { [draftMailboxId]: true },

      // Gebruikelijke e-mailvelden
      from: [
        { name: identity.name, email: identity.email },
      ],
      to: [{ name: null, email: "someone@example.com" }],
      subject: "Hallo",

      // Stel de body in
      bodyValues: {
        [bodyId]: {
          value:
            "Hallo!\nIk hoop dat alles goed met je gaat.\nGroeten,\nIk",
        },
      },
      textBody: [
        {
          partId: bodyId,
          type: "text/plain",
        },
      ],
    },
  },
});

await client.api.EmailSubmission.set({
  create: {
    // Verstuur de e-mail die is aangemaakt
    submission: {
      emailId: draft.createdRef("draft"),
      identityId: identity.id,
    },
  },

  // Verwijder het concept als het verzenden lukt
  onSuccessDestroyEmail: ["#submission"],
});
```

## Een bijlage versturen

### Het bestand uploaden

Upload eerst de inhoud van het bestand. Blob-overdrachten noemen altijd hun
account, dus lees het e-mailaccount uit de sessie.

```ts
const mailAccountId =
  session.primaryAccounts["urn:ietf:params:jmap:mail"]!;

const report = new Blob(["month,total\nJanuary,42\n"], {
  type: "text/csv",
});

const { blobId: reportBlobId } = await client.blob.upload(
  report,
  { accountId: mailAccountId },
);
```

### Bijvoegen en versturen

Verwijs in de `attachments` van het concept naar de upload via zijn `blobId`,
en verstuur het concept daarna zoals eerder.

```ts
const attachmentDraft = client.api.Email.set({
  create: {
    draft: {
      keywords: { $draft: true },
      mailboxIds: { [draftMailboxId]: true },
      from: [
        { name: identity.name, email: identity.email },
      ],
      to: [{ name: null, email: "someone@example.com" }],
      subject: "Rapport januari",
      bodyValues: {
        text: { value: "Het rapport zit in de bijlage." },
      },
      textBody: [{ partId: "text", type: "text/plain" }],
      attachments: [
        {
          blobId: reportBlobId,
          type: "text/csv",
          name: "report.csv",
          disposition: "attachment",
        },
      ],
    },
  },
});

await client.api.EmailSubmission.set({
  create: {
    submission: {
      emailId: attachmentDraft.createdRef("draft"),
      identityId: identity.id,
    },
  },
  onSuccessDestroyEmail: ["#submission"],
});
```

## Een e-mail beantwoorden

### Het origineel ophalen

Haal uit de nieuwste e-mail in de inbox de headers die een antwoord nodig
heeft: aan wie je antwoordt, het onderwerp, en de bericht-ID's die het
antwoord in het gesprek plaatsen.

```ts
const queryNewest = client.api.Email.query({
  filter: { inMailbox: inboxId },
  sort: [{ property: "receivedAt", isAscending: false }],
  limit: 1,
});

const getNewest = await client.api.Email.get({
  ids: queryNewest.resultRef("/ids"),
  properties: [
    "from",
    "replyTo",
    "subject",
    "messageId",
    "references",
  ],
});

const original = getNewest.list[0]!;

const replyRecipients = original.replyTo ?? original.from!;
const replySubject = `Re: ${original.subject}`;
const inReplyTo = original.messageId!;
const references = [
  ...(original.references ?? []),
  ...inReplyTo,
];
```

### Het antwoord opstellen en versturen

Zet `inReplyTo` op de `messageId` van het origineel, en `references` op de
`references` van het origineel gevolgd door zijn `messageId`. Servers gebruiken
deze headers om het antwoord in de thread van het origineel te plaatsen, en de
mailprogramma's van de ontvangers doen dat ook.

```ts
const replyDraft = client.api.Email.set({
  create: {
    reply: {
      keywords: { $draft: true },
      mailboxIds: { [draftMailboxId]: true },
      from: [
        { name: identity.name, email: identity.email },
      ],
      to: replyRecipients,
      subject: replySubject,
      inReplyTo,
      references,
      bodyValues: {
        text: { value: "Bedankt, dat komt me goed uit." },
      },
      textBody: [{ partId: "text", type: "text/plain" }],
    },
  },
});

await client.api.EmailSubmission.set({
  create: {
    submission: {
      emailId: replyDraft.createdRef("reply"),
      identityId: identity.id,
    },
  },
  onSuccessDestroyEmail: ["#submission"],
});
```

## Een e-mail verplaatsen

### De e-mail en de bestemming vinden

```ts
const [archives, newest] = await Promise.all([
  client.api.Mailbox.query({
    filter: { role: "archive" },
  }),
  client.api.Email.query({
    filter: { inMailbox: inboxId },
    sort: [{ property: "receivedAt", isAscending: false }],
    limit: 1,
  }),
]);

const archiveId = archives.ids[0]!;
const emailId = newest.ids[0]!;
```

### Verplaatsen

Een e-mail hoort bij elke map in zijn `mailboxIds`. Wil je hem verplaatsen,
vervang `mailboxIds` dan door de bestemming:

```ts
await client.api.Email.set({
  update: {
    [emailId]: {
      mailboxIds: { [archiveId]: true },
    },
  },
});
```

Op servers die mappen als labels gebruiken, kan een e-mail in meerdere mappen
tegelijk zitten. Wil je alleen de lidmaatschappen wijzigen die je noemt, patch
ze dan: `null` haalt de e-mail uit een map en `true` voegt hem toe. Andere
mappen waar de e-mail in zit, blijven zoals ze zijn.

```ts
import { patch } from "json-meta-client";

await client.api.Email.set({
  update: {
    [emailId]: {
      mailboxIds: patch({
        [inboxId]: null,
        [archiveId]: true,
      }),
    },
  },
});
```

De client verstuurt één pad per map, zoals `mailboxIds/<inbox-id>`. Zie
[Alleen enkele sleutels wijzigen](./features/method-calls.md#alleen-enkele-sleutels-wijzigen).

## Een e-mail als gelezen markeren

Trefwoorden patch je op dezelfde manier als mappen. Zet `$seen` op `true` om
een e-mail als gelezen te markeren, of op `null` om hem als ongelezen te
markeren.

```ts
await client.api.Email.set({
  update: {
    [emailId]: { keywords: patch({ $seen: true }) },
  },
});
```

## Bijlagen van een e-mail ophalen

### De bijlagen vinden

Vraag om de eigenschap `attachments`, en kies met `bodyProperties` welke
gegevens elke bijlage bevat.

```ts
const queryWithAttachments = client.api.Email.query({
  filter: { inMailbox: inboxId, hasAttachment: true },
  sort: [{ property: "receivedAt", isAscending: false }],
  limit: 1,
});

const getWithAttachments = await client.api.Email.get({
  ids: queryWithAttachments.resultRef("/ids"),
  properties: ["attachments"],
  bodyProperties: ["blobId", "name", "type", "size"],
});

const attachment =
  getWithAttachments.list[0]!.attachments[0]!;
```

### Eén bijlage downloaden

Geef de `blobId` en het `type` van de bijlage door aan `client.blob.download`,
samen met het e-mailaccount en een bestandsnaam. Het levert de
[`Response`](https://developer.mozilla.org/nl/docs/Web/API/Response) van de
server op, dus lees de body in de vorm die je nodig hebt.

```ts
const download = await client.blob.download({
  accountId: mailAccountId,
  blobId: attachment.blobId!,
  type: attachment.type,
  name: attachment.name ?? "attachment",
});

const contents = await download.blob();
```

## E-mails zoeken

Het filter `text` van `Email/query` zoekt naar woorden in de adressen, het
onderwerp en de body van een e-mail. Wil je laten zien waarom elke e-mail
overeenkwam, geef dan hetzelfde filter mee aan `SearchSnippet/get`, samen met
de ID's van de zoekopdracht. De `subject` en `preview` van elk fragment zijn
HTML, met de gevonden woorden tussen `<mark>`-tags. Beide zijn `null` als de
server er geen fragment voor heeft.

```ts
const searchEmails = client.api.Email.query({
  filter: { text: "invoice" },
  limit: 10,
});

const getSnippets = await client.api.SearchSnippet.get({
  filter: { text: "invoice" },
  emailIds: searchEmails.resultRef("/ids"),
});

for (const snippet of getSnippets.list) {
  console.log(
    snippet.emailId,
    snippet.subject,
    snippet.preview,
  );
}
```

## E-mails gesynchroniseerd houden

Elk `/get`-antwoord bevat een `state`. Bewaar de nieuwste, en vraag
`Email/changes` wat er sindsdien is gebeurd wanneer de server een
`Email`-wijziging meldt. Resultaatverwijzingen halen de aangemaakte en
bijgewerkte e-mails op in hetzelfde verzoek.

```ts
let emailState = getEmails.state;

void client.onStateChange(async (error, change) => {
  if (
    error ||
    change.entity !== "Email" ||
    !change.isPrimaryAccount
  ) {
    return;
  }

  const emailChanges = client.api.Email.changes({
    sinceState: emailState,
  });

  const [changes, created, updated] = await Promise.all([
    emailChanges,
    client.api.Email.get({
      ids: emailChanges.resultRef("/created"),
      properties: ["from", "subject", "receivedAt"],
    }),
    client.api.Email.get({
      ids: emailChanges.resultRef("/updated"),
      properties: ["keywords", "mailboxIds"],
    }),
  ]);

  emailState = changes.newState;

  console.log("Aangemaakt", created.list);
  console.log("Bijgewerkt", updated.list);
  console.log("Verwijderd", changes.destroyed);
});
```

De server kan maar een deel van de wijzigingen teruggeven, bijvoorbeeld als je
`maxChanges` meegeeft. Is `hasMoreChanges` `true`, roep `Email/changes` dan
opnieuw aan met de nieuwe status, totdat het `false` is. Zie
[Events](./features/events.md) voor meer over de handler.

## Een afwezigheidsbericht instellen

Het afwezigheidsbericht heeft de capability `vacationResponse` nodig. Elk
account heeft er één, met de ID `singleton`, die je bijwerkt om hem aan of uit
te zetten.

```ts
import { JsonMetaClient } from "json-meta-client";

const vacationClient = new JsonMetaClient({
  auth: "<credentials>",
  sessionUrl: "<server>/.well-known/jmap",
  capabilities: ["mail", "submission", "vacationResponse"],
});

await vacationClient.api.VacationResponse.set({
  update: {
    singleton: {
      isEnabled: true,
      fromDate: "2026-12-22T00:00:00Z",
      toDate: "2027-01-05T00:00:00Z",
      subject: "Niet op kantoor",
      textBody:
        "Ik ben afwezig tot 5 januari en reageer zodra ik terug ben.",
    },
  },
});
```

Zet `isEnabled` op `false` om hem uit te zetten.
