# Impression des chèques et effets GADIMAT

## Première installation

Depuis la racine du dépôt, avec Node.js 22 et la base habituelle déjà initialisée, conserver la configuration d’environnement existante.

```powershell
npm ci
npm --prefix server ci
npm run lint
npm test
npm run build
Set-Location server
npm start
```

Dans un deuxième terminal à la racine, lancer `npm run dev` puis ouvrir `/impression`. Utiliser localhost ou HTTPS pour les API navigateur. Le démarrage du serveur applique `server/migrations/printing.sql` avec les droits de création de tables et d’index. Pour préparer séparément cette migration avec un compte de maintenance déjà configuré, exécuter depuis la racine sur la base cible choisie explicitement.

```powershell
psql -X -v ON_ERROR_STOP=1 -1 -d NOM_DE_LA_BASE -f server/migrations/printing.sql
```

La migration additive peut être rejouée. Elle crée deux tables. Les révisions de modèles, champs, profils et validations sont conservées dans `print_versions` en JSONB avec auteur et date. Les demandes et leur état courant sont dans `print_jobs`. Une demande ouverte garde les données de confirmation jusqu’à clôture. La clôture efface cette charge et garde les métadonnées de suivi. Aucun PDF n’est envoyé au serveur. Aucun déploiement ni changement de la base de production n’a été effectué pendant la réalisation.

## Première imprimante — administrateur

1. Mesurer le document original à plat, sans l’introduire dans le bac. Relever largeur, hauteur, limite supérieure de la bande magnétique depuis le bas et cases utiles. Identifier la version du formulaire.
2. Dans **Modèles et positions**, sélectionner la banque et le type. Dupliquer pour une autre série. Renseigner les dimensions et la bande protégée en mm. Le recadrage agit uniquement sur le fond affiché. Vérifier les champs un à un après tout changement de dimensions. La police embarquée est Roboto, normale ou grasse.
3. Glisser les cadres ou saisir X, Y, largeur et hauteur. L’origine du champ est son coin supérieur gauche. Cliquer dans le dessin avant d’utiliser les flèches pour 0,1 mm, Maj pour 1 mm, Ctrl Z ou Ctrl Y pour annuler ou rétablir. Enregistrer produit une nouvelle révision. Pour restaurer, charger une ancienne version et enregistrer à nouveau.
4. Dans **Calibration imprimante**, créer un profil par combinaison imprimante, bac, sens et format. Choisir le bord présenté et la face d’après la notice et un essai. Les minima du bac à zéro signifient que la compatibilité est inconnue. Le format personnalisé reprend la taille du modèle et permet d’inverser l’orientation. Après une rotation, réappliquer **Taille du document** si nécessaire.
5. Utiliser uniquement du papier vierge. Commencer en A4 paysage 297 × 210 mm, taille réelle 100 %, sans ajustement, sans recto verso ni pages multiples. Contrôler le bac et la destination. Mesurer la règle de 100 mm. Si elle diffère, corriger le pilote puis recommencer. Les croix se trouvent à 4 mm des coins du gabarit logique, avant correction.
6. Superposer la feuille au document à la lumière. Si le résultat entier est à droite de 3 mm et trop haut de 4 mm, saisir ces écarts. La correction cumulative vaut alors −3 mm en X et +4 mm en Y. Un écart différent entre les essais demande de vérifier la prise du papier et les guides. Une seule case mal placée se règle dans l’éditeur.
7. Vérifier à nouveau sur un papier vierge découpé, uniquement si le bac accepte ces dimensions. Confirmer les mesures du modèle, enregistrer la version puis valider la calibration sur cette version après un dernier essai du profil. Le serveur enregistre l’auteur et la date. Une nouvelle version invalide l’indicateur de calibration. Choisir le profil par défaut sur chaque poste.

## Utilisation quotidienne — comptabilité

1. Ouvrir **Impression**, ou utiliser l’imprimante d’un document ou d’une instance. Vérifier le type, la banque, le compte, la série et le profil. En saisie directe, recopier le numéro déjà imprimé sur l’original. Le module ne génère pas de numéro et ne débite pas automatiquement un chéquier.
2. Saisir le montant, par exemple `875 910,50`, le bénéficiaire, la ville et la date. Pour un effet, vérifier l’échéance et la cause. La facture est une référence métier. Le montant est calculé en centimes entiers. Les séparateurs ambigus et les glyphes absents sont refusés.
3. Comparer **Document bancaire** et **Feuille d’impression**. En cas d’alerte, corriger les champs ou demander une calibration. Utiliser **Impression test** pour les essais fictifs. Le PDF de contrôle et le téléchargement ne comptabilisent rien.
4. Après validation sur papier vierge, positionner l’original selon le profil et régler les guides. Choisir **Imprimer**, puis **Imprimer le PDF**. Au besoin ouvrir le même fichier dans un onglet. Vérifier les paramètres du pilote à chaque fois.
5. Contrôler le papier. Confirmer seulement si le résultat est bon. Sinon réessayer ou annuler la demande dans l’application, y compris après annulation dans le pilote. En cas de réponse réseau perdue, répéter la confirmation de la même demande. Une fermeture sans réponse laisse une demande en attente. Vérifier l’historique avant de recommencer.
6. Une nouvelle saisie confirmée crée un chèque ou un effet. Un nouvel effet crée aussi une instance dans la même transaction. Depuis un document ou une instance existante, la confirmation conserve l’identité et ne crée aucune opération. Les réimpressions se lancent depuis la fiche existante.

## Audit et choix techniques

L’ancien canevas de 800 × 350 px étirait tous les scans. Des coordonnées partagées, les espacements typographiques CSS, les transformations, les styles globaux pour #print-area et le centrage relatif du navigateur introduisaient des écarts. Le retour de window.print pouvait déclencher deux écritures indépendantes, avec compte de secours et identifiants inventés. Le dernier printData pouvait être relu depuis un autre onglet.

Le nouveau calcul est indépendant du DOM. Il place les cases localement, fait pivoter le rectangle, calcule son origine selon les marges puis applique une seule correction dans le repère de la feuille. La page PDF inverse Y et utilise 72 / 25,4 points par mm. Les aperçus SVG et le PDF partagent blocs, largeurs, lignes et lignes de base. Le fond et la grille ne sont jamais transmis au générateur PDF. Le barrement demandé est tracé en vecteurs. Le zoom agit uniquement sur la représentation SVG. Le module reste chargé à la demande par App.tsx. Le générateur PDF est importé à la première sortie.

Les opérateurs actifs et administrateurs peuvent préparer, télécharger, tester, imprimer et réimprimer. Seul le propriétaire peut clôturer sa demande. La gestion des configurations partagées, la validation et l’historique sont réservés aux administrateurs. Le rôle actif est relu en base. Le schéma existant n’a pas de droits individuels par compte. La banque et les données du document sont contrôlées côté serveur. Les versions obsolètes sont refusées avant sortie. Chaque confirmation verrouille la demande, contrôle de nouveau les pièces et sérialise la création par compte, type et numéro. Les autres routes métier du dépôt restent indépendantes.

Les anciennes clés positions_* et printerGlobalOffset restent intactes avec une copie print.backup.* sur le poste. L’import éventuel exige une confirmation du canevas et des mesures. Il est approximatif, car les anciens espacements CSS étaient variables. Refaire la correction globale sur papier. printData reste ignoré, sans copie supplémentaire. Les entrées utilisent désormais uniquement un identifiant dans l’URL. Le profil par défaut et le masquage de l’aide sont propres au navigateur.

## Mesures et réserves

Les 18 modèles de neuf banques sont des gabarits de travail. Les largeurs de départ de 175 mm pour les chèques et 200 mm pour les effets sont des hypothèses de visualisation. Les hauteurs suivent le ratio du scan. La protection basse initiale de 20 % est à mesurer sur chaque série. Aucun de ces chiffres ne constitue une norme bancaire. Pour Attijariwafa, les exemples utilisent 175 × 78,9 mm et 200 × 103 mm. Les centres de l’effet ont été rapprochés des coordonnées indicatives fournies et des cases du scan. Les captures d’origine et le PDF Lbanka ne figuraient pas dans la pièce jointe.

Pour chaque banque, relever aussi les marges de numérisation, les lignes d’écriture, les zones réservées, les marges non imprimables, la tolérance d’entraînement, le sens et la face. Seule la bande basse est protégée automatiquement en plus des limites et chevauchements des champs. L’effet Al Barid est bloqué car son fichier représente un chèque. Un véritable scan d’effet et une nouvelle vérification des positions sont nécessaires avant de retirer cette protection côté moteur et serveur. Les autres modèles nécessitent également une superposition physique. La précision de 1 mm dépend de la mécanique et reste à démontrer.

Le navigateur ne contrôle ni les paramètres du pilote ni la sortie physique. Les données déjà affichées ou téléchargées restent sous le contrôle de l’utilisateur. L’historique affiche les 500 dernières demandes du filtre. La liste de profils et les modèles sont relus à l’ouverture. Une validation s’applique à une combinaison de profil et version, dupliquer le profil pour conserver plusieurs combinaisons. La rétention des demandes abandonnées est à organiser selon les règles internes.

## Validation et fichiers

- `npm test` utilise node:test, tsx et PostgreSQL embarqué PGlite. Les tests réappliquent la migration, vérifient les versions et le RBAC, simulent une erreur SQL, une réponse perdue, un double clic, une annulation et une réimpression. Ils régénèrent les quatre PDF fictifs de `output/pdf/`.
- `python tests/verify_pdf.py` utilise PyMuPDF pour contrôler les pages, polices, repères, positions et contenus. `python tests/browser.py` utilise Playwright et PyMuPDF après le build, avec des données fictives et interception locale des requêtes. Les essais Chrome, Edge et Brave utilisent un zoom CSS simulé de 80, 100, 125 et 150 %. Aucun dialogue matériel n’est automatisé. Installer si besoin avec `python -m pip install playwright pymupdf`. Le test utilise les navigateurs installés sous Windows.
- Fichiers modifiés : `package.json`, `package-lock.json`, `server/index.js`, `src/lib/AppContext.tsx` (types existants de addCheck), `src/lib/numberToLetters.ts`, `src/components/ViewCheckModal.tsx` et `src/pages/{PrintModule,IssuedChecks,RegleChecks,Instances}.tsx`.
- Fichiers ajoutés : `server/migrations/printing.sql`, `server/routes/print.js`, `src/lib/printing/{defaults,engine,pdf}.ts`, `src/components/printing/{Calibration,Controls,Extras,Preview,PrintForm,PrintOutput,TemplateEditor}.tsx`, `src/components/printing/print.css`, `tests/{backend.test.cjs,printing.test.ts,browser.py,verify_pdf.py}`, ce guide et les livrables dans `output/`.
