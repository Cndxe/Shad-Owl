// Coordination de la parole : quand une demande change la visite, Shad'Owl ne parle qu'UNE fois
// (sa courte introduction + la présentation de l'invention), au lieu d'une réponse puis d'une présentation.
//
// Déroulé :
//   dialogue  -> commencerDemande()         la demande part
//   main.js   -> reclamer()                 un événement de visite arrive pendant la demande
//   invention -> introduction(demande)      attend la réponse et la reprend en introduction
//   dialogue  -> terminerDemande(d, r)      si la demande a été réclamée, il ne dit rien lui-même

const attendre = (ms) => new Promise((r) => setTimeout(r, ms));

let demande = null;   // { promesse, resoudre, reclamee }
let annonce = "";     // introduction en attente (réponse arrivée avant l'événement de visite)
let finDerniereDemande = 0;

export function commencerDemande() {
  let resoudre;
  const promesse = new Promise((r) => { resoudre = r; });
  demande = { promesse, resoudre, reclamee: false };
  return demande;
}

export function terminerDemande(d, resultat) {
  d.resoudre(resultat);
  if (demande === d) demande = null;
  finDerniereDemande = Date.now();
}

/** Un événement de visite arrive : s'il y a une demande en cours, la scène prendra sa réponse. */
export function reclamer() {
  if (demande) demande.reclamee = true;
  return demande;
}

/** Réponse arrivée avant l'événement de visite : on la garde pour la prochaine présentation. */
export function annoncer(texte) {
  annonce = texte || "";
}

/** La visite vient-elle d'être changée par une demande (pour éviter un message en double) ? */
export function vientDuneDemande() {
  return Boolean(demande) || Date.now() - finDerniereDemande < 2500;
}

/** Introduction à dire avant la présentation de l'invention. */
export async function introduction(d) {
  let texte = annonce;
  annonce = "";
  if (d) {
    const r = await Promise.race([d.promesse, attendre(10000).then(() => null)]);
    if (r?.visite && r.reponse) texte = r.reponse;
  }
  return texte;
}
