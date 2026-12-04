// Point d'entrée de la page : chargement, scènes, écoute de la visite.
//
// Architecture (public/js) :
//   main.js            ← ici : branche tout ensemble
//   scenes.js          gestionnaire de scènes (une visible à la fois)
//   transitions.js     animations entre scènes (accueil -> invention à remplacer ici)
//   visite.js          écoute en direct de la visite (SSE)
//   assistant.js       comprend les demandes (chatbot /api/assistant, sinon règles locales)
//   voix.js            micro et voix du navigateur
//   api.js             appels au serveur
//   scenes/*.js        une scène = un module { entrer, mettreAJour, sortir }
//   ui/*.js            éléments partagés (chouette, bulle, filtres)

import { enregistrerScene, demarrerSur, allerA, sceneCourante } from "./scenes.js";
import { ecouterVisite, surVisite } from "./visite.js";
import { initialiserChouette, dire } from "./ui/chouette.js";
import { reclamer, vientDuneDemande } from "./ui/conversation.js";
import { sceneAccueil } from "./scenes/accueil.js";
import { sceneInvention } from "./scenes/invention.js";

// ---------- Scènes ----------
enregistrerScene("accueil", sceneAccueil);
enregistrerScene("invention", sceneInvention);
demarrerSur("accueil");

// ---------- Visite : d'où que vienne l'action (chatbot, MCP, bouton), la page suit ----------
// _demande : la demande du visiteur en cours, dont la réponse servira d'introduction (une seule prise de parole)
surVisite("lancee", (etat) => allerA("invention", { ...etat, _demande: reclamer() }));
surVisite("etape", (etat) => allerA("invention", { ...etat, _demande: reclamer() }));
surVisite("terminee", () => {
  if (sceneCourante() !== "accueil") allerA("accueil");
  if (!vientDuneDemande()) dire("La visite est terminée. Que voulez-vous découvrir maintenant ?");
});
ecouterVisite();

// ---------- Décor vivant ----------
initialiserChouette();

// ---------- Fin du chargement : image du décor prête + durée minimale pour profiter du loader ----------
const imageDecor = document.getElementById("decor-image");
const imagePrete = imageDecor.complete ? Promise.resolve() : new Promise((r) => {
  imageDecor.addEventListener("load", r, { once: true });
  imageDecor.addEventListener("error", r, { once: true });
});
const policesPretes = document.fonts?.ready ?? Promise.resolve();
const dureeMini = new Promise((r) => setTimeout(r, 1400));

Promise.all([imagePrete, policesPretes, dureeMini]).then(() => {
  document.getElementById("chargement").classList.add("fini");
  document.body.classList.add("pret");
  setTimeout(() => dire("Hou hou ! Bienvenue au musée. Que voulez-vous découvrir ?", 6000), 1100);
});
