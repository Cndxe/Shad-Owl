// Gestionnaire de scènes : une seule scène visible à la fois, et une transition entre deux.
//
//   enregistrerScene("invention", { entrer, mettreAJour, sortir })
//   await allerA("invention", etatVisite)
//
// - entrer(donnees)      : appelé AVANT la transition, pour remplir la scène qui arrive
// - apresEntree(donnees) : appelé APRÈS la transition, quand la scène est visible (ex. faire parler Shad'Owl)
// - mettreAJour(donnees) : appelé si on demande la scène déjà affichée (ex. étape suivante)
// - sortir()             : appelé APRÈS la transition, sur la scène qui part
//
// La transition elle-même est choisie dans js/transitions.js selon le couple (départ, arrivée).

import { trouverTransition } from "./transitions.js";

const scenes = new Map();
let courante = null;
let enCours = Promise.resolve();

// Seulement les <section> de #scenes : <body data-scene> indique la scène courante et ne doit jamais être pris pour une scène.
const element = (nom) => document.querySelector(`#scenes > [data-scene="${nom}"]`);

export function enregistrerScene(nom, cycle = {}) {
  if (!element(nom)) throw new Error(`Aucune <section data-scene="${nom}"> dans la page.`);
  scenes.set(nom, cycle);
}

export function sceneCourante() {
  return courante;
}

/** Affiche une scène sans transition (au démarrage). */
export function demarrerSur(nom, donnees) {
  for (const s of document.querySelectorAll("#scenes > [data-scene]")) s.hidden = s.dataset.scene !== nom;
  courante = nom;
  scenes.get(nom)?.entrer?.(donnees);
  document.body.dataset.scene = nom;
}

/** Va vers une scène. Les appels rapprochés sont mis en file pour ne jamais croiser deux transitions. */
export function allerA(nom, donnees) {
  enCours = enCours.then(() => changer(nom, donnees)).catch((e) => console.error("[scenes]", e));
  return enCours;
}

async function changer(nom, donnees) {
  const cycle = scenes.get(nom);
  if (!cycle) throw new Error(`Scène inconnue : ${nom}`);

  if (nom === courante) {
    await cycle.mettreAJour?.(donnees);
    return;
  }

  const de = courante;
  await cycle.entrer?.(donnees);
  document.body.dataset.transition = `${de}>${nom}`;

  const transition = trouverTransition(de, nom);
  await transition({ de: element(de), vers: element(nom), nomDe: de, nomVers: nom, donnees });

  delete document.body.dataset.transition;
  document.body.dataset.scene = nom;
  courante = nom;
  await scenes.get(de)?.sortir?.();
  await cycle.apresEntree?.(donnees);
}
