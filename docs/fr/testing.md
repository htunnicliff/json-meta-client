---
sourceHash: 6078a843bf0d82380688d1dc747d8edb464bf568
---

# Tests

Le code qui utilise le client peut être testé sans serveur JMAP. Le client
effectue chaque requête HTTP via le `fetch` global : un test peut donc répondre
lui-même à ces requêtes. Les exemples de cette page utilisent
[Vitest](https://vitest.dev/), mais la même approche fonctionne avec n'importe
quel exécuteur de tests.

## Simuler le réseau

Le client appelle `fetch` avec un seul argument de type
[`Request`](https://developer.mozilla.org/fr/docs/Web/API/Request). Il récupère
d'abord la session depuis `sessionUrl`, puis envoie chaque lot d'appels de
méthode à l'`apiUrl` de la session sous forme de requête JMAP.

Un faux serveur a besoin d'une session à renvoyer. Le client en lit les
parties suivantes :

- `apiUrl`, où il envoie les appels de méthode.
- `uploadUrl` et `downloadUrl`, les modèles d'URL pour les
  [transferts de blobs](./features/blobs.md).
- `eventSourceUrl`, le modèle d'URL pour les
  [changements d'état](./features/events.md).
- `primaryAccounts`, qui donne aux appels de méthode leur `accountId` par
  défaut. Incluez l'URN de chaque capacité avec laquelle le client est
  configuré.
- `accounts`, chacun avec ses `accountCapabilities`. Le client les lit
  lorsqu'une URN n'a pas de compte principal, et lorsqu'il vérifie que le
  serveur prend en charge les capacités configurées.
- `capabilities`. Le client émet un avertissement lorsqu'une capacité
  configurée est absente à la fois de `capabilities` et de tous les comptes.
  La RFC 8620 exige aussi `urn:ietf:params:jmap:core` ici, avec les limites du
  serveur.

```ts
import type { Config } from "json-meta-client";
import { JsonMetaClient } from "json-meta-client";
import { afterEach, vi } from "vitest";

const sessionUrl =
  "https://jmap.example.test/.well-known/jmap";
const mailUrn = "urn:ietf:params:jmap:mail";

const session = {
  apiUrl: "https://jmap.example.test/api",
  uploadUrl: "https://jmap.example.test/upload/{accountId}",
  downloadUrl:
    "https://jmap.example.test/download/{accountId}/{blobId}/{name}?type={type}",
  eventSourceUrl:
    "https://jmap.example.test/events?types={types}&closeafter={closeafter}&ping={ping}",
  primaryAccounts: { [mailUrn]: "A1" },
  accounts: {
    A1: {
      name: "test@example.test",
      isPersonal: true,
      isReadOnly: false,
      accountCapabilities: { [mailUrn]: {} },
    },
  },
  capabilities: {
    "urn:ietf:params:jmap:core": {
      maxSizeUpload: 50_000_000,
      maxConcurrentUpload: 4,
      maxSizeRequest: 10_000_000,
      maxConcurrentRequests: 4,
      maxCallsInRequest: 16,
      maxObjectsInGet: 256,
      maxObjectsInSet: 128,
      collationAlgorithms: [],
    },
    [mailUrn]: {},
  },
  username: "test@example.test",
  state: "session-1",
};

type Invocation = [
  name: string,
  args: Record<string, unknown>,
  callId: string,
];

/**
 * Répondre à la requête de session avec la fausse session, et à chaque
 * requête JMAP avec les réponses de méthode que renvoie `respond`
 */
function serve(
  respond: (methodCalls: Invocation[]) => Invocation[],
) {
  const fetch = vi.fn(async (request: Request) => {
    if (request.url === sessionUrl) {
      return Response.json(session);
    }
    const { methodCalls } = await request.json();
    return Response.json({
      methodResponses: respond(methodCalls),
      sessionState: session.state,
    });
  });
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

function createClient(
  options: Partial<Config<["mail"]>> = {},
) {
  return new JsonMetaClient({
    sessionUrl,
    auth: "test-token",
    capabilities: ["mail"],
    ...options,
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
});
```

Créez un nouveau client dans chaque test. Un client récupère la session une
fois et la met en cache, y compris en cas d'échec : un client partagé entre
plusieurs tests transporte donc la session d'un test dans le suivant.

Une fois le serveur en place, un test répond aux appels qu'il attend et vérifie
ce que fait le code testé avec les résultats :

```ts
import { expect, test } from "vitest";

test("finds the inbox", async () => {
  serve((methodCalls) =>
    methodCalls.map(([name, , callId]) => [
      name,
      {
        accountId: "A1",
        queryState: "q1",
        canCalculateChanges: false,
        position: 0,
        ids: ["M1"],
      },
      callId,
    ]),
  );

  const { ids } = await createClient().api.Mailbox.query({
    filter: { role: "inbox" },
  });

  expect(ids).toEqual(["M1"]);
});
```

Au lieu de remplacer `fetch` à la main, vous pouvez intercepter les requêtes
avec une bibliothèque comme [MSW](https://mswjs.io/) ou
[nock](https://github.com/nock/nock). Les tests de la bibliothèque elle-même
utilisent nock.

## Identifiants d'appel prévisibles

Le serveur répond à chaque appel de méthode avec l'identifiant de l'appel, et
le client règle chaque appel en attente à partir de la réponse qui porte son
identifiant. Par défaut, le client produit des identifiants comme
`Mailbox/query::3f9a1c02`, avec des chiffres hexadécimaux aléatoires : un test
ne peut donc pas les écrire à l'avance. Il existe trois façons de les
connaître.

Chaque appel de méthode en attente possède les propriétés `$id` et `$method`.
Effectuez d'abord les appels, puis répondez à chacun d'après son identifiant :

```ts
test("lists unread emails", async () => {
  const client = createClient();

  const queryUnread = client.api.Email.query({
    filter: { notKeyword: "$seen" },
  });
  const getUnread = client.api.Email.get({
    ids: queryUnread.resultRef("/ids"),
    properties: ["subject"],
  });

  serve(() => [
    [
      queryUnread.$method,
      {
        accountId: "A1",
        queryState: "q1",
        canCalculateChanges: false,
        position: 0,
        ids: ["E1"],
      },
      queryUnread.$id,
    ],
    [
      getUnread.$method,
      {
        accountId: "A1",
        state: "e1",
        list: [{ id: "E1", subject: "Hello" }],
        notFound: [],
      },
      getUnread.$id,
    ],
  ]);

  const { list } = await getUnread;

  expect(list).toEqual([{ id: "E1", subject: "Hello" }]);
});
```

Les appels ne sont pas envoyés avant que la tâche en cours ne cède la main :
les servir juste après les avoir effectués est donc suffisamment tôt.

Pour choisir vous-même l'identifiant d'un appel, passez `{ id }` comme second
argument. Il remplace l'identifiant généré pour cet appel :

```ts
test("queries mailboxes by role", async () => {
  serve(() => [
    [
      "Mailbox/query",
      {
        accountId: "A1",
        queryState: "q1",
        canCalculateChanges: false,
        position: 0,
        ids: ["M2"],
      },
      "drafts",
    ],
  ]);

  const { ids } = await createClient().api.Mailbox.query(
    { filter: { role: "drafts" } },
    { id: "drafts" },
  );

  expect(ids).toEqual(["M2"]);
});
```

Pour rendre tous les identifiants prévisibles, donnez au client une fonction
[`generateMethodCallId`](./reference/api.md#generatemethodcallid-facultatif).
Un compteur qui repart de zéro pour chaque client donne les mêmes identifiants
à chaque exécution, ce qui garde les instantanés stables :

```ts
function createCountingClient(
  options: Partial<Config<["mail"]>> = {},
) {
  let calls = 0;
  return createClient({
    generateMethodCallId: () => `c${calls++}`,
    ...options,
  });
}
```

## Inspecter les requêtes

Pour vérifier ce que le client envoie, capturez la requête JMAP avec un hook
[`beforeJmapRequest`](./advanced/hooks.md#beforejmaprequest-afterjmapresponse).
Il reçoit la requête juste avant sa sérialisation, avec chaque `accountId` par
défaut renseigné. Renvoyez-la inchangée, puis comparez-la à un instantané en
ligne :

```ts
test("asks for the inbox by role", async () => {
  const sent: unknown[] = [];
  const client = createCountingClient({
    hooks: {
      beforeJmapRequest: [
        ({ jmapRequest }) => {
          sent.push(jmapRequest);
          return jmapRequest;
        },
      ],
    },
  });

  serve((methodCalls) =>
    methodCalls.map(([name, , callId]) => [
      name,
      {},
      callId,
    ]),
  );

  await client.api.Mailbox.query({
    filter: { role: "inbox" },
  });

  expect(sent).toMatchInlineSnapshot(`
    [
      {
        "methodCalls": [
          [
            "Mailbox/query",
            {
              "accountId": "A1",
              "filter": {
                "role": "inbox",
              },
            },
            "c0",
          ],
        ],
        "using": [
          "urn:ietf:params:jmap:core",
          "urn:ietf:params:jmap:mail",
        ],
      },
    ]
  `);
});
```

Pour vérifier la requête HTTP elle-même, comme ses en-têtes, utilisez plutôt
un hook [`beforeFetch`](./advanced/hooks.md#beforefetch-afterfetch). Il
s'exécute pour chaque requête, y compris la requête de session, et ne doit pas
lire le corps : lisez-en une copie, comme dans
`await httpRequest.clone().json()`. Le mock de `fetch` que renvoie `serve`
enregistre aussi chaque `Request` qu'il reçoit.

## Simuler des erreurs

Un appel de méthode échoue isolément lorsque le serveur y répond par une
réponse `error`. L'appel est rejeté avec une `JmapError` dont le `type` est
celui de l'erreur, tandis que les autres appels du lot sont tout de même
résolus. Vérifiez l'erreur avec `isJmapError` :

```ts
import { isHttpError, isJmapError } from "json-meta-client";
import { assert } from "vitest";
```

```ts
test("reports a missing account", async () => {
  serve((methodCalls) =>
    methodCalls.map(([, , callId]) => [
      "error",
      { type: "accountNotFound" },
      callId,
    ]),
  );

  const error = await createClient()
    .api.Mailbox.get({ accountId: "A2" })
    .catch((error: unknown) => error);

  assert(isJmapError(error));
  expect(error.type).toBe("accountNotFound");
});
```

Lorsque la réponse HTTP n'indique pas un succès, chaque appel du lot est
rejeté avec une `HttpError`. Son `status` est le statut de la réponse, et son
message est le `detail` d'un corps de type « problem details », lorsque le
serveur en envoie un :

```ts
test("reports a rejected request", async () => {
  vi.stubGlobal("fetch", async (request: Request) =>
    request.url === sessionUrl
      ? Response.json(session)
      : Response.json(
          {
            type: "urn:ietf:params:jmap:error:limit",
            limit: "maxCallsInRequest",
            status: 400,
            detail: "Too many method calls",
          },
          { status: 400 },
        ),
  );

  const error = await createClient()
    .api.Mailbox.get()
    .catch((error: unknown) => error);

  assert(isHttpError(error));
  expect(error.status).toBe(400);
  expect(error.message).toBe("Too many method calls");
});
```

Un `fetch` qui lève une exception, comme lorsque le serveur est injoignable,
rejette les appels avec une `NetworkError` ; vérifiez-la avec
`isNetworkError`. Consultez [Erreurs](./reference/errors.md) pour connaître
toutes les erreurs que lève le client.

## Tester avec un vrai serveur

Un faux serveur ne répond que de la manière prévue par votre test. Pour
vérifier que votre code fonctionne avec un vrai serveur JMAP, exécutez-en un
dans vos tests. Les tests d'intégration de cette bibliothèque exécutent
[Stalwart](https://stalw.art/) dans un conteneur avec
[Testcontainers](https://testcontainers.com/), qui nécessite Docker ou un autre
environnement d'exécution de conteneurs compatible.

Un fichier de [configuration globale](https://vitest.dev/config/globalsetup)
Vitest démarre le conteneur une fois pour toute l'exécution, crée un
utilisateur et partage ses identifiants avec les tests. Stalwart construit les
URL de sa session à partir de `STALWART_PUBLIC_URL` : la configuration choisit
donc le port de l'hôte avant le démarrage du conteneur :

```ts
import {
  GenericContainer,
  getContainerRuntimeClient,
  RandomPortGenerator,
  Wait,
} from "testcontainers";
import type { TestProject } from "vitest/node";

declare module "vitest" {
  export interface ProvidedContext {
    jmap: {
      sessionUrl: string;
      username: string;
      password: string;
    };
  }
}

export default async function setup(project: TestProject) {
  const runtime = await getContainerRuntimeClient();
  const host = runtime.info.containerRuntime.host;
  const port =
    await new RandomPortGenerator().generatePort();
  const baseUrl = `http://${host}:${port}`;

  const container = await new GenericContainer(
    "stalwartlabs/stalwart:v1.1.0",
  )
    .withEnvironment({
      STALWART_RECOVERY_ADMIN: "admin:admin-password",
      STALWART_PUBLIC_URL: baseUrl,
    })
    .withExposedPorts({ container: 8080, host: port })
    .withWaitStrategy(
      Wait.forHttp("/healthz/live", 8080).forStatusCode(
        200,
      ),
    )
    .start();

  // Créer un utilisateur avec l'API d'administration de Stalwart, en tant qu'administrateur
  const username = "test@example.test";
  const password = "test-password";

  project.provide("jmap", {
    sessionUrl: `${baseUrl}/.well-known/jmap`,
    username,
    password,
  });

  return () => container.stop();
}
```

Chaque fichier de test crée ensuite un client avec `inject("jmap")` et envoie
de vraies requêtes. Le
[fichier de configuration](https://github.com/htunnicliff/json-meta-client/blob/main/src/__test__/integration/setup.ts)
de la bibliothèque montre l'ensemble du processus, y compris la création de
l'utilisateur via l'API d'administration de Stalwart avec une
[capacité personnalisée](./advanced/extending.md#definir-une-capacite). Comme
tous les tests partagent un même compte, donnez des noms uniques aux objets que
crée chaque test.

## Tests de types

Lorsque vous définissez une [capacité personnalisée](./advanced/extending.md),
des tests de types peuvent vérifier que ses contrats de méthode donnent les
types d'arguments et de résultats attendus. `expectTypeOf` de Vitest compare
les types lors de la vérification des fichiers de test, et `@ts-expect-error`
vérifie qu'un appel est refusé :

```ts
import { defineCapability } from "json-meta-client";
import { expectTypeOf } from "vitest";

interface Note {
  id: string;
  title: string;
}

const notes = defineCapability({
  urn: "urn:example:notes",
  entities: ["Note"],
}).withMethods<{
  Note: {
    get: {
      input: { accountId: string; ids: string[] };
      output: { list: Note[] };
    };
  };
}>();

test("Note/get takes IDs and returns notes", () => {
  const notesClient = new JsonMetaClient({
    sessionUrl,
    auth: "test-token",
    capabilities: [notes],
  });

  const getNotes = notesClient.api.Note.get({
    ids: ["N1"],
  });
  expectTypeOf<Awaited<typeof getNotes>>().toEqualTypeOf<{
    list: Note[];
  }>();

  // @ts-expect-error `ids` est obligatoire
  void notesClient.api.Note.get();
});
```

Placez les tests de types dans des fichiers dont le nom se termine par
`.test-d.ts`, et activez la
[vérification des types](https://vitest.dev/guide/testing-types) de Vitest avec
`typecheck: { enabled: true }`. Vitest vérifie les types de ces fichiers sans
les exécuter : les appels de méthode qu'ils contiennent n'atteignent donc
jamais un serveur.
