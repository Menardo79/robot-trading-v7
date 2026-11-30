# V7 — séparation simulation / compte réel

Ce dépôt PUBLIC contient exclusivement les signaux, cours, journaux et avoirs fictifs. Le gestionnaire D utilise 100 EUR d'apports par mois, de décembre 2026 à mai 2027. Aucun appel de passage d'ordre n'est implémenté. L'audit execution-audit.mjs ne possède aucune connexion réseau ni accès aux secrets. Le contrôle de cohérence du compte existant est distinct, en GET uniquement, et ne publie aucun avoir.

## Arrêt
Modifier revolut-config.json pour mettre halt à true. Désactiver les workflows de simulation si un arrêt de la planification est requis. Un workflow déjà lancé peut terminer avec son ancienne configuration : vérifier les exécutions en cours et les annuler si nécessaire. L'arrêt ne liquide aucune position. Le gestionnaire conserve son verrou une fois déclenché. Un audit qui échoue interdit le commit du nouveau journal, mais ne constitue pas un arrêt global des autres workflows.

## Environnement privé (à créer séparément)
- Créer un dépôt PRIVATE robot-trading-v7-private, sans GitHub Pages public et sans données du compte dans les fichiers versionnés.
- Conserver les clés en lecture seule. Transférer leur configuration directement depuis le propriétaire vers des secrets privés, jamais via le chat ou le dépôt public. Révoquer les clés devenues inutiles. Ne jamais donner de permission de trading au dépôt public.
- Limiter les collaborateurs, protéger la branche, vérifier et épingler les dépendances/actions, protéger les accès aux secrets et interdire leur publication dans les logs, artefacts et caches. Vérifier les quotas de runners privés avant toute planification.
- Le stockage privé d'un futur journal réel et son rapprochement avec les exécutions du courtier nécessitent une conception et des tests distincts. Aucune clé de trading, aucun endpoint d'écriture, aucune activation réelle n'est prévu ici.
- Ne pas assimiler les ordres fictifs (dont les remplissages partiels artificiels) à des confirmations du courtier.

## Tests
node order-manager.mjs --test
node execution-audit.mjs --test
Le workflow order-manager exécute les tests, le gestionnaire, puis l'audit avant publication des deux fichiers JSON. Si une étape échoue, aucune nouvelle version du journal n'est publiée. Examiner le résultat du workflow et la fraîcheur des données avant de tirer une conclusion.
