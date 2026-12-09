---
sourceHash: ba32197ccaa3528f3f5b3b78d8f37a211073a511
---

# Capacités

Cette page liste toutes les capacités que le client connaît par leur nom.
Passez un nom dans l'option [`capabilities`](./api.md#capabilities) pour activer
les entités et les méthodes de cette capacité sur `client.api`, et pour typer
ses détails sur la session. Pour une introduction guidée, consultez le
[guide des capacités](../features/capabilities.md).

Chaque entrée ci-dessous est générée à partir du code source de la
bibliothèque : elle correspond donc toujours à la version installée.

- **URN** : l'identifiant que le client envoie dans le tableau `using` d'une
  requête JMAP.
- **Spécification** : le document qui définit la capacité.
- **Envoie aussi** : les autres URN que le client ajoute à `using` lors de
  l'appel des méthodes de la capacité.
- **Étend** : la capacité dont celle-ci complète les contrats de méthode. Le
  client doit être configuré avec les deux.
- **Sans compte par défaut** : les méthodes pour lesquelles le client ne
  renseigne pas `accountId` ; l'appel doit donc en passer un.
- **Méthodes** : les méthodes de chaque entité, appelées sous la forme
  `client.api.<Entity>.<method>()`.
- **Détails du compte** et **Détails de la session** : les champs typés de
  `session.accounts[id].accountCapabilities[urn]` et de
  `session.capabilities[urn]`. Consultez
  [Lire les détails d'une capacité](../features/capabilities.md#lire-les-details-d-une-capacite).

## Capacité par défaut

`core` (`urn:ietf:params:jmap:core`) est toujours activée, qu'elle soit listée
ou non dans `capabilities`. Chaque requête JMAP inclut son URN, et ses méthodes,
`Core/echo`, `Blob/copy`, `PushSubscription/get` et `PushSubscription/set`, sont
toujours disponibles sur `client.api`. Ses détails de session, comme
`maxCallsInRequest` et `maxSizeUpload`, sont typés sur la session de chaque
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

## Intégrées

<section v-for="[name, capability] in ready" :key="name">
  <h3 :id="name"><code>{{name}}</code></h3>
  <CapabilityTable :capability="capability" />
</section>

## Communautaires

Les capacités communautaires sont définies par un éditeur de serveur plutôt que
par une RFC. Leur nom commence par `community:`, et elles s'activent de la même
façon que les autres.

<section v-for="[name, capability] in community" :key="name">
  <h3 :id="name"><code>{{name}}</code></h3>
  <CapabilityTable :capability="capability" />
</section>

## Par entité

Une entité qui figure dans plusieurs capacités, comme `Blob`, envoie l'URN de
chaque capacité activée qui la déclare.

<table>
  <thead>
    <tr>
      <th>Entité</th>
      <th>Capacités</th>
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
