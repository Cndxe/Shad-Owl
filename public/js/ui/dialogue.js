// Parler avec Shad'Owl, depuis n'importe quelle scène (champ texte de l'accueil, micro, guide de la visite).
//
// Fluidité :
// - une seule prise de parole quand la visite change (voir ui/conversation.js) ;
// - « … » n'apparaît que si la réponse tarde ;
// - ce que dit le visiteur s'affiche en direct ;
// - mode mains libres : après avoir parlé au micro, Shad'Owl réécoute tout seul quand il a fini de parler.
//   Un silence arrête l'écoute ; un clic sur le micro pendant l'écoute la coupe.

import { assistant } from "../assistant.js";
import { voix } from "../voix.js";
import { dire, ecoute, acquiescer } from "./chouette.js";
import { commencerDemande, terminerDemande, annoncer } from "./conversation.js";

let conversationVocale = false;
let champActif = null;

/** Envoie une demande à Shad'Owl. `vocale` : la demande vient du micro (Shad'Owl répond à voix haute). */
export async function traiterDemande(texte, { vocale = false } = {}) {
  const d = commencerDemande();
  const reflexion = setTimeout(() => dire("…", 0), 450);
  let resultat;
  try {
    resultat = await assistant.demander(texte);
  } catch {
    resultat = { reponse: "Je n'ai pas réussi à répondre. Pouvez-vous répéter ?", visite: false };
  } finally {
    clearTimeout(reflexion);
  }
  terminerDemande(d, resultat);
  if (vocale) voix.narration = true;

  if (resultat.visite) {
    // La scène invention dira cette introduction AVEC la présentation de l'invention.
    if (!d.reclamee) annoncer(resultat.reponse);
    return;
  }
  acquiescer();
  dire(resultat.reponse);
  if (vocale) await voix.parler(resultat.reponse);
}

/** Écoute le micro puis traite la demande. `champ` (optionnel) montre ce qui est dit en direct. */
export async function ecouterEtTraiter(champ, { relance = false } = {}) {
  // Deuxième clic pendant l'écoute : on coupe
  if (voix.ecoute) {
    conversationVocale = false;
    voix.arreterEcoute();
    ecoute(false);
    return;
  }
  if (!voix.reconnaissanceDisponible) {
    champ?.focus();
    dire("Le micro ne marche pas dans ce navigateur. Écrivez-moi votre demande.");
    return;
  }

  champActif = champ ?? null;
  conversationVocale = true;
  voix.taire();
  ecoute(true);
  if (!relance) dire("Je vous écoute…", 0);

  // Le champ texte n'est visible qu'à l'accueil ; ailleurs, la transcription va dans la bulle
  const cible = () => (champActif && champActif.offsetParent ? champActif : null);
  try {
    const texte = await voix.ecouter({
      surPartiel: (p) => { const c = cible(); if (c) c.value = p; else dire(`« ${p} »`, 0); },
    });
    ecoute(false);
    const c = cible();
    if (c) c.value = texte; else dire(`« ${texte} »`, 0);
    await traiterDemande(texte, { vocale: true });
    if (c) c.value = "";
  } catch (err) {
    ecoute(false);
    const c = cible();
    if (c) c.value = "";
    conversationVocale = false;
    if (err.code === "arret") return;
    if (err.code === "silence" && relance) return; // personne n'a reparlé : on s'arrête en silence
    dire(err.message);
  }
}

// Mains libres : dès que Shad'Owl a fini de parler, on réécoute
window.addEventListener("shadowl:a-fini-de-parler", () => {
  if (!conversationVocale) return;
  setTimeout(() => {
    if (conversationVocale && !voix.ecoute) ecouterEtTraiter(champActif, { relance: true });
  }, 350);
});
