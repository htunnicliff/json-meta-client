---
sourceHash: ba32197ccaa3528f3f5b3b78d8f37a211073a511
---

# Capabilities

Deze pagina noemt elke capability die de client bij naam kent. Geef een naam
mee in de optie [`capabilities`](./api.md#capabilities) om de entiteiten en
methoden van die capability in te schakelen op `client.api`, en om de gegevens
ervan op de sessie te typeren. Een begeleide introductie vind je in de
[gids over capabilities](../features/capabilities.md).

Elk item hieronder wordt gegenereerd uit de broncode van de bibliotheek, dus
het komt altijd overeen met de geïnstalleerde versie:

- **URN**: de identificatie die de client meestuurt in de array `using` van een
  JMAP-verzoek.
- **Specificatie**: het document dat de capability definieert.
- **Stuurt ook**: andere URN's die de client aan `using` toevoegt bij het
  aanroepen van de methoden van de capability.
- **Breidt uit**: de capability waarvan deze de methodecontracten aanvult. De
  client moet met allebei worden geconfigureerd.
- **Geen standaardaccount**: methoden waarvoor de client `accountId` niet
  invult, dus de aanroep moet er een meegeven.
- **Methoden**: de methoden van elke entiteit, aangeroepen als
  `client.api.<Entity>.<method>()`.
- **Accountgegevens** en **Sessiegegevens**: de getypeerde velden van
  `session.accounts[id].accountCapabilities[urn]` en
  `session.capabilities[urn]`. Zie
  [Gegevens van een capability lezen](../features/capabilities.md#gegevens-van-een-capability-lezen).

## Standaardcapability

`core` (`urn:ietf:params:jmap:core`) is altijd ingeschakeld, of hij nu in
`capabilities` staat of niet. Elk JMAP-verzoek bevat zijn URN, en zijn methoden,
`Core/echo`, `Blob/copy`, `PushSubscription/get` en `PushSubscription/set`, zijn
altijd beschikbaar op `client.api`. Zijn sessiegegevens, zoals
`maxCallsInRequest` en `maxSizeUpload`, zijn getypeerd op de sessie van elke
client.

```ts
const session = await client.session;
const limits =
  session.capabilities["urn:ietf:params:jmap:core"]!;

console.log(limits.maxCallsInRequest, limits.maxSizeUpload);
```

<script setup>
  import { data as builtIns } from '../../reference/capabilities.data.ts';
  import CapabilityTable from '../../reference/CapabilityTable.vue';

  const community = Object.entries(builtIns).filter(
    ([name]) => name.startsWith('community:')
  );

  const ready = Object.entries(builtIns).filter(
    ([name]) => !name.startsWith('community:')
  );

  const allEntities = new Set(
    Object.values(builtIns).flatMap(c => c.entities)
  );

  const capabilitiesByEntity = new Map(
    [...allEntities].sort().map(
      (entity) => [
        entity,
        Object.entries(builtIns).filter(
          ([, { entities }]) => entities.includes(entity)
        ).map(([name]) => name)
      ]
    )
  );
</script>

## Ingebouwd

<section v-for="[name, capability] in ready" :key="name">
  <h3 :id="name"><code>{{name}}</code></h3>
  <CapabilityTable :capability="capability" />
</section>

## Community

Community-capabilities worden gedefinieerd door een serverleverancier in plaats
van door een RFC. Hun namen beginnen met `community:`, en je schakelt ze op
dezelfde manier in als de andere.

<section v-for="[name, capability] in community" :key="name">
  <h3 :id="name"><code>{{name}}</code></h3>
  <CapabilityTable :capability="capability" />
</section>

## Per entiteit

Een entiteit die in meer dan één capability voorkomt, zoals `Blob`, stuurt de
URN mee van elke ingeschakelde capability die haar declareert.

<table>
  <thead>
    <tr>
      <th>Entiteit</th>
      <th>Capabilities</th>
    </tr>
  </thead>
  <tbody>
    <tr v-for="[entity, capabilities] in capabilitiesByEntity">
      <td>{{entity}}</td>
      <td>
        <template v-for="(capability, index) in capabilities">
          <a :href="`#${capability}`"><code>{{capability}}</code></a>
          <span v-if="index != capabilities.length - 1">, </span>
        </template>
      </td>
    </tr>
  </tbody>
</table>
