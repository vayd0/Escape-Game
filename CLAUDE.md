@AGENTS.md

# EscapeG — "Mamie dans l'aspi"

Jeu 3D à la première personne dans une maison, on y joue un enfant. Stack : Next.js 16 (Turbopack), React 19, three r187, @react-three/fiber 9, drei, postprocessing. Gestionnaire : pnpm.

## Commandes

- `pnpm dev` : serveur de dev (`next dev`)
- `pnpm run build` : build de prod
- Vérification avant commit : `npx tsc --noEmit && pnpm run build`
- Pas de tests automatisés : on teste dans un navigateur (Playwright).

## Tests navigateur

- Exposer temporairement `window.__game = game` dans `lib/game.ts` et `window.__cam` dans `components/Player.tsx`.
- Ces hooks doivent être RETIRÉS avant tout commit.
- `?unlocked=true` dans l'URL ouvre toutes les portes.
- `?complete=true` saute directement au recollage du vase puis à la fin.
- L'utilisateur préfère tester lui-même : se limiter à `npx tsc --noEmit && pnpm run build` sauf demande.

## Architecture

- `lib/buildHouse.js` : toute la maison est générée procéduralement en code (`buildHouse(renderer, scene, camera)` retourne un objet `ctx`).
  - Plan → monde : `X(p) = (p - 690) * K`, `Z(p) = (p - 300) * K`, `K = 0.0172` (exportés : `K`, `planX`, `planZ`).
  - Hauteurs en cm : `box`, `cb`, `cyl` prennent `h1, h2` en cm depuis y=0. Dessus du sol ≈ 0.06 m.
  - Helpers : `box`, `cb`, `cyl`, `wall`, `doorLeaf`, `drawer`, `shell`, `cabDoor`, matériaux `clay` / `matte`.
  - `clay` met en cache les matériaux par paramètres : ils sont PARTAGÉS. Cloner avant de modifier.
  - `ctx` contient : `doors`, `drawers`, `keys`, `vase` (mesh, shards, label, bowl), `mice`, `mobile`, `kennel`, `fridge`, `stool`, `hemi`, `roof`, `bathG`...
- `components/House.tsx` : boucle de gameplay principale (`useFrame`).
  - Raycast d'interaction, hints, portes (serrures, clés, tremblement, animation de déverrouillage), tiroirs.
  - Vase qui se brise + 15 morceaux, souris qui cachent des morceaux, physique du ballon, lampe torche.
  - Cinématique d'intro : `cineRef`.
  - HUD inventaire rendu avec une scène/caméra séparées (`hud` / `hudCam`).
  - Visibilité par pièce : `ROOMS`, `LINKS`, layers caméra/ombres par pièce (3 à 7, cave = 8).
  - `mergeStatic` fusionne les meshes statiques par pièce : tout objet animé doit être dans le set `skip`.
  - `floorAt(x, z)` : hauteur du sol via les boîtes.
  - Shader de brillance (`shineClone`) sur les objets à ramasser (clés, morceaux).
- `components/Player.tsx` : déplacement, pointer lock, touches 1/2/3 pour l'objet en main, regarder sous les meubles (peek).
- `components/Hands.tsx` : mains en raymarching, poses.
- `components/Menu.tsx` : menu sur le frigo (avant le début de partie uniquement).
- `components/Watch.tsx` : menu pause sur la montre du poignet gauche (reprendre, respawn, paramètres).
- `components/Sheet.tsx` : feuille « À faire » en 3D (Tab), tâches selon `game.seen` / `game.done`, morceaux par pièce ; retournée (F) = page Paramètres (volumes, filtre dessin, touches). `openSettings()` l'ouvre depuis le frigo ou la montre. Rendue après tout le reste (passe à part, sans filtre).
- `components/Glue.tsx` : mini-jeu de recollage du vase + cinématique de fin, auto-complété à 90 %.
- `components/Lose.tsx` : fin commune victoire/défaite (`game.finish(kind)`) : voiture, course vers la chambre, porte, vase, voix, yeux fermés, « FIN », rechargement.
- `components/Fight.tsx`, `Space.tsx`, `LegoGame.tsx` : mini-jeux robot, espace, os en Lego.
- `components/Game.tsx` : `<Canvas frameloop="never">` avec cap à 60 fps via `advance(t / 1000)` ; overlays DOM du HUD : `Hint`, `Shards`, `TorchHint`.
- `components/Furniture.tsx`, `Outside.tsx`, `Cartoon.tsx` : meubles (modèles), extérieur, rendu cartoon.
- `lib/game.ts` : objet global mutable `game` (état partagé entre composants, hors React).
- `lib/keys.ts` : bindings (`binds`, persistés en localStorage) et libellés AZERTY (`keyLabel`).
- `lib/sfx.ts` : Web Audio, `sfx(nom, vol, rate, lowpass)`, `loop(nom).set(v)`, volumes `vols` (musique/effets/voix). Sons dans `public/sons/<catégorie>/<nom>.mp3`.
- `lib/voice.ts` / `lib/voices.ts` : voix off (`voice.play/once/seq/attempt`) et sous-titres ; fichiers dans `public/voix/`.

## Gameplay (points non évidents)

- Cinématique d'intro (`cineRef` dans House) : course autour de la table basse, ballon posé puis dribble, tir dans le mur nord qui rebondit sur le vase. Les souris sortent de trous à côté des portes (`ctx.holes`) après la cinématique, le joueur a déjà la main.
- Lampe frontale (id `torch`) : équipée au ramassage (`game.headlamp`), hors inventaire, s'allume seule à la cave. Sans elle, l'enfant fait demi-tour dans l'escalier de la cave.
- Inventaire HUD : objets 3D découpés par un shader (`invClip`) selon l'alpha de la texture des cases, sauf au-dessus de `cutY` pour qu'ils dépassent en haut.
- Escalier de la cave : zone sans collisions dans `Player.tsx` (`onStair` / `stairY`).
- Plein écran + `navigator.keyboard.lock(["Escape"])` au verrouillage du pointeur : Échap met en pause.

## Performance

- Éviter toute compilation de shader pendant le jeu : préchauffer matériaux et lumières au setup.
- Ne pas ajouter de lumières à l'exécution : les créer au setup avec `intensity = 0` (ex. la lampe torche) puis les allumer.

## Conventions (règles de l'utilisateur)

- Ne jamais écrire de commentaires dans le code.
- Répondre à l'utilisateur en français, de façon concise.
- Commits : messages courts et simples en français. Jamais de `Co-Authored-By`, jamais `--no-verify`, jamais de force push sur main/master.
- Committer seulement les dossiers du projet : `git add app components lib public`.
- Ne pas committer `pnpm-lock.yaml`, les changements de `package.json`, `Voix_off_Vase_de_Mamie/`, `icones/`, `Ecran_chargement_Mamie/`, `aboiement/`, `compress sound/`, ni les fichiers audio bruts à la racine, sauf demande.
- Sons Envato / Pixabay : licence pour le jeu uniquement, ne pas redistribuer hors du jeu.
- Ne pas modifier `AGENTS.md` (réécrit par `next dev`).
