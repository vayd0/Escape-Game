# Intégration des voix off – Le Vase de Mamie

Tu dois intégrer toutes les voix off du jeu « Le Vase de Mamie ». Lis ce document en entier avant de coder.

## Le jeu en bref

Escape game à la première personne. Le joueur incarne un enfant de 7 ans qui vient de casser le vase contenant les cendres de sa mamie. Des souris ont dispersé les morceaux dans la maison (salon/cuisine, chambre enfant, chambre parents, salle de bain, cave). Il faut retrouver 15 pièces et la colle, puis recoller le vase avant le retour de maman. Presque toutes les voix sont celles de l'enfant. Les souris et maman parlent seulement dans les cinématiques et les fins.

## Les fichiers fournis

- **111 fichiers audio** `.m4a` (AAC 256 kbps, 48 kHz, stéréo), déjà découpés et nettoyés : une phrase par fichier, environ 0,1 s de marge au début et 0,25 s à la fin, avec des fondus très courts.
- **Nommage :** `ORDRE_ID_texte.m4a`, par exemple `049_VO-50_beurk-le-fromage-qui-pue-de-papa.m4a`. Seul l'**ID** (`VO-50`) compte dans le code. Le texte sert juste à s'y retrouver.
- **`index_prises.csv`** (séparateur `;`) : correspondance entre l'ID, la phrase exacte et le fichier.
- **Variantes :** les ID avec une lettre (`VO-10a`, `VO-10b`, `VO-10c`) sont des variantes d'une même réplique (voir les règles plus bas).
- **Le dossier `A_verifier/` n'est pas à intégrer.**
- **Conversion :** si le moteur gère mal le `.m4a`, convertis en `.ogg` ou `.wav` en gardant les mêmes noms.

## Architecture attendue

1. **Un gestionnaire de voix unique** (`VoiceManager` ou équivalent), avec une seule source audio dédiée à la voix de l'enfant. Une seule réplique joue à la fois.
2. **Une table de données** (JSON ou ScriptableObject) qui contient pour chaque réplique : `id`, `fichier`, `texte` (pour les sous-titres), `déclencheur`, `condition` et `priorité`. Ne code pas les répliques en dur dans les objets.
3. **Les fonctions à exposer :**
   - `Play(id)` : joue une réplique précise.
   - `PlayRandom(groupe)` : joue une variante au hasard sans rejouer la même deux fois de suite.
   - `PlayOnce(id)` : ne la joue qu'une fois par partie.
   - `PlayByAttempt(idPremièreFois, idIndice)` : joue la première réplique au premier essai, puis la réplique d'indice à partir du 2e essai.
4. **Priorités :**
   - **Haute** (cinématiques, fins, pièce ramassée) : coupe la réplique en cours.
   - **Normale :** attend la fin de la réplique en cours.
   - **Basse** (remarques sur le décor, objet inutile) : ignorée si une réplique joue déjà.
5. **Cooldown :** au moins 1,5 s entre deux répliques de priorité basse, et au moins 8 s avant de rejouer la même réplique de décor.
6. **Sous-titres :** affiche le texte de l'index pendant la lecture.
7. **Ducking :** baisse la musique d'environ 6 dB pendant que la voix parle.

## État du jeu à suivre

Pour choisir la bonne réplique, il faut suivre ces informations :

- le nombre de pièces ramassées (0 à 15) ;
- l'inventaire : aspirateur, tabouret, clé, lampe, fromage, canne à pêche, os en Lego, casque, robot, colle ;
- des drapeaux « déjà vu » : cendres vues, chien vu, baignoire vue, cave tentée, cinématique des souris vue ;
- un compteur d'essais pour chaque obstacle (clé, porte des parents, cave, baignoire, niche, étagère de la colle).

## Table des déclencheurs

### Début et systèmes généraux

| ID | Déclencheur | Condition / règle |
|---|---|---|
| VO-01 | Cinématique d'ouverture, le vase tombe | Haute priorité |
| VO-02 | Fin de la cinématique, les souris filent | Haute |
| VO-03 | Le joueur prend la main | Une fois |
| VO-04 | 1re pièce ramassée | Remplace VO-10 à cette occasion. Le compteur apparaît |
| VO-05 | 5e pièce ramassée | Remplace VO-10 |
| VO-10a/b/c | Pièce ramassée (cas général) | `PlayRandom`, sans répéter la précédente |
| VO-11 | 10e pièce | Remplace VO-10 |
| VO-12 | 14e pièce | Remplace VO-10 |
| VO-13a | 15e pièce, sans la colle | Remplace VO-10 |
| VO-13b | 15e pièce, avec la colle | Remplace VO-10 |
| VO-14a/b | Objet utilisé au mauvais endroit (règle générale) | `PlayRandom`, priorité basse |
| VO-15 | Clic sur le canapé | Priorité basse |
| VO-17 | Minuteur à mi-parcours (si chrono) | Avec le bruit de voiture |
| VO-18 | Dernière minute du chrono (si chrono) | Haute |

### Salon

| ID | Déclencheur | Condition / règle |
|---|---|---|
| VO-20 | Regarder le tas de cendres | Sans aspirateur. Met le drapeau « cendres vues » |
| VO-21 | Essayer de ramasser les cendres à la main | Sans aspirateur |
| VO-22 | Utiliser l'aspirateur sur les cendres | — |
| VO-23 | Regarder la table du vase | Après l'aspiration |
| VO-24 | S'approcher de la gamelle | La pièce est encore dedans. Le chien aboie |
| VO-25 | Fouiller la gamelle | Pièce +1. Grognement du chien |
| VO-26 | S'approcher de la gamelle | Déjà vidée |
| VO-27 | S'approcher de la niche | 1re fois. Met le drapeau « chien vu » |
| VO-28 | Essayer de prendre la pièce du chien | Sans os |
| VO-29 | Revenir à la niche | Sans os, à partir du 2e passage (indice) |
| VO-30 | Donner l'os en Lego | Pièce +1 |
| VO-31 | Revenir à la niche | Après l'échange |
| VO-32 | Regarder sous le meuble TV | La pièce est présente |
| VO-33 | Regarder sous le meuble TV | Déjà fouillé |
| VO-34 | Fouiller la plante | La pièce est présente |
| VO-35 | Fouiller la plante | Déjà fouillée |
| VO-36 | Essayer d'ouvrir la porte d'entrée | Toujours |

### Cuisine

| ID | Déclencheur | Condition / règle |
|---|---|---|
| VO-40 | Regarder l'aspirateur | Seulement si « cendres vues » |
| VO-41 | Prendre l'aspirateur | — |
| VO-42 | Utiliser l'aspirateur ailleurs que sur les cendres | — |
| VO-43 | Regarder la clé | 1re fois |
| VO-44 | Essayer d'attraper la clé | Sans tabouret, 1er essai |
| VO-45 | Essayer d'attraper la clé | Sans tabouret, à partir du 2e essai (indice) |
| VO-46 | Prendre le tabouret | — |
| VO-47 | Prendre la clé, monté sur le tabouret | — |
| VO-48 | Regarder le plan de travail | La clé est déjà prise |
| VO-49 | Ouvrir le frigo | 1re fois. Pièce +1 |
| VO-50 | Regarder le fromage | Avant la cinématique des souris. On ne peut pas encore le prendre |
| VO-51 | Prendre le fromage | Après la cinématique des souris |
| VO-52 | Ouvrir le frigo | Tout a déjà été pris |

### Chambre des parents

| ID | Déclencheur | Condition / règle |
|---|---|---|
| VO-60 | Essayer d'ouvrir la porte | Sans clé, 1er essai |
| VO-61 | Essayer d'ouvrir la porte | Sans clé, à partir du 2e essai (indice) |
| VO-62 | Ouvrir avec la clé | Une fois |
| VO-63 | Fouiller le lit | Pièce +1 |
| VO-64a/b | Fouiller l'armoire ou la commode (fausses pistes) | `PlayRandom` |
| VO-65a | Prendre la lampe | Si « cave tentée » |
| VO-65b | Prendre la lampe | Sinon |
| VO-66 | Regarder l'étagère où est la colle | 1re fois |
| VO-67 | Utiliser le tabouret sur l'étagère | — |
| VO-68 | Regarder l'étagère | Sans robot, à partir du 2e essai (indice) |
| VO-69 | Lancer le robot | Début de la phase de jump |

### Cave

| ID | Déclencheur | Condition / règle |
|---|---|---|
| VO-70 | Aller vers l'escalier de la cave | Sans lampe, 1er essai. Met le drapeau « cave tentée » |
| VO-71 | Aller vers l'escalier de la cave | Sans lampe, à partir du 2e essai (indice) |
| VO-72 | Descendre avec la lampe | 1re fois |
| VO-73 | Bruit de monstre n°1 | Script de la descente |
| VO-74 | Bruit de monstre n°2 | Script de la descente |
| VO-75 | La souris passe avec la pièce | — |
| VO-80 → VO-82 | Cinématique 1 au trou de souris | Dans l'ordre : souris 1, souris 2, enfant |
| VO-77 | Revenir au trou | Sans fromage (indice) |
| VO-83 → VO-85 | Cinématique 2 : donner le fromage | Dans l'ordre : souris (toutes), souris chef, enfant. Pièce +1 |
| VO-79 | Redescendre à la cave | Épreuve terminée |

### Salle de bain

| ID | Déclencheur | Condition / règle |
|---|---|---|
| VO-90 | Voir la pièce qui flotte | 1re fois. Met le drapeau « baignoire vue » |
| VO-91 | Essayer de l'attraper à la main | Sans canne, 1er essai |
| VO-92 | Essayer de l'attraper à la main | Sans canne, à partir du 2e essai (indice) |
| VO-93 | Commencer à pêcher | — |
| VO-94 | Rater la prise | — |
| VO-95 | Réussir la prise | Pièce +1 |

### Chambre de l'enfant et phase de jump

| ID | Déclencheur | Condition / règle |
|---|---|---|
| VO-100 | Entrer dans la chambre | 1re fois |
| VO-101 | Essayer d'attraper le mobile | Sans casque |
| VO-102 | Mettre le casque | — |
| VO-103 | Lancer le mini-jeu des planètes | — |
| VO-104a/b | Touché par une planète | `PlayRandom` |
| VO-105 | Réussir le mini-jeu | Pièce +1 |
| VO-106a | Prendre la canne à pêche | Sans « baignoire vue » |
| VO-106b | Prendre la canne à pêche | Avec « baignoire vue » |
| VO-107 | Regarder les Lego | Sans « chien vu » |
| VO-108 | Regarder les Lego | Avec « chien vu ». Lance la construction |
| VO-109 | L'os est terminé | — |
| VO-110 | Prendre le robot | — |
| VO-111 | Utiliser le robot ailleurs que dans la chambre des parents | — |
| VO-112 | Premier saut réussi | Une fois |
| VO-113a/b | Le robot tombe | `PlayRandom` |
| VO-114 | Le robot arrive sur le bureau | **Fichier manquant**, voir plus bas |
| VO-115 | La colle tombe | **Fichier manquant**. Colle ajoutée à l'inventaire |

### Recollage final et fins

| ID | Déclencheur | Condition / règle |
|---|---|---|
| VO-120 | Essayer de recoller | Moins de 15 pièces. **Fichier manquant** |
| VO-121 | Essayer de recoller | 15 pièces sans colle |
| VO-122 | Lancer le mini-jeu final | 15 pièces et la colle |
| VO-123a/b | Mauvaise pièce placée | `PlayRandom` |
| VO-124a/b | Bonne pièce placée | `PlayRandom` |
| VO-125 | Puzzle terminé | — |
| VO-126a/b | Colle mal passée | `PlayRandom` |
| VO-127 | Collage réussi | — |
| VO-130a → VO-130b | Victoire : maman rentre | Dans l'ordre : maman, puis enfant |
| VO-131 | Victoire : plan final sur le vase | — |
| VO-132a → VO-132b | Défaite : chrono à zéro | Dans l'ordre : maman, puis enfant |

## Points d'attention

- **Fichiers manquants :** VO-114, VO-115 et VO-120 n'ont pas encore de fichier. Prévois les déclencheurs quand même. Si le fichier est absent, le jeu doit continuer sans erreur (log d'avertissement seulement). Les sons arriveront plus tard avec les mêmes ID.
- **Chrono :** VO-17, VO-18 et VO-132a/b ne servent que si le jeu a un minuteur. Rends-les activables par un paramètre.
- **Ordre de jeu :** VO-40, VO-50/51, VO-65a/b, VO-106a/b et VO-107/108 dépendent de ce que le joueur a déjà vu. Respecte les drapeaux « déjà vu ».
- **Volume :** les fichiers ont tous le même niveau. Ne les normalise pas un par un. Règle seulement le volume global du bus Voix.
- **Debug :** prévois un mode de test qui affiche l'ID de la réplique jouée à l'écran.

## Livrable attendu

- le gestionnaire de voix ;
- la table de données remplie avec les 114 ID (y compris les 3 manquants) ;
- les déclencheurs branchés sur les interactions ;
- une courte liste des répliques que tu n'as pas pu brancher, avec la raison.
