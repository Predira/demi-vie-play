// Each entry starts at a real, paused save. The objectives are read-only.
// Local files are fetched only after choosing a challenge.
export const CHALLENGES = Object.freeze([
  Object.freeze({id:'plafond', number:'I', file:'J1-Sous-le-dortoir.json', seed:7, tick:361,
    focus:6, people:12, cells:[4,5,6], integrity:75, title:'trialCeiling', target:'trialRock', hint:'trialRockHint', action:'trialStudy'}),
  Object.freeze({id:'recolte', number:'II', file:'J6-Ruchers.json', seed:7, tick:8400,
    focus:7, people:12, water:900, harvest:1, previous:6.1, title:'trialCrop', target:'trialHarvest', hint:'trialHarvestHint', action:'trialVisit'}),
  Object.freeze({id:'infirmerie', number:'III', file:'An2-Infirmerie.json', seed:7, tick:609000,
    focus:26, people:12, health:90, title:'trialClinic', target:'trialTreatment', hint:'trialCareHint', action:'trialCare'}),
  Object.freeze({id:'exode', number:'IV', file:'An3-Exode.json', seed:7, tick:1037160,
    people:12, title:'trialSky', target:'trialDeparture', hint:'trialDepartureHint', action:'trialCompare'}),
]);

export function selectedChallenge(query) {
  const id = new URLSearchParams(query ?? '').get('defi');
  return CHALLENGES.find(item=>item.id===id) ?? null;
}

export const TRIAL_FR = {
  trialMenu:'Défis', trialHeading:'Quatre défis sous terre', trialBadge:'Défi {number}',
  trialIntro:'Entre dans une partie en cours sur le relevé 7. Le temps s’arrête au départ et à la réussite. Les sauvegardes de chaque défi sont séparées de ta partie libre.',
  trialSave:'Mes abris ne montre que les copies de ce défi. Exporte ta partie pour la reprendre en jeu libre.',
  trialLocal:'Dernière sauvegarde de ce défi', trialStart:'Commencer', trialContinue:'Reprendre mon essai',
  trialHint:'Un indice', trialStay:'Voir l’abri', trialRetry:'Recommencer', trialReturn:'Retour au titre',
  trialWarning:'Repartir du début du défi ? Les progrès non sauvegardés seront perdus. Les copies A, B et C sont conservées.',
  trialCancel:'Annuler', trialMissing:'Impossible de lire la partie de départ. Recharge le jeu et réessaie.',
  trialSaveBack:'Sauver et quitter', trialNoSave:'La sauvegarde du défi a échoué. Reviens en jeu pour exporter un fichier ou quitte sans sauvegarder.', trialQuit:'Quitter sans sauvegarder',
  trialNow:'Défi', trialDone:'Défi relevé', trialFailed:'Défi terminé', trialReady:'Tu peux continuer à jouer ou revenir au titre pour choisir un autre défi.',
  trialInPlay:'La partie reste en pause. Le bouton « Défi » permet de relire ces objectifs.',
  trialCeiling:'Sous le dortoir', trialCrop:'La deuxième récolte', trialSky:'Un hiver dehors',
  trialRock:'Trois plans se rejoignent sous le dortoir. Sécurise les deux salles et le puits avec échelle avant que les plafonds ne cèdent.',
  trialRockHint:'Essaie deux étais en métal au ras du puits, de part et d’autre. Regarde aussi la contrainte du puits. Après validation, laisse les équipes creuser jusqu’à la veillée.',
  trialStudy:'Étudier le plafond', trialDug:'Trois chantiers terminés', trialStable:'Trois structures vertes à au moins {integrity} % d’intégrité',
  trialHarvest:'Le rucher ne suffit plus. Obtiens une nouvelle ration au rucher et une dans une autre salle et préserve l’eau potable.',
  trialHarvestHint:'Regarde la production de Simone. Une autre salle voûtée de 4 × 3 m peut aussi accueillir des insectes. Cherche un accès au puits avec échelle, vérifie le plafond puis laisse du temps pour les livraisons.',
  trialVisit:'Inspecter le rucher', trialBoth:'Une nouvelle ration au rucher et une dans une autre salle',
  trialReserve:'Au moins {water} unités d’eau potable', trialLiving:'Les {people} habitants sont en vie',
  trialClinic:'La fièvre des profondeurs',
  trialTreatment:'Neuf malades et une salle déjà creusée. Il manque deux unités de métal pour ouvrir l’infirmerie. Ramène de quoi soigner les douze habitants.',
  trialCareHint:'Dans Surface, ouvre Sorties. La caserne de pompiers peut fournir le métal. En cas de rencontre, essaie de conserver une partie de la cargaison. Au retour, clique sur Habitants, puis sur l’infirmerie. Aménage-la et surveille le soignant et les médicaments.',
  trialCare:'Voir les malades', trialClinicOpen:'Infirmerie en service',
  trialRecovery:'Plus de maladies ni de blessures et au moins {health} % de santé pour chacun',
  trialDeparture:'Le kit est chargé. Compare un départ maintenant avec un départ dans 90 jours. Choisis quand sortir et assure une année de survie aux douze habitants.',
  trialDepartureHint:'Compare les besoins en carburant et la date de la première récolte à 90 jours d’écart. Une prévision ne fait pas avancer le temps. Tu peux confirmer un départ dès aujourd’hui.',
  trialCompare:'Comparer les dates', trialKit:'Kit d’exode complet', trialDepart:'Départ confirmé', trialSurvived:'Douze survivants après douze mois',
};

export const TRIAL_EN = {
  trialMenu:'Trials', trialHeading:'Four underground trials', trialBadge:'Trial {number}',
  trialIntro:'Drop into a game on survey 7. Time pauses at the start and on success. Each trial has its own saves, separate from your main game.',
  trialSave:'My shelters shows copies of this trial only. Export the game to continue it in regular play.',
  trialLocal:'Latest trial save', trialStart:'Start', trialContinue:'Resume my attempt',
  trialHint:'A hint', trialStay:'View shelter', trialRetry:'Start over', trialReturn:'Back to title',
  trialWarning:'Restart this trial? Unsaved progress will be lost. Copies A, B and C will be kept.',
  trialCancel:'Cancel', trialMissing:'Could not open the starting save. Reload the game and try again.',
  trialSaveBack:'Save and leave', trialNoSave:'Could not save your trial. Return to the game to export a file or leave without saving.', trialQuit:'Leave without saving',
  trialNow:'Trial', trialDone:'Trial complete', trialFailed:'Trial ended', trialReady:'Keep playing or return to the title for another trial.',
  trialInPlay:'The game stays paused. Use the Trial button to read the objectives again.',
  trialCeiling:'Below the dormitory', trialCrop:'The second harvest', trialSky:'A winter outside',
  trialRock:'Three plans meet below the dormitory. Secure both rooms and the ladder shaft before their ceilings give way.',
  trialRockHint:'Try two metal props against opposite sides of the shaft. Check the stress in the shaft too. Confirm, then let the crew dig until the evening meeting.',
  trialStudy:'Study the ceiling', trialDug:'Finish all three digs', trialStable:'Three green structures at {integrity}% integrity or higher',
  trialHarvest:'One insect farm is not enough. Harvest one more ration there and one in another room and protect your drinking water.',
  trialHarvestHint:'Check on Simone’s output. A second 4 × 3 m vaulted room will fit an insect farm. Find a way into the ladder shaft, check the roof and allow time for deliveries.',
  trialVisit:'Inspect the insect farm', trialBoth:'One new ration at the original farm and one in another room',
  trialReserve:'At least {water} units of drinking water', trialLiving:'All {people} residents alive',
  trialClinic:'Fever in the depths',
  trialTreatment:'Nine people are ill. A room stands ready, but the infirmary needs two more units of metal. Bring back what you need to treat all twelve residents.',
  trialCareHint:'Open Surface and select the expeditions tab. The fire station can provide metal. If you meet raiders, try to keep part of the load. On return, open Residents and find the infirmary. Fit it out, then watch the healer and the supply of medicine.',
  trialCare:'View patients', trialClinicOpen:'Infirmary in service',
  trialRecovery:'No illness or injury and at least {health}% health for each survivor',
  trialDeparture:'The kit is packed. Compare leaving now with waiting 90 days. Choose when to leave and keep all twelve people alive for a year.',
  trialDepartureHint:'Compare fuel requirements and the date of the first harvest 90 days apart. A forecast does not advance time. You can confirm departure today.',
  trialCompare:'Compare dates', trialKit:'Complete the departure kit', trialDepart:'Confirm departure', trialSurvived:'Twelve survivors after twelve months',
};
