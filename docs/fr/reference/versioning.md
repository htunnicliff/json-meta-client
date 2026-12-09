---
sourceHash: 3b9aeaacce40c1bda70199b5ca4ab53fbac82877
---

# Gestion des versions

json-meta-client suit la [gestion sémantique de version](https://semver.org/lang/fr/)
à partir de la version 1.0.0. L'essentiel de la valeur de la bibliothèque
réside dans ses types : cette page explique donc comment les changements de
types, tout comme ceux du comportement à l'exécution, se traduisent en numéros
de version.

En bref : du code qui compile et s'exécute avec une version 1.x continue de
compiler et de s'exécuter avec les versions 1.x ultérieures, tant qu'il utilise
la bibliothèque comme le décrivent les spécifications JMAP et cette
documentation. Les exceptions sont listées dans
[Corrections de types](#corrections-de-types).

## Versions majeures

Une version majeure peut :

- Supprimer ou renommer un export, une méthode, une option ou un type.
- Modifier un comportement à l'exécution décrit par la documentation, comme
  une valeur par défaut, une classe d'erreur, ou le moment où le client envoie
  une requête.
- Faire refuser à un type d'argument une entrée que les spécifications
  autorisent, ou élargir un type de résultat d'une manière que le code qui le
  lit doit gérer.
- Relever la version minimale prise en charge de Node.js ou de TypeScript, ou
  abandonner la prise en charge d'un environnement d'exécution.
- Supprimer une capacité intégrée.

## Versions mineures

Une version mineure peut :

- Ajouter des capacités, des entités, des méthodes, des options, des arguments
  facultatifs, des classes d'erreur ou des exports.
- Ajouter des types pour une RFC ou une extension, y compris sur le point
  d'entrée `json-meta-client/rfc-types`.
- Restreindre un type de résultat, depuis `unknown` ou un type plus large, à ce
  que définit la spécification. Les propriétés `header:` analysées sur `Email`
  en sont un exemple.
- Apporter une [correction de types](#corrections-de-types).
- Déprécier une API. Elle continue de fonctionner jusqu'à la version majeure
  suivante.

## Versions correctives

Une version corrective corrige des bogues sans modifier le comportement
documenté. Elle peut aussi mettre à jour des dépendances, tant que les types
publiés et les environnements d'exécution pris en charge restent les mêmes.

## Corrections de types

Un type en désaccord avec une spécification JMAP est un bogue. Lorsque du code
qui compile aujourd'hui ne peut qu'échouer à l'exécution, ou être refusé par le
serveur, corriger le type pour refuser ce code constitue une correction de
types, et non un changement incompatible. Les corrections de types sont
publiées dans des versions mineures, et le journal des modifications liste
chacune d'elles sous son propre intitulé, pour vous permettre de retrouver le
code concerné.

Par exemple, si un argument accepte un chemin de propriété qu'aucun serveur ne
pourrait résoudre, une version mineure ultérieure peut faire de ce chemin une
erreur de type.

Un changement qui empêche de compiler du code qui fonctionne avec un vrai
serveur n'est pas une correction. Il attend une version majeure.

## TypeScript

La vérification des types dépend de la version de TypeScript, et les nouvelles
versions de TypeScript infèrent parfois différemment. Un changement dans
TypeScript lui-même qui affecte la vérification des types de la bibliothèque
n'est pas un changement incompatible de la bibliothèque, mais il est traité
comme un bogue et corrigé dès qu'il est découvert.

Les types non exportés, y compris ceux situés sous des chemins internes, ne
font pas partie de l'API et peuvent changer dans n'importe quelle version. Il
en va de même pour la manière exacte dont un type est écrit, par exemple s'il
s'agit d'une interface ou d'un alias, tant que le même code compile toujours.

## Types des RFC

Le point d'entrée `json-meta-client/rfc-types` suit les RFC publiées. Les types
pour un Internet-Draft, ou pour une extension d'éditeur sous `community:`,
suivent ce document et peuvent changer dans une version mineure lorsque le
document change.

## Préversions

Les versions dotées d'une étiquette de préversion, comme `2.0.0-alpha.0`, ne
promettent aucune compatibilité entre elles.
