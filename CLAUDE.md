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
- `components/Menu.tsx` : menu sur le frigo.
- `components/Game.tsx` : `<Canvas frameloop="never">` avec cap à 60 fps via `advance(t / 1000)` ; overlays DOM du HUD : `Hint`, `Shards`, `TorchHint`.
- `components/Furniture.tsx`, `Outside.tsx`, `Cartoon.tsx` : meubles (modèles), extérieur, rendu cartoon.
- `lib/game.ts` : objet global mutable `game` (état partagé entre composants, hors React).
- `lib/keys.ts` : bindings (`binds`) et icônes de touches (`public/ui`).

## Performance

- Éviter toute compilation de shader pendant le jeu : préchauffer matériaux et lumières au setup.
- Ne pas ajouter de lumières à l'exécution : les créer au setup avec `intensity = 0` (ex. la lampe torche) puis les allumer.

## Conventions (règles de l'utilisateur)

- Ne jamais écrire de commentaires dans le code.
- Répondre à l'utilisateur en français, de façon concise.
- Commits : messages courts et simples en français. Jamais de `Co-Authored-By`, jamais `--no-verify`, jamais de force push sur main/master.
- Committer seulement les dossiers du projet : `git add app components lib public`.
- Ne pas committer `pnpm-lock.yaml`, les changements de `package.json`, `Voix_off_Vase_de_Mamie/`, `icones/` sauf demande.
- Ne pas modifier `AGENTS.md` (réécrit par `next dev`).
