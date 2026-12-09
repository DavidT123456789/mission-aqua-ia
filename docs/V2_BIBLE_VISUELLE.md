# Mission Aqua IA v2 — Bible Visuelle & Architecture des Assets

## 1. Direction Artistique Unifiée

- **Style global** : Film d'animation moderne / Éco-Sci-Fi peint (dans la continuité d'`acte-3.jpg`), avec lumières volumétriques, textures picturales subtiles, architecture industrielle lisible et profondeur atmosphérique.
- **Règle d'or** : **Zéro texte, zéro chiffre, zéro interface UI incrustée** dans les illustrations (tous les textes, badges, infobulles et écrans interactifs sont rendus par React pour garantir la lisibilité et l'accessibilité).
- **Courbe chromatique narrative** :
  - **Prologue & Acte I (Urgence Hydrique)** : crépuscule tendu, acier sombre, tuyauterie cuivre/acier, vapeur dense, halos rouge alerte (`#f43f5e`) et ambre (`#f59e0b`), basculant vers le cyan (`#06b6d4`) et l'émeraude (`#10b981`) à mesure que la Station de Pompage est stabilisée.
  - **Acte II — Salle 2 (Cœur Datacenter HYDRA)** : architecture monumentale bleue cobalt et acier froid, racks GPU, flux de refroidissement.
  - **Acte II — Salle 3 (Salle de Gouvernance & Audit)** : verre architectural, carte territoriale lumineuse, ton neutre/institutionnel.
  - **Acte III — Salle 4 (Observatoire Symbiose & Labo)** : Solarpunk lumineux, verrières végétalisées, eau cristalline, soleil levant.

---

## 2. Architecture des 4 Salles (Plan V2)

| Salle | Acte | Niveaux couverts | État initial | État final |
| :--- | :--- | :--- | :--- | :--- |
| **Salle 1 — Station de Pompage & Contrôle** *(Vertical Slice)* | Acte I | N1, N2, N3 | Alerte rouge/ambre, vapeur, porte blindée verrouillée | Cyan/émeraude, vapeur dissipée, porte vers HYDRA ouverte |
| **Salle 2 — Cœur du Datacenter HYDRA** *(Phase suivante)* | Acte II-A | N4, N5, N6, N7, N8 | Surchauffe, racks surchargés | Free cooling, boucle fermée, chaleur valorisée |
| **Salle 3 — Salle de Gouvernance & Audit** *(Phase suivante)* | Acte II-B | N9, N10 | Données fragmentées, écrans en alerte | Audit équitable, charte ratifiée |
| **Salle 4 — Observatoire Symbiose & Innovation Lab** *(Phase suivante)* | Acte III | N11, N12, N13 | Bassin sous tension, capteurs à calibrer | Ville en symbiose Solarpunk |

---

## 3. Manifeste des Assets — Acte I (`public/v2/`)

Tous les décors et plans de cinématiques sont au ratio **16:9**. Les portraits de personnages sont au ratio **1:1**.

### Écran Titre
- `public/v2/title-hero.jpg` *(16:9)*
  - **Prompt Banana 3** : *Modern animated sci-fi film art style, painted textures, cinematic volumetric lighting. Wide view from inside a sleek twilight municipal observation room with panoramic windows overlooking a modern riverside city with a visibly low river bed. Across the river, the massive monolithic HYDRA datacenter complex glows with menacing crimson alert light strips and vents thick white steam plumes into the dusk sky. Clean empty floor in foreground, no text, no UI, no characters.*

### Cinématique Prologue « Alerte sur le Bassin »
- `public/v2/cinematics/prologue-1.jpg` *(16:9)* — Plan large sur la ville riveraine au soleil couchant, berges asséchées, complexe HYDRA fumant au loin.
- `public/v2/cinematics/prologue-2.jpg` *(16:9)* — Contre-plongée dramatique sur les tours de refroidissement d'HYDRA pulsant en rouge alerte et les conduites plongeant dans la rivière.
- `public/v2/cinematics/prologue-3.jpg` *(16:9)* — Salle de supervision sombre éclairée en rouge/ambre, écrans courbes abstraits affichant des vagues et courbes descendantes (sans texte lisible).
- `public/v2/cinematics/prologue-4.jpg` *(16:9)* — Lourde porte blindée industrielle s'ouvrant sur un escalier métallique descendant vers la station de pompage souterraine, halos ambre et reflet cyan au fond.

### Salle 1 — Station de Pompage & Contrôle (2 états géométriquement identiques)
- `public/v2/rooms/salle1-alert.jpg` *(16:9)*
  - **Prompt Banana 3** : *Modern animated eco-sci-fi film art style, painterly textures, wide interior shot of an underground municipal water pumping & control station in critical red/amber alert state. Clear 4-zone composition for a point-and-click game: (1) bottom-left foreground: sturdy metallic engineer desk with a glowing diagnostic tablet, a small access keycard resting beside it, and folded paper blueprints; (2) left-center wall: large industrial copper and steel pipe manifold with 5 prominent round handwheel valves and pressure dials venting white steam leaks; (3) center-right: sleek tactical holographic table projecting a glowing 3D blue-and-red city underground pipe grid; (4) far right: heavy reinforced blast airlock door with a locked red status beacon, and high clerestory windows revealing the red-lit HYDRA datacenter outside at dusk. No text, no readable letters, no UI overlay.*
- `public/v2/rooms/salle1-stabilized.jpg` *(16:9 — édition image-à-image de `salle1-alert.jpg`)*
  - **Prompt Banana 3** : *Exact same camera angle, room geometry, desk, 5-valve pipe manifold, holographic table, and blast door as the reference image, transformed into a calm stabilized state: steam leaks gone, lighting shifted from harsh red/amber alarm to soothing cool cyan and emerald green, translucent blue water flowing cleanly in sight-glasses, holographic table glowing calm turquoise, and the far-right blast door open/unlocked with an emerald green beacon. No text, no characters.*

### Personnages
- **NAÏA** — Goutte-compagnon cybernétique **SVG animée** (`NaiaAvatar` dans `src/components/NaiaDialogue.tsx`) : 5 expressions (`neutral`, `thinking`, `happy`, `alert` inquiète et `sad` triste/émue avec petite larme), flotte librement hors bulle sans médaillon pour rester vivante et bien distincte d'HYDRA.
- `public/v2/characters/hydra-hostile.jpg` *(1:1)* — Emblème géométrique d'IA industrielle : œil central rouge cramoisi lumineux enchâssé dans des lamelles sombres de serveurs refroidis, rendu film d'animation peint sur fond noir profond.

### Cinématique 2 « Vers le Cœur d'HYDRA »
- `public/v2/cinematics/act1-to-2-1.jpg` *(16:9 — copie provisoire de `salle1-stabilized.jpg` à régénérer)* — Porte blindée de la station ouverte dans un halo émeraude, révélant un long tunnel de conduites bleutées vers le datacenter.
- `public/v2/cinematics/act1-to-2-2.jpg` *(16:9)* — Vue nocturne du monolithe HYDRA relié à la ville par des pipelines cyan, tours encore actives.
- `public/v2/cinematics/act1-to-2-3.jpg` *(16:9 — copie provisoire de `public/chapters/acte-2.jpg` à régénérer)* — Entrée monumentale d'une salle de serveurs géante baignée d'une lumière bleu cobalt et cyan, allées de racks GPU.

---

## 4. Règles UX & Architecture V2 validées (à réutiliser pour Actes II & III)

- **Scène 16:9 plein cadre** : wrapper `.v2-room-stage` calibré pour zéro débordement vertical à `1280×800` (pied de page visible), hotspots invisibles au repos révélés uniquement au survol/focus ou via le `Scanner`, et évolution visuelle de la salle en 4 paliers (masques CSS progressifs sur l'état stabilisé, vapeur animée, balises LED et onde de stabilisation au retour d'énigme).
- **Zéro doublon de progression & zéro boîte-dans-boîte** : progression unique par Acte dans le HUD (`Carte de Mission` cliquable + mode visite des salles stabilisées avec chrono en pause), modales mono-surface structurées par la typographie et de fins filets.
- **NAÏA flottante hors bulle** :
  - *Dans les salles* (`Act1PumpingRoom`) : placée dans un coin libre de hotspots (haut-gauche pour Salle 1), bulle fermée par défaut avec signal non lu sur l'antenne, ouverture automatique éphémère (`4,5 s`) uniquement sur réaction directe (poste verrouillé ou collecte d'indice), fermeture en 1 clic, au clic sur le fond ou via `Échap`.
  - *Dans les cinématiques* (`CinematicPlayer`) : NAÏA grand format (`xl`) flotte librement à l'extérieur à gauche d'une bulle épurée et disparaît quand HYDRA prend la parole ; retour arrière clavier (`ArrowLeft`) et pilules de progression cliquables.
- **Micro-barre Carnet + Scanner flottante** (`InventoryDock`) : unique instance DOM positionnée dans un coin libre au sol (`bottom-right` sur `>= sm`, centrée sous la scène sur mobile), infobulles d'indices mystère (`???`) orientées vers le haut.
- **Anti-triche classe & glossaire** : les stations déjà validées ouvrent des **Rapports de stabilisation** en lecture seule sans corrigés avec termes `<TechTerm>` interactifs ; `DiegeticStationModal` passe à l'émeraude (`STABILISÉ`) dès résolution et se ferme au clic sur le fond ou `Échap`.
