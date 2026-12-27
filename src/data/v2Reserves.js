// Display only. The first 48 h start with hydrated residents and miss one
// drink. Let that first day leave the rolling window before trusting it.
export const RESERVE_FORECAST = Object.freeze({
  DRINKS_PER_CYCLE: 3,
  CYCLE_DAYS: 2,
  OPENING_DAYS: 3,
  LEGACY_TRANSFER_TOLERANCE: .05, // Both kit resources must drop together.
  WARNING_GROUP_DAYS: 2,
  BATCH_TOLERANCE: 1e-9, // Matches the input check in rooms.js.
});

// Allow time to walk back, descend the hatch and finish a drink or meal.
export const SURFACE_BREAK = Object.freeze({
  RETURN_HOURS: 1,
  DAMAGE_THRESHOLD: 100,
});

export const RESERVES_TEXT_FR = Object.freeze({
  v2OnHand: '{n} en stock',
  v2ShieldNow: 'Puits possible. Risque d’eau radioactive dès maintenant si l’argile ne protège pas la nappe. Couverture encore inconnue.',
  v2ShieldSoon: 'Puits possible. Sans couche d’argile, les retombées pourraient atteindre la nappe dans environ {days} j. Couverture encore inconnue.',
  v2UnknownShield: 'Puits possible. La roche encore cachée empêche de confirmer la protection contre les retombées.',
  v2OldKitReserve: 'Ancien chargement détecté. Le calcul exclut les provisions placées dans le kit.',
  v2SiteDrinkRisk: 'L’équipe risque de devoir faire une pause pour boire. Chaque trajet en surface ajoute une dose de rayonnement.',
  v2SiteMealRisk: 'L’équipe risque de devoir faire une pause pour manger. Chaque trajet en surface ajoute une dose de rayonnement.',
  v2SitePauseDrink: '{building} · {percent} % — Pause pour boire. Le chantier reprendra dès que l’équipe aura pu se ravitailler.',
  v2SitePauseMeal: '{building} · {percent} % — Pause pour manger. Le chantier reprendra dès que l’équipe aura pu se ravitailler.',
  v2SitePauseCrew: '{building} · {percent} % — Le chantier reprendra dès que l’équipe pourra rejoindre la trappe.',
  v2WaterOpening: 'Les trois premiers jours, on estime que chaque habitant boit trois fois en deux jours.',
  v2WaterWarnings: '{count} avertissements',
  v2WaterPlan: 'Prévoyez deux salles de {width} × {height} minimum. Le puits doit toucher la nappe. La filtration a besoin de courant et de filtres.',
  v2WaterPlanWell: 'Creusez un puits au contact de la nappe pour alimenter la station de filtration.',
  v2WaterPlanFilter: 'Le puits fournit de l’eau sale. Aménagez une station de filtration et réservez-lui {power} kW.',
  v2WaterPlanFilters: 'Le filtre restant ne suffit pas pour traiter les {units} prochaines unités d’eau. Procurez-vous un autre filtre.',
  v2WaterLastStock: 'Sans nouvel apport d’eau sale, la station peut encore traiter {units} unités. Vérifiez le puits ou le recyclage.',
  v2WaterNeedsInput: 'Vérifiez le puits ou le recyclage. Il faut {units} unités d’eau sale pour relancer la filtration.',
  v2WaterPlanDecon: 'L’eau radioactive exige une station de décontamination. Vous pouvez aussi chercher une nappe plus profonde.',
});

export const RESERVES_TEXT_EN = Object.freeze({
  v2OnHand: '{n} in stock',
  v2ShieldNow: 'A well is possible. Water may already be radioactive without a clay shield. The cover is still unknown.',
  v2ShieldSoon: 'A well is possible. Without a clay shield, fallout could reach the water in about {days} days. The cover is still unknown.',
  v2UnknownShield: 'A well is possible. Unexplored rock leaves protection from fallout uncertain.',
  v2OldKitReserve: 'An earlier shipment was detected. The estimate excludes supplies packed in the kit.',
  v2SiteDrinkRisk: 'The crew may need a drinking break. Each trip across the surface adds to their radiation dose.',
  v2SiteMealRisk: 'The crew may need a meal break. Each trip across the surface adds to their radiation dose.',
  v2SitePauseDrink: '{building} · {percent}% — Work will resume once the crew has had a drink.',
  v2SitePauseMeal: '{building} · {percent}% — Work will resume once the crew has eaten.',
  v2SitePauseCrew: '{building} · {percent}% — Work will resume once the crew can reach the hatch.',
  v2WaterOpening: 'For the first three days, the estimate assumes each resident drinks three times every two days.',
  v2WaterWarnings: '{count} warnings',
  v2WaterPlan: 'Plan two rooms of at least {width} × {height}. The well must touch the water table. Filtration needs power and filters.',
  v2WaterPlanWell: 'Dig a well that touches the water table to supply your filtration plant.',
  v2WaterPlanFilter: 'The well supplies untreated water. Fit a filtration plant and set aside {power} kW for it.',
  v2WaterPlanFilters: 'The remaining filter cannot treat the next {units} units of water. Get another filter to restart the plant.',
  v2WaterLastStock: 'Without more untreated water, the plant can only treat another {units} units. Check the well or the recycler.',
  v2WaterNeedsInput: 'Check the well or the recycler. The plant needs {units} units of untreated water to start filtering again.',
  v2WaterPlanDecon: 'Radioactive water needs a decontamination plant. You can also look for a deeper aquifer.',
});
