---
sourceHash: 952fd9a7205b1d22298dae0934314b1b1df30385
---

# Exemples

Ces exemples utilisent le `client` configuré dans
[Configuration](./getting-started.md#configuration), et chacun s'appuie sur les
valeurs trouvées par les exemples qui le précèdent.

## Obtenir la session

Le client récupère la session une fois et la met en cache. Appelez
`refreshSession()` pour la récupérer à nouveau, par exemple lorsque le serveur
signale un nouvel état de session.

```ts
// Obtenir la session actuelle (en cache)
const session = await client.session;

// Obtenir une session fraîche
const freshSession = await client.refreshSession();
```

## Trouver la boîte de réception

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

## Lister les e-mails non lus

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

## Envoyer un e-mail

### Préparation

Avant l'envoi, il faut connaître la boîte des brouillons et l'identité
d'expédition.

```ts
const [mailboxes, identities] = await Promise.all([
  client.api.Mailbox.query({
    filter: { role: "drafts" },
  }),
  // Omettre `ids` renvoie toutes les identités
  client.api.Identity.get(),
]);

const draftMailboxId = mailboxes.ids[0]!;
const identity = identities.list[0]!;
```

### Rédiger et envoyer

Les clés de `create`, comme `draft` ci-dessous, sont des identifiants de
création. Elles nomment chaque nouvel objet pour que la réponse, et les appels
suivants de la même requête, puissent y faire référence. Un identifiant de
création peut être n'importe quelle chaîne ; des identifiants courts et
descriptifs sont plus faciles à suivre lors du débogage.

```ts
const bodyId = "body";

const draft = client.api.Email.set({
  create: {
    draft: {
      // Marquer l'e-mail comme brouillon
      keywords: { $draft: true },

      // Placer le brouillon dans la boîte des brouillons
      mailboxIds: { [draftMailboxId]: true },

      // Champs habituels d'un e-mail
      from: [
        { name: identity.name, email: identity.email },
      ],
      to: [{ name: null, email: "someone@example.com" }],
      subject: "Bonjour",

      // Définir le corps
      bodyValues: {
        [bodyId]: {
          value:
            "Bonjour !\nJ'espère que vous allez bien.\nCordialement,\nMoi",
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
    // Envoyer l'e-mail qui vient d'être créé
    submission: {
      emailId: draft.createdRef("draft"),
      identityId: identity.id,
    },
  },

  // Supprimer le brouillon s'il est envoyé avec succès
  onSuccessDestroyEmail: ["#submission"],
});
```

## Envoyer une pièce jointe

### Téléverser le fichier

Téléversez d'abord le contenu du fichier. Les transferts de blob précisent
toujours leur compte, lisez donc le compte de messagerie depuis la session.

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

### Joindre et envoyer

Désignez le téléversement par son `blobId` dans les `attachments` du
brouillon, puis envoyez le brouillon comme précédemment.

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
      subject: "Rapport de janvier",
      bodyValues: {
        text: { value: "Le rapport est en pièce jointe." },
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

## Répondre à un e-mail

### Obtenir l'original

Récupérez dans l'e-mail le plus récent de la boîte de réception les en-têtes
dont une réponse a besoin : à qui répondre, l'objet, et les identifiants de
message qui situent la réponse dans la conversation.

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

### Rédiger et envoyer la réponse

Définissez `inReplyTo` avec le `messageId` de l'original, et `references` avec
les `references` de l'original suivies de son `messageId`. Les serveurs
utilisent ces en-têtes pour placer la réponse dans le fil de l'original, tout
comme les applications de messagerie des destinataires.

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
        text: { value: "Merci, cela me convient." },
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

## Déplacer un e-mail

### Trouver l'e-mail et sa destination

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

### Le déplacer

Un e-mail appartient à chaque boîte de ses `mailboxIds`. Pour le déplacer,
remplacez `mailboxIds` par la destination :

```ts
await client.api.Email.set({
  update: {
    [emailId]: {
      mailboxIds: { [archiveId]: true },
    },
  },
});
```

Sur les serveurs qui utilisent les boîtes comme des libellés, un e-mail peut se
trouver dans plusieurs boîtes à la fois. Pour ne modifier que les
appartenances que vous nommez, appliquez-leur plutôt un patch : `null` retire
l'e-mail d'une boîte, et `true` l'y ajoute. Les autres boîtes de l'e-mail
restent inchangées.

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

Le client envoie un chemin par boîte, comme `mailboxIds/<inbox-id>`.
Consultez [Modifier seulement certaines clés](./features/method-calls.md#modifier-seulement-certaines-cles).

## Marquer un e-mail comme lu

Les mots-clés se modifient de la même façon que les boîtes. Définissez `$seen`
à `true` pour marquer un e-mail comme lu, ou à `null` pour le marquer comme non
lu.

```ts
await client.api.Email.set({
  update: {
    [emailId]: { keywords: patch({ $seen: true }) },
  },
});
```

## Obtenir les pièces jointes d'un e-mail

### Trouver les pièces jointes

Demandez la propriété `attachments`, et utilisez `bodyProperties` pour choisir
les détails que comporte chaque pièce jointe.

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

### En télécharger une

Passez le `blobId` et le `type` de la pièce jointe à `client.blob.download`,
avec le compte de messagerie et un nom de fichier. La méthode se résout avec la
[`Response`](https://developer.mozilla.org/fr/docs/Web/API/Response) du
serveur : lisez donc le corps sous la forme dont vous avez besoin.

```ts
const download = await client.blob.download({
  accountId: mailAccountId,
  blobId: attachment.blobId!,
  type: attachment.type,
  name: attachment.name ?? "attachment",
});

const contents = await download.blob();
```

## Rechercher des e-mails

Le filtre `text` de `Email/query` cherche des mots dans les adresses, l'objet
et le corps d'un e-mail. Pour montrer pourquoi chaque e-mail correspond,
passez le même filtre à `SearchSnippet/get` avec les identifiants de la
recherche. Le `subject` et le `preview` de chaque extrait sont du HTML, dans
lequel les mots correspondants sont entourés de balises `<mark>`. L'un ou
l'autre vaut `null` lorsque le serveur n'a aucun extrait à montrer.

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

## Garder les e-mails synchronisés

Chaque réponse `/get` comporte un `state`. Conservez le plus récent, et
lorsque le serveur signale un changement `Email`, demandez à `Email/changes` ce
qui s'est passé depuis. Des références de résultat récupèrent les e-mails créés
et modifiés dans la même requête.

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

  console.log("Créés", created.list);
  console.log("Modifiés", updated.list);
  console.log("Supprimés", changes.destroyed);
});
```

Le serveur peut ne renvoyer qu'une partie des changements, par exemple lorsque
vous passez `maxChanges`. Lorsque `hasMoreChanges` vaut `true`, appelez de
nouveau `Email/changes` avec le nouvel état jusqu'à ce qu'il vaille `false`.
Consultez [Événements](./features/events.md) pour en savoir plus sur le
gestionnaire.

## Définir une réponse automatique d'absence

La réponse d'absence nécessite la capacité `vacationResponse`. Chaque compte en
possède une, avec l'identifiant `singleton`, que vous modifiez pour l'activer
ou la désactiver.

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
      subject: "Absent du bureau",
      textBody:
        "Je suis absent jusqu'au 5 janvier et vous répondrai à mon retour.",
    },
  },
});
```

Pour la désactiver, passez `isEnabled` à `false`.
