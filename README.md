# SGS ASRI — Système de gestion de la scolarité

Application web autonome de gestion de la scolarité d’un établissement de formation professionnelle :
effectifs, groupes, absences, emploi du temps, programme, certificats et registres
de vie scolaire. Elle tient dans un dossier et fonctionne **hors ligne**, sans
serveur, sans installation et sans dépendance externe.

**Auteur : Abdelilah Asri**

![Tableau de bord](docs/capture.png)

> **Toutes les données de ce dépôt sont fictives.** Les noms, CIN, codes Massar,
> téléphones, adresses et résultats ont été inventés pour la démonstration.
> Aucune donnée réelle de stagiaire ou de personnel n'est présente ici.

## Ce que fait l'application

| Écran | Contenu |
|---|---|
| **Tableau de bord** | Effectifs par filière, par année et par groupe, répartition par genre, internat, évolution des promotions, origines géographiques |
| **Recherche** | Recherche unique sur le nom, le nom en arabe, le CIN, le code Massar, le téléphone, l'e-mail, le groupe ou la filière, avec filtres et fiche détaillée |
| **Effectifs / Groupes** | Listes filtrables, fiche par groupe, export **Word (.docx)** et **PDF** de la liste de présence, prête à imprimer et à signer |
| **Absences — taux** | Taux d'absence par groupe, par filière et par année, calculé à partir des séances prévues à l'emploi du temps ; détail par stagiaire |
| **Emploi du temps** | Vue par semaine et par groupe, recherche par module, groupe, formateur ou salle, semaines de vacances signalées, calendrier des jours fériés |
| **Programme de formation** | Modules, volumes horaires et heures réellement planifiées, par filière et par année ; export Word et PDF |
| **Certificats & attestations** | Registre des documents émis et génération d'attestations de scolarité Word et PDF |
| **Santé, stages, actualités** | Registres tenus à la main dans l'application (visites, stages en entreprise, publications internes), exportables |
| **Qualité de la base** | Doublons entre fichiers sources, contrôle de la fusion, périmètre des chiffres |
| **Comptes** | Création de comptes locaux (administrateur ou lecteur), mot de passe stocké sous forme d'empreinte SHA-256 avec sel, thèmes clair, sombre et « glassy » |

Les taux d'absence se recalculent à partir de l'emploi du temps importé :

![Absences — taux par groupe](docs/absences.png)

## La pile technique

- **HTML, CSS et JavaScript seuls** : aucun framework, aucun gestionnaire de paquets,
  aucune compilation. Les fichiers sont ouverts directement par le navigateur.
- **Aucune requête réseau** : les données sont dans des fichiers JavaScript
  (`assets/js/*-data.js`), les polices sont embarquées dans `assets/fonts/`.
- **Exports générés dans la page** : le `.docx` et le `.pdf` sont écrits en JavaScript
  sans bibliothèque externe, à partir du logo et des données locales.
- **Stockage local** : comptes, corrections et registres saisis restent dans le
  `localStorage` du navigateur, sur le poste.

## Lancer l'application

1. Télécharger ou cloner le dépôt.
2. Ouvrir **`index.html`** dans un navigateur récent (Chrome, Edge, Firefox, Safari).
   Un double-clic suffit : aucun serveur n'est nécessaire.

Au premier lancement, l'application demande de créer le compte administrateur :
choisir un nom d'utilisateur et un mot de passe (4 caractères minimum). Ce compte
est propre au navigateur utilisé ; il n'y a aucun code par défaut.

Pour servir le dossier depuis un petit serveur local (utile si le navigateur
restreint l'ouverture de fichiers) :

```bash
python3 -m http.server 8000
# puis ouvrir http://localhost:8000/
```

## Organisation du dépôt

```
index.html                 page à ouvrir
assets/css/                styles (thème sombre, emploi du temps, absences, programme)
assets/js/app.js           interface : tableau de bord, recherche, groupes, registres
assets/js/auth.js          écran de connexion, comptes locaux, thèmes
assets/js/export.js        export Word (.docx) et PDF écrit en JavaScript
assets/js/emploi.js        emploi du temps
assets/js/absences.js      taux d'absence
assets/js/programme.js     programme de formation
assets/js/data.js          effectifs, candidats, lauréats, internat, contrôle (fictif)
assets/js/emploi-data.js   emploi du temps hebdomadaire (fictif)
assets/js/absences-data.js relevé d'absences (fictif)
assets/js/programme-data.js programme de formation (fictif)
assets/js/vacances-data.js vacances et jours fériés
assets/js/logo-data.js     logo embarqué, utilisé dans les exports
assets/fonts/              polices embarquées (Ubuntu, Quicksand, Noto)
docs/capture.png           capture d'écran du tableau de bord
docs/absences.png          capture d'écran des taux d'absence
```

## Les données de démonstration

Le jeu de données représente une année scolaire complète : **224 personnes**
(196 stagiaires et 28 élèves de Bac Pro) réparties en 12 groupes, 58 candidats
non admis, 6 sortants, 44 lauréats, 82 internes, 12 semaines d'emploi du temps et
38 modules de formation.

Tout est inventé, y compris les identifiants :

- noms et prénoms en français et en arabe, composés pour la démonstration ;
- CIN au format `XX000000` et codes Massar `X000000000` ;
- téléphones en `0600 000 000`, volontairement factices ;
- adresses e-mail en `@example.com`, qui ne peuvent recevoir aucun message ;
- entreprises, lycées et formateurs fictifs.

Les volumes horaires, taux d'absence et effectifs sont cohérents entre les écrans :
le taux d'absence se recalcule à partir de l'emploi du temps, et les listes de
groupe viennent de la même base que la recherche.

## Personnaliser

- **Le nom du produit et l'auteur** apparaissent dans `index.html`,
  `assets/js/app.js` (en-têtes et pieds de page des exports) et `assets/js/auth.js`
  (écran de connexion).
- **Le libellé « Établissement de formation professionnelle »** remplace partout le
  nom d'un organisme : il se change dans `assets/js/export.js` (en-têtes Word et PDF),
  `assets/js/auth.js` et `assets/js/app.js` si l'application est installée dans un
  établissement précis.
- **Le logo** est `assets/img/logo.png` ; sa version embarquée pour les exports est
  `assets/js/logo-data.js` (même image en base64).
- **Les données** se modifient dans les fichiers `assets/js/*-data.js`, qui suivent
  la structure décrite par les écrans. Un fichier peut être remplacé sans toucher
  au code.

## Licence

Aucune licence n'est encore jointe à ce dépôt. Ajouter un fichier `LICENSE`
(MIT, par exemple) avant de le rendre public si vous souhaitez en fixer les
conditions de réutilisation.
