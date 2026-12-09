---
sourceHash: f27763c64a63f2d3959c9bd2e7eb343a6e84751c
---

# RFC's

De client implementeert deze JMAP-specificaties. **Types** betekent dat de
objecten, methodeargumenten en capability-gegevens van de specificatie
getypeerd zijn. **Runtime** betekent dat de client de methoden van de
specificatie kan aanroepen zodra de genoemde capability is ingeschakeld. Zie de
[referentie van capabilities](./capabilities.md) voor de methoden van elke
capability.

| Standaard                                            | Titel                                     | Capability                                                                                                                               | Types | Runtime |
| ---------------------------------------------------- | ----------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | ----- | ------- |
| [RFC 8620](https://www.rfc-editor.org/info/rfc8620/) | The JSON Meta Application Protocol (JMAP) | [`core`](./capabilities.md#standaardcapability) (altijd aan)                                                                             | ✅    | ✅      |
| [RFC 8621](https://www.rfc-editor.org/info/rfc8621/) | JMAP for Mail                             | [`mail`](./capabilities.md#mail), [`submission`](./capabilities.md#submission), [`vacationResponse`](./capabilities.md#vacationResponse) | ✅    | ✅      |
| [RFC 9007](https://www.rfc-editor.org/info/rfc9007/) | JMAP MDN                                  | [`mdn`](./capabilities.md#mdn)                                                                                                           | ✅    | ✅      |
| [RFC 9219](https://www.rfc-editor.org/info/rfc9219/) | JMAP S/MIME Signature Verification        | [`smime`](./capabilities.md#smime)                                                                                                       | ✅    | ✅      |
| [RFC 9404](https://www.rfc-editor.org/info/rfc9404/) | JMAP for Blob Management                  | [`blob`](./capabilities.md#blob)                                                                                                         | ✅    | ✅      |
| [RFC 9425](https://www.rfc-editor.org/info/rfc9425/) | JMAP for Quotas                           | [`quota`](./capabilities.md#quota)                                                                                                       | ✅    | ✅      |
| [RFC 9553](https://www.rfc-editor.org/info/rfc9553/) | JSContact                                 | [`contacts`](./capabilities.md#contacts) (gegevensformaat van `ContactCard`)                                                             | ✅    | ✅      |
| [RFC 9610](https://www.rfc-editor.org/info/rfc9610/) | JMAP for Contacts                         | [`contacts`](./capabilities.md#contacts)                                                                                                 | ✅    | ✅      |
| [RFC 9661](https://www.rfc-editor.org/info/rfc9661/) | JMAP for Sieve Scripts                    | [`sieve`](./capabilities.md#sieve)                                                                                                       | ✅    | ✅      |
| [RFC 9670](https://www.rfc-editor.org/info/rfc9670/) | JMAP for Sharing                          | [`sharing`](./capabilities.md#sharing)                                                                                                   | ✅    | ✅      |
| [RFC 9749](https://www.rfc-editor.org/info/rfc9749/) | JMAP VAPID                                | Geen (zie [opmerking](#opmerking-over-vapid))                                                                                            | ✅    | ❌      |
| [RFC 8887](https://www.rfc-editor.org/info/rfc8887/) | JMAP Subprotocol for WebSocket            | Geen (zie [opmerking](#opmerking-over-websocket-ondersteuning))                                                                          | ✅    | ✅      |

## Opmerking over VAPID

RFC 9749 definieert geen methoden. Hij voegt een capability voor de hele server
toe, `urn:ietf:params:jmap:webpush-vapid`, waarvan een client de
`applicationServerKey` aan zijn pushdienst meegeeft wanneer hij een
`PushSubscription` aanmaakt. De bibliotheek typeert die capability op elke
sessie, dus er valt niets in te schakelen:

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

Het abonnement zelf maak je aan met `PushSubscription/set` uit `core`.

## Opmerking over WebSocket-ondersteuning

RFC 8887 heeft geen capability in `capabilities` nodig. De client verstuurt
JMAP-verzoeken via HTTP, tenzij hij is geconfigureerd met
[`webSocketTransport()`](./api.md#websockettransport). Daarmee delen
methodeaanroepen en push-statuswijzigingen één WebSocket op de URL uit de
capability `urn:ietf:params:jmap:websocket` van de sessie. Zie
[Transports](../advanced/transports.md).
