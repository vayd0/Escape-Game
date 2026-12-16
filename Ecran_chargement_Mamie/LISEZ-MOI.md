# Écran de chargement – Mamie dans l'aspi

## Contenu du dossier
- `ecran-chargement-anime.svg` : l'animation (SVG animé en SMIL, 1920×1080, boucle de 8 s, sans JavaScript ni police externe).
- `ecran-chargement.svg` : version fixe (aspirateur à environ 60 %), pour une image de secours.
- `demo.html` : exemple d'intégration en plein écran, avec une fonction pour lier l'aspirateur à la vraie progression.
- Aperçu en ligne : https://claude.ai/artifact/PYCqaz5G2CbETqN7G8odKT (s'ouvre seulement si le lien a été partagé).

## Ce que fait l'animation
Fond blanc. Le mot « CHARGEMENT… » s'écrit au feutre, puis l'aspirateur avance de gauche à droite en aspirant une ligne de poussière dessinée (moutons, miettes, cheveux). L'astuce est affichée sous la ligne. La poussière qui reste correspond à ce qu'il reste à charger.

Repères de temps dans le SVG : écriture du texte de 0 à 2,2 s, déplacement de l'aspirateur de 2,0 s à 7,4 s.

## Prompt à donner à Claude pour l'intégrer
> Voici un écran de chargement pour mon jeu web 3D « Mamie dans l'aspi » (https://escape-g.vercel.app/). Intègre-le dans le projet :
> 1. Copie `ecran-chargement-anime.svg` dans les fichiers statiques du projet (par exemple `public/`).
> 2. Affiche-le en plein écran par-dessus le jeu pendant le chargement des assets (modèles 3D, textures, sons), comme dans `demo.html` : une balise `<object>` (ou le SVG inline), pour pouvoir piloter l'animation.
> 3. Branche la vraie progression du chargement (par exemple le `LoadingManager` de Three.js avec `onProgress`, ou `useProgress` de drei) sur `setLoadingProgress(p)` de `demo.html`. Cette fonction met l'animation en pause et place l'aspirateur à `2,0 + p × 5,4` secondes.
> 4. Quand tout est chargé, fais disparaître l'écran en fondu (`hideLoadingScreen()`).
> 5. Garde le ratio 16:9 centré sur fond blanc, quelle que soit la taille de la fenêtre.

## À savoir
- Si le SVG est affiché avec une balise `<img>`, il s'anime en boucle, mais on ne peut pas le lier à la progression. Il faut `<object>` ou le SVG inline.
- Les éléments du SVG ont des identifiants faciles à retrouver : `#aspirateur`, `#poussiere`, `#chargement`, `#astuce`.
- Pour changer l'astuce, il faut regénérer le texte, parce que les lettres sont dessinées en tracés vectoriels (pas en police).
