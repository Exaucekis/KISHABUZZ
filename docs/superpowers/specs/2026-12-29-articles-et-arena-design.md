# Lot 1 : Articles et fiches Arena Culture

Premier lot du cahier des charges « Évolution et amélioration de la plateforme ». Aucun changement de base de données.

## Articles

- `/publications` devient la rubrique « Articles » : publications, analyses et chroniques réunies. Les adresses `/publications/…` et `/chroniques/…` ne changent pas.
- Recherche (`q`), catégories qui ont au moins un article (`categorie`), chroniques (`type`), pages de 12 (`page`), bloc « Les plus lus » selon les vues.
- Un bouton dans Administration → Catégories crée les rubriques prévues qui manquent. Rien n'est créé sans ce geste.

## Émissions

- Liste en cartes, de la plus récente à la plus ancienne (publiées et archivées avec vidéo), recherche par artiste (`q`) et par mois ou année (`mois`, `annee`).
- Fiche : invité, date, synthèse, vidéo, affiche et trois photos, émission précédente et suivante.
- L'affiche est `ArenaShow.poster`. Les trois photos sont des `MediaAsset` de type `IMAGE` liés par `arenaShowId`, catégorie `EMISSIONS`.

## Règles de publication

- Affiche et trois photos différentes obligatoires pour publier une émission passée ; pas pour annoncer un prochain invité. La règle vaut aussi pour « Mettre en première » et la vidéo à la une.
- Une annonce dont la date est passée est toujours publiée automatiquement, mais n'entre dans la liste qu'avec sa vidéo.
- Une émission plus ancienne que celle à la une est rangée aux archives : elle ne prend pas la une et n'envoie pas d'alerte.
- L'adresse d'une fiche ne change plus quand on la corrige.

## Écarté

- Des colonnes dédiées aux photos : la table des médias suffit.
- Une page séparée pour les chroniques dans le menu : elles sont un filtre d'Articles.
