---
sourceHash: 3b9aeaacce40c1bda70199b5ca4ab53fbac82877
---

# Versiebeheer

json-meta-client volgt [semantic versioning](https://semver.org/lang/nl/)
vanaf 1.0.0. Het grootste deel van de waarde van de bibliotheek zit in haar
types, dus deze pagina beschrijft hoe wijzigingen in types, en in het gedrag
tijdens het uitvoeren, zich vertalen naar versienummers.

Kort gezegd: code die compileert en werkt met een 1.x-release, blijft
compileren en werken met latere 1.x-releases, zolang ze de bibliotheek gebruikt
zoals de JMAP-specificaties en deze documentatie beschrijven. De uitzonderingen
staan onder [Typecorrecties](#typecorrecties).

## Major-versies

Een major-versie kan:

- Een export, methode, optie of type verwijderen of hernoemen.
- Gedrag tijdens het uitvoeren veranderen dat de documentatie beschrijft, zoals
  een standaardwaarde, een foutklasse, of wanneer de client een verzoek
  verstuurt.
- Een argumenttype invoer laten weigeren die de specificaties toestaan, of een
  resultaattype zo verbreden dat code die het leest daar rekening mee moet
  houden.
- De minimaal ondersteunde versie van Node.js of TypeScript verhogen, of de
  ondersteuning voor een runtime laten vallen.
- Een ingebouwde capability verwijderen.

## Minor-versies

Een minor-versie kan:

- Capabilities, entiteiten, methoden, opties, optionele argumenten,
  foutklassen of exports toevoegen.
- Types toevoegen voor een RFC of extensie, ook in het entrypoint
  `json-meta-client/rfc-types`.
- Een resultaattype versmallen van `unknown`, of van een breder type, tot wat
  de specificatie definieert. Geparste `header:`-eigenschappen op `Email` zijn
  een voorbeeld.
- Een [typecorrectie](#typecorrecties) doorvoeren.
- Een API als verouderd markeren. Die blijft werken tot de volgende
  major-versie.

## Patchversies

Een patchversie lost bugs op zonder gedocumenteerd gedrag te veranderen. Ze kan
ook afhankelijkheden bijwerken, zolang de gepubliceerde types en de
ondersteunde runtimes hetzelfde blijven.

## Typecorrecties

Een type dat afwijkt van een JMAP-specificatie is een bug. Kan code die
vandaag compileert alleen tijdens het uitvoeren mislukken, of door de server
worden geweigerd, dan is het aanpassen van het type zodat het die code weigert
een typecorrectie, geen brekende wijziging. Typecorrecties verschijnen in
minor-versies, en de changelog noemt ze elk onder een eigen kop, zodat je de
code kunt vinden die erdoor wordt geraakt.

Accepteert een argument bijvoorbeeld een eigenschapspad dat geen enkele server
kan oplossen, dan kan een latere minor-versie van dat pad een typefout maken.

Een wijziging waardoor code die met een echte server werkt niet meer
compileert, is geen correctie. Die wacht op een major-versie.

## TypeScript

Typecontrole hangt af van de versie van TypeScript, en nieuwe versies van
TypeScript leiden soms anders af. Een wijziging in TypeScript zelf die
beïnvloedt hoe de types van de bibliotheek worden gecontroleerd, is geen
brekende wijziging in de bibliotheek, maar wordt wel als bug behandeld en
opgelost zodra hij wordt gevonden.

Types die niet worden geëxporteerd, ook die onder interne paden, horen niet
bij de API en kunnen in elke versie veranderen. Dat geldt ook voor de precieze
manier waarop een type is geschreven, zoals of het een interface of een alias
is, zolang dezelfde code blijft compileren.

## RFC-types

Het entrypoint `json-meta-client/rfc-types` volgt de gepubliceerde RFC's.
Types voor een Internet-Draft, of voor een extensie van een leverancier onder
`community:`, volgen dat document en kunnen in een minor-versie veranderen
wanneer het document verandert.

## Pre-releases

Versies met een pre-release-tag, zoals `2.0.0-alpha.0`, beloven onderling geen
compatibiliteit.
