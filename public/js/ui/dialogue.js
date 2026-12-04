// Parler avec Shad'Owl, depuis n'importe quelle scène (champ texte de l'accueil, micro, guide de la visite).

import { assistant } from "../assistant.js";
import { voix } from "../voix.js";
import { dire, ecoute, acquiescer } from "./chouette.js";

/** Envoie une demande à Shad'Owl et affiche (et dit, si on lui a parlé) sa réponse. */
export async function traiterDemande(texte, aVoixHaute = false) {
  dire("Hou hou… je réfléchis.", 0);
  const { reponse } = await assistant.demander(texte);
  acquiescer();
  dire(reponse);
  if (aVoixHaute) {
    voix.narration = true; // le visiteur parle : Shad'Owl lira aussi les inventions
    await voix.parler(reponse);
  }
}

/** Écoute le micro puis traite la demande. `champ` (optionnel) affiche ce qui a été compris. */
export async function ecouterEtTraiter(champ) {
  if (!voix.reconnaissanceDisponible) {
    champ?.focus();
    dire("Hou hou… le micro ne marche pas dans ce navigateur. Écrivez-moi votre demande.");
    return;
  }
  voix.taire();
  ecoute(true);
  dire("Hou hou ! Je vous écoute…", 0);
  try {
    const texte = await voix.ecouter();
    if (champ) champ.value = texte;
    ecoute(false);
    await traiterDemande(texte, true);
    if (champ) champ.value = "";
  } catch (err) {
    ecoute(false);
    dire(`Hou hou… ${err.message}`);
  }
}
