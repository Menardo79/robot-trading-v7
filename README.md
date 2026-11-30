# Robot V7 cloud — simulation
Moteur V7 extrait à l'identique, aucun ordre réel, aucun secret. Le dépôt public rendra code, données historiques et transactions virtuelles visibles. Vérifier les droits de redistribution des données de marché avant publication. Ne pas ajouter de données privées ou de clés API.

1. Créer un dépôt `robot-trading-v7` avec branche `main` et README.
2. Importer les fichiers et dossiers du ZIP, y compris `.github/workflows/paper.yml` (créer ce fichier via GitHub si le dossier masqué n'est pas importé). Chaque fragment seed est inférieur à 25 MiB.
3. Settings > Pages > Deploy from a branch > main /docs. Le tableau lit `data/report.json` directement depuis la branche main.
4. Actions > Paper trading V7 > Run workflow. Contrôler les logs. Le test prospectif commence le 1 décembre 2026 00:00 UTC. Lancer `bash launch.sh --test` localement pour les backtests de parité.
5. Le workflow est prévu à :07, :22, :37, :52 UTC. Les retards sont rattrapés en rejouant les bougies clôturées sans doublons. Si une source échoue, aucun nouveau rapport n'est publié. Le tableau indique le retard. Aucun SLA de disponibilité. Ne pas activer de runner payant. Désactiver le workflow après le 1 juin 2027.
