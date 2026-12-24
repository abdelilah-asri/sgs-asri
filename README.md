# SGS ASRI — Système de gestion de la scolarité

Application web autonome de gestion de la scolarité d'un établissement de formation
professionnelle : effectifs, groupes, absences, emploi du temps, programme,
certificats et registres de vie scolaire. Elle tient dans un dossier et fonctionne
**hors ligne**, sans serveur, sans installation et sans dépendance externe.

**Aucune donnée n'est livrée avec l'application.** Au premier lancement, elle
demande le nom et l'année de l'établissement, puis se remplit avec les fichiers
importés : élèves, absences, groupes, emploi du temps, documents. Tout est
enregistré dans le navigateur du poste.

**Auteur : Abdelilah Asri**

![Premier lancement](docs/premier-lancement.png)

> **Aucune donnée de démonstration n'est livrée.** Les captures de ce fichier
> montrent un établissement de test rempli par des fichiers importés ; ce que vous
> ouvrez, vous, est vide et n'attend que vos propres fichiers.

## Version 2 — ce qui change

- **Plusieurs établissements sur le même poste.** Chaque établissement a ses
  réglages, ses imports et ses documents ; on passe de l'un à l'autre depuis
  **Réglages & établissements**, sans rien mélanger : les données de l'un
  n'apparaissent jamais chez l'autre.
- **Import Excel piloté par l'administrateur.** Le classeur est lu dans le
  navigateur, l'application propose la correspondance des colonnes, montre un
  aperçu, puis un rapport (lignes importées, lignes ignorées et pourquoi). Un
  import s'annule d'un clic. Rien n'est codé en dur : effectifs, recherche, taux
  et programme se recalculent à partir des fichiers importés.
- **Documents Word et PDF conservés tels quels.** Ils sont déposés dans
  **Documents**, ouverts quand le navigateur sait les afficher (PDF, images) ou
  téléchargés (Word), et ne sont jamais analysés : les chiffres viennent de
  l'Excel, pas d'un document.
- **Taux d'absence calculés depuis l'emploi du temps importé**, vacances et
  jours fériés déduits, avec la formule écrite sous chaque taux.
- La version 1 reste entière : connexion, recherche, absences, emploi du temps,
  vacances, tableau de bord.

Chaque établissement a son espace : nom, année scolaire, filières, groupes,
personnes, absences, emploi du temps et documents. Les comptes utilisateurs et le
stockage restent sur le poste : rien n'est envoyé sur Internet, aucune donnée ne
sort du navigateur. La marche à suivre est décrite plus bas, section
« Travailler avec les fichiers de l'établissement ».

## Ce que fait l'application

| Écran | Contenu |
|---|---|
| **Tableau de bord** | Effectifs par filière, par année et par groupe, répartition par genre, internat, évolution des promotions, origines géographiques |
| **Recherche** | Recherche unique sur le nom, le nom en arabe, le CIN, le code Massar, le téléphone, l'e-mail, le groupe ou la filière, avec filtres et fiche détaillée |
| **Effectifs / Groupes** | Listes filtrables, fiche par groupe, export **Word (.docx)** et **PDF** de la liste de présence, prête à imprimer et à signer |
| **Absences — taux** | Taux d'absence par groupe, par filière et par année, calculé à partir des absences importées et des séances prévues à l'emploi du temps ; détail par élève |
| **Emploi du temps** | Vue par semaine et par groupe, recherche par module, groupe, enseignant ou salle, semaines de vacances signalées, calendrier des jours fériés |
| **Programme scolaire** | Modules, volumes horaires et heures réellement planifiées, par filière et par année ; export Word et PDF |
| **Certificats & attestations** | Registre des documents émis et génération d'attestations de scolarité Word et PDF |
| **Santé, stages, actualités** | Registres tenus à la main dans l'application (visites, stages et sorties scolaires, publications internes), exportables |
| **Qualité de la base** | Doublons entre fichiers sources, contrôle de la fusion, périmètre des chiffres |
| **Établissement & réglages** | Nom de l'établissement, année scolaire, filières et groupes ; plusieurs établissements sur le même poste, chacun avec ses données |
| **Import Excel** | Import d'un classeur `.xlsx`, `.csv` ou `.tsv` — élèves, absences, groupes, emploi du temps : correspondance des colonnes, aperçu, rapport d'import, retour arrière |
| **Documents** | Dépôt des emplois du temps, listes imprimées et maquettes en Word, PDF ou image ; consultation, téléchargement, suppression |
| **Comptes** | Création de comptes locaux (administrateur ou lecteur), mot de passe stocké sous forme d'empreinte SHA-256 avec sel, thèmes clair, sombre et « glassy » |

Les taux d'absence se recalculent à partir de l'emploi du temps importé :

![Feuille d'absence hebdomadaire](docs/absences.png)

## Travailler avec les fichiers de l'établissement

L'écran **Établissement & réglages** (menu *Administration*) règle le nom, l'année
scolaire, les filières et les groupes. Le nom choisi remplace le libellé de
par défaut dans la barre latérale, les titres et les documents exportés.

![Établissement & réglages](docs/etablissement.png)

**Import Excel** accepte un classeur `.xlsx`, un `.csv` ou un `.tsv`. Le fichier est
lu dans le navigateur, jamais envoyé ailleurs. Quatre natures de données sont
proposées — élèves, absences, groupes et effectifs, emploi du temps — et, pour
chacune, l'application propose la correspondance des colonnes (nom, prénom, CIN,
Massar, groupe, filière, année, date, heures, créneau, module…). Un aperçu montre
les premières lignes avant l'import.

![Import Excel — correspondance des colonnes](docs/import.png)

À la fin, le rapport indique le nombre de lignes importées, le nombre de lignes
ignorées et pourquoi (nom manquant, personne déjà présente…). Un import peut être
annulé d'un clic : il retire exactement les lignes qu'il a apportées.

![Import Excel — rapport](docs/import-resultat.png)

Les personnes importées rejoignent la recherche, les effectifs, les groupes et le
tableau de bord ; les absences importées apparaissent dans la feuille d'absence et
son registre ; l'emploi du temps importé remplace celui en place et
fournit les séances prévues des taux. **Documents** conserve les fichiers Word, PDF
et images tels quels : l'application ne les lit pas et n'en tire aucun chiffre.

### Les taux d'absence

Le taux se calcule toujours de la même façon, et la formule est écrite sous chaque
taux :

> Taux = heures d'absence non justifiée ÷ (effectif × séances prévues × 2,5 h)

- **heures** : les lignes d'absences importées de l'établissement ; une absence
  justifiée (colonne « justification » remplie) n'entre pas dans le numérateur ;
- **effectif** : les personnes présentes dans l'application, groupe par groupe ;
- **séances prévues** : l'emploi du temps importé, vacances et jours fériés déduits.

Tant que l'emploi du temps n'est pas importé, les heures et les effectifs sont
affichés mais le taux reste vide : l'application le dit au lieu d'inventer un
dénominateur. Sans aucun fichier d'absences, l'écran reste vide et indique quoi
importer.

![Taux d'absence calculés à partir d'un fichier importé](docs/taux-import.png)

L'emploi du temps s'importe comme les autres fichiers : une ligne par séance
(groupe, date ou semaine + jour, créneau, module, enseignant, salle). L'écran
**Programme scolaire** affiche alors les modules déduits de ces séances
(codes et heures réellement planifiées) et le signale ; sans import, il reste
vide et le dit.

![Import de l'emploi du temps](docs/import-edt.png)

![Documents](docs/documents.png)

Limites assumées, à connaître avant un usage réel :

- **un fichier Excel par nature de données**, avec une ligne d'en-tête en première
  ligne ; le format `.xls` ancien n'est pas pris en charge (enregistrer en `.xlsx`
  ou `.csv`) ;
- **les fichiers Word et PDF ne sont jamais analysés** : les chiffres viennent de
  l'Excel, pas d'un PDF ; un document Word n'a pas d'aperçu intégré, il se
  télécharge ;
- **l'emploi du temps** demande une date de séance (ou une semaine + un jour) et un
  créneau lisible (`08:00 – 10:25` ou deux colonnes début/fin) ; les lignes sans
  ces informations sont refusées et comptées dans le rapport ;
- **10 Mo par document, 80 Mo au total** par établissement, et la place du
  navigateur (localStorage) pour les données importées : au-delà, l'application
  prévient au lieu d'écraser ;
- **les données restent dans ce navigateur et sur ce poste** : il n'y a ni serveur
  ni synchronisation entre deux ordinateurs. L'export JSON des modules sert de
  sauvegarde.

## La pile technique

- **HTML, CSS et JavaScript seuls** : aucun framework, aucun gestionnaire de paquets,
  aucune compilation. Les fichiers sont ouverts directement par le navigateur.
- **Aucune requête réseau** : les données sont dans des fichiers JavaScript
  (`assets/js/*-data.js`), les polices sont embarquées dans `assets/fonts/`.
- **Exports générés dans la page** : le `.docx` et le `.pdf` sont écrits en JavaScript
  sans bibliothèque externe, à partir du logo et des données locales.
- **Stockage local** : comptes, corrections et registres saisis restent dans le
  `localStorage` du navigateur, sur le poste ; les documents déposés vont dans
  `IndexedDB`, qui accepte les fichiers de plusieurs mégaoctets.
- **Lecture des classeurs sans bibliothèque** : `.xlsx` est une archive ZIP de XML,
  décompressée par le navigateur (`DecompressionStream`) et lue directement ; aucun
  CDN, aucune dépendance à installer.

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
assets/css/                styles (thème sombre, emploi du temps, absences, programme, imports)
assets/js/app.js           interface : tableau de bord, recherche, groupes, registres
assets/js/auth.js          écran de connexion, comptes locaux, thèmes
assets/js/export.js        export Word (.docx) et PDF écrit en JavaScript
assets/js/emploi.js        emploi du temps
assets/js/absences.js      taux d'absence
assets/js/programme.js     programme scolaire
assets/js/etab.js          établissements, réglages, imports, documents (stockage local)
assets/js/etab-ui.js       écrans Établissement, Import Excel et Documents
assets/js/xlsx.js          lecture des .xlsx, .csv et .tsv sans bibliothèque externe
assets/js/vacances-data.js calendrier des vacances et jours fériés
assets/js/logo-data.js     logo embarqué, utilisé dans les exports
assets/fonts/              polices embarquées (Ubuntu, Quicksand, Noto)
docs/premier-lancement.png capture du premier lancement
docs/capture.png           tableau de bord après import
docs/etablissement.png     réglages de l'établissement (plusieurs établissements)
docs/import.png            correspondance des colonnes
docs/import-resultat.png   rapport d'import
docs/import-edt.png        import de l'emploi du temps
docs/taux-import.png       taux calculés depuis un import
docs/absences.png          feuille d'absence hebdomadaire
docs/programme-deduit.png  programme déduit de l'emploi du temps importé
docs/documents.png         documents Word et PDF déposés
```

## Premier lancement

1. Ouvrir `index.html` : l'écran **Créer l'établissement** demande le nom, un nom
   court facultatif, l'année scolaire et la ville.
2. Créer ensuite le compte administrateur du poste (nom et mot de passe).
3. Aller dans **Administration → Import Excel** et importer les fichiers de
   l'établissement ; **Documents** reçoit les emplois du temps et les listes
   imprimées en Word, PDF ou image.

![Tableau de bord après import](docs/capture.png)

## Personnaliser

- **Le nom du produit et l'auteur** apparaissent dans `index.html`,
  `assets/js/app.js` (en-têtes et pieds de page des exports) et `assets/js/auth.js`
  (écran de connexion).
- **Le nom de l'établissement et l'année scolaire** se règlent dans l'application
  (écran *Établissement & réglages*), sans toucher au code : ils s'appliquent à la
  barre latérale, aux titres et aux en-têtes des exports Word et PDF. Le libellé
  « Établissement scolaire » reste le texte par défaut tant
  qu'aucun nom n'est saisi.
- **Le logo** est `assets/img/logo.png` ; sa version embarquée pour les exports est
  `assets/js/logo-data.js` (même image en base64).
- **Les données** se modifient dans les fichiers `assets/js/*-data.js`, qui suivent
  la structure décrite par les écrans. Un fichier peut être remplacé sans toucher
  au code.

## Mentions

Le pied de page de l'application porte : **© ASRI ABDELILAH — Tous droits réservés ®**

## Licence

Aucune licence n'est encore jointe à ce dépôt. Ajouter un fichier `LICENSE`
(MIT, par exemple) avant de le rendre public si vous souhaitez en fixer les
conditions de réutilisation.
