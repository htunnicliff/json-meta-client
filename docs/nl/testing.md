---
sourceHash: 6078a843bf0d82380688d1dc747d8edb464bf568
---

# Testen

Code die de client gebruikt, kun je testen zonder JMAP-server. De client doet
elk HTTP-verzoek via de globale `fetch`, dus een test kan die verzoeken zelf
beantwoorden. De voorbeelden op deze pagina gebruiken
[Vitest](https://vitest.dev/), maar dezelfde aanpak werkt met elke testrunner.

## Het netwerk nabootsen

De client roept `fetch` aan met één
[`Request`](https://developer.mozilla.org/nl/docs/Web/API/Request) als
argument. Eerst haalt hij de sessie op van `sessionUrl`, daarna post hij elke
batch methodeaanroepen als JMAP-verzoek naar de `apiUrl` van de sessie.

Een nepserver heeft een sessie nodig om mee te antwoorden. De client leest
deze onderdelen ervan:

- `apiUrl`, waar hij methodeaanroepen naartoe post.
- `uploadUrl` en `downloadUrl`, de URL-sjablonen voor
  [blob-overdrachten](./features/blobs.md).
- `eventSourceUrl`, het URL-sjabloon voor
  [statuswijzigingen](./features/events.md).
- `primaryAccounts`, die methodeaanroepen hun standaard-`accountId` geeft.
  Neem de URN op van elke capability waarmee de client is geconfigureerd.
- `accounts`, elk met zijn `accountCapabilities`. De client leest die als een
  URN geen primair account heeft, en wanneer hij controleert of de server de
  geconfigureerde capabilities ondersteunt.
- `capabilities`. De client waarschuwt als een geconfigureerde capability
  zowel in `capabilities` als in elk account ontbreekt. RFC 8620 vereist hier
  ook `urn:ietf:params:jmap:core`, met de limieten van de server.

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
 * Beantwoord het sessieverzoek met de nepsessie, en elk JMAP-verzoek
 * met de methodeantwoorden die `respond` teruggeeft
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

Maak in elke test een nieuwe client. Een client haalt de sessie één keer op en
bewaart haar in de cache, ook als het ophalen mislukt, dus een client die
tussen tests wordt gedeeld, neemt de sessie van de ene test mee naar de
volgende.

Met de server op zijn plek beantwoordt een test de aanroepen die hij verwacht
en controleert hij wat de geteste code met de resultaten doet:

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

In plaats van `fetch` met de hand te vervangen, kun je verzoeken onderscheppen
met een bibliotheek als [MSW](https://mswjs.io/) of
[nock](https://github.com/nock/nock). De tests van de bibliotheek zelf
gebruiken nock.

## Voorspelbare aanroep-ID's

De server beantwoordt elke methodeaanroep met de ID van de aanroep, en de
client handelt elke openstaande aanroep af met het antwoord dat zijn ID
draagt. Standaard maakt de client ID's als `Mailbox/query::3f9a1c02`, met
willekeurige hexadecimale cijfers, dus een test kan ze niet vooraf
uitschrijven. Er zijn drie manieren om ze te kennen.

Elke openstaande methodeaanroep heeft de eigenschappen `$id` en `$method`.
Doe eerst de aanroepen en beantwoord ze daarna op ID:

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

De aanroepen worden pas verstuurd als de huidige taak de controle teruggeeft,
dus ze direct na het aanroepen serveren is vroeg genoeg.

Wil je zelf de ID van een aanroep kiezen, geef dan `{ id }` als tweede argument
mee. Die vervangt de gegenereerde ID voor die aanroep:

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

Wil je elke ID voorspelbaar maken, geef de client dan een
[`generateMethodCallId`](./reference/api.md#generatemethodcallid-optioneel)-functie.
Een teller die per client opnieuw begint, geeft bij elke run dezelfde ID's,
waardoor snapshots stabiel blijven:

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

## Verzoeken inspecteren

Wil je controleren wat de client verstuurt, vang het JMAP-verzoek dan op met
een [`beforeJmapRequest`](./advanced/hooks.md#beforejmaprequest-afterjmapresponse)-hook.
Die krijgt het verzoek vlak voordat het wordt geserialiseerd, met elke
standaard-`accountId` al ingevuld. Geef het ongewijzigd terug en vergelijk het
daarna met een inline snapshot:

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

Wil je het HTTP-verzoek zelf controleren, zoals de headers, gebruik dan een
[`beforeFetch`](./advanced/hooks.md#beforefetch-afterfetch)-hook. Die draait
voor elk verzoek, ook het sessieverzoek, en mag de body niet lezen: lees een
kopie, zoals in `await httpRequest.clone().json()`. De `fetch`-mock die `serve`
teruggeeft, legt ook elk `Request` vast dat hij ontvangt.

## Fouten simuleren

Een methodeaanroep faalt op zichzelf als de server hem beantwoordt met een
`error`-antwoord. De aanroep wordt geweigerd met een `JmapError` waarvan `type`
het type van de fout is, terwijl de andere aanroepen in de batch gewoon worden
afgehandeld. Controleer de fout met `isJmapError`:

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

Is het HTTP-antwoord niet succesvol, dan wordt elke aanroep in de batch
geweigerd met een `HttpError`. De `status` daarvan is de status van het
antwoord, en het bericht is de `detail` van een problem details-body, als de
server die meestuurt:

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

Een `fetch` die een fout gooit, zoals wanneer de server onbereikbaar is,
weigert de aanroepen met een `NetworkError`; controleer die met
`isNetworkError`. Zie [Fouten](./reference/errors.md) voor elke fout die de
client gooit.

## Testen tegen een echte server

Een nepserver antwoordt alleen zoals je test het zegt. Wil je controleren of je
code met een echte JMAP-server werkt, draai er dan een in je tests. De
integratietests van deze bibliotheek draaien [Stalwart](https://stalw.art/) in
een container met [Testcontainers](https://testcontainers.com/), waarvoor
Docker of een andere compatibele container-runtime nodig is.

Een Vitest-bestand voor [global setup](https://vitest.dev/config/globalsetup)
start de container één keer voor de hele run, maakt een gebruiker aan en
deelt diens inloggegevens met de tests. Stalwart bouwt de URL's in zijn sessie
op uit `STALWART_PUBLIC_URL`, dus de setup kiest de hostpoort voordat de
container start:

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

  // Maak als beheerder een gebruiker aan met de beheer-API van Stalwart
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

Elk testbestand maakt daarna een client met `inject("jmap")` en verstuurt echte
verzoeken. Het
[setup-bestand](https://github.com/htunnicliff/json-meta-client/blob/main/src/__test__/integration/setup.ts)
van de bibliotheek laat het hele proces zien, inclusief het aanmaken van de
gebruiker via de beheer-API van Stalwart met een
[eigen capability](./advanced/extending.md#een-capability-definieren). Omdat
alle tests één account delen, geef je de objecten die elke test aanmaakt unieke
namen.

## Typetests

Definieer je een [eigen capability](./advanced/extending.md), dan kunnen
typetests controleren of de methodecontracten de argument- en resultaattypes
geven die je verwacht. `expectTypeOf` van Vitest vergelijkt types wanneer de
testbestanden op types worden gecontroleerd, en `@ts-expect-error` controleert
of een aanroep wordt geweigerd:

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

  // @ts-expect-error `ids` is verplicht
  void notesClient.api.Note.get();
});
```

Zet typetests in bestanden die eindigen op `.test-d.ts`, en zet de
[typecontrole](https://vitest.dev/guide/testing-types) van Vitest aan met
`typecheck: { enabled: true }`. Vitest controleert de types van deze bestanden
zonder ze uit te voeren, dus de methodeaanroepen erin bereiken nooit een
server.
