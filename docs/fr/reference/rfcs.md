---
sourceHash: f27763c64a63f2d3959c9bd2e7eb343a6e84751c
---

# RFC

Le client implémente ces spécifications JMAP. **Types** signifie que les
objets, les arguments de méthode et les détails de capacité de la
spécification sont typés. **Exécution** signifie que le client peut appeler les
méthodes de la spécification une fois la capacité indiquée activée. Consultez
la [référence des capacités](./capabilities.md) pour les méthodes de chaque
capacité.

| Standard                                             | Titre                                     | Capacité                                                                                                                                 | Types | Exécution |
| ---------------------------------------------------- | ----------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | ----- | --------- |
| [RFC 8620](https://www.rfc-editor.org/info/rfc8620/) | The JSON Meta Application Protocol (JMAP) | [`core`](./capabilities.md#capacite-par-defaut) (toujours active)                                                                        | ✅    | ✅        |
| [RFC 8621](https://www.rfc-editor.org/info/rfc8621/) | JMAP for Mail                             | [`mail`](./capabilities.md#mail), [`submission`](./capabilities.md#submission), [`vacationResponse`](./capabilities.md#vacationResponse) | ✅    | ✅        |
| [RFC 9007](https://www.rfc-editor.org/info/rfc9007/) | JMAP MDN                                  | [`mdn`](./capabilities.md#mdn)                                                                                                           | ✅    | ✅        |
| [RFC 9219](https://www.rfc-editor.org/info/rfc9219/) | JMAP S/MIME Signature Verification        | [`smime`](./capabilities.md#smime)                                                                                                       | ✅    | ✅        |
| [RFC 9404](https://www.rfc-editor.org/info/rfc9404/) | JMAP for Blob Management                  | [`blob`](./capabilities.md#blob)                                                                                                         | ✅    | ✅        |
| [RFC 9425](https://www.rfc-editor.org/info/rfc9425/) | JMAP for Quotas                           | [`quota`](./capabilities.md#quota)                                                                                                       | ✅    | ✅        |
| [RFC 9553](https://www.rfc-editor.org/info/rfc9553/) | JSContact                                 | [`contacts`](./capabilities.md#contacts) (format de données de `ContactCard`)                                                            | ✅    | ✅        |
| [RFC 9610](https://www.rfc-editor.org/info/rfc9610/) | JMAP for Contacts                         | [`contacts`](./capabilities.md#contacts)                                                                                                 | ✅    | ✅        |
| [RFC 9661](https://www.rfc-editor.org/info/rfc9661/) | JMAP for Sieve Scripts                    | [`sieve`](./capabilities.md#sieve)                                                                                                       | ✅    | ✅        |
| [RFC 9670](https://www.rfc-editor.org/info/rfc9670/) | JMAP for Sharing                          | [`sharing`](./capabilities.md#sharing)                                                                                                   | ✅    | ✅        |
| [RFC 9749](https://www.rfc-editor.org/info/rfc9749/) | JMAP VAPID                                | Aucune (voir la [remarque](#remarque-sur-vapid))                                                                                         | ✅    | ❌        |
| [RFC 8887](https://www.rfc-editor.org/info/rfc8887/) | JMAP Subprotocol for WebSocket            | Aucune (voir la [remarque](#remarque-sur-la-prise-en-charge-de-websocket))                                                               | ✅    | ✅        |

## Remarque sur VAPID

La RFC 9749 ne définit aucune méthode. Elle ajoute une capacité valable pour
tout le serveur, `urn:ietf:params:jmap:webpush-vapid`, dont un client transmet
l'`applicationServerKey` à son service de push lorsqu'il crée une
`PushSubscription`. La bibliothèque type cette capacité sur chaque session : il
n'y a donc rien à activer :

```ts
const session = await client.session;
const vapid =
  session.capabilities[
    "urn:ietf:params:jmap:webpush-vapid"
  ];

if (vapid) {
  console.log(vapid.applicationServerKey);
}
```

La création de l'abonnement elle-même utilise `PushSubscription/set` de `core`.

## Remarque sur la prise en charge de WebSocket

La RFC 8887 ne nécessite aucune capacité dans `capabilities`. Le client envoie
les requêtes JMAP par HTTP, sauf s'il est configuré avec
[`webSocketTransport()`](./api.md#websockettransport). Dans ce cas, les appels
de méthode et les changements d'état poussés partagent un même WebSocket, à
l'URL indiquée dans la capacité `urn:ietf:params:jmap:websocket` de la session.
Consultez [Transports](../advanced/transports.md).
