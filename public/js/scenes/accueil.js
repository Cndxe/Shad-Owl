// Scène d'accueil : demande écrite ou vocale, filtres rapides.

import { api } from "../api.js";
import { voix } from "../voix.js";
import { dire } from "../ui/chouette.js";
import { initialiserFiltres } from "../ui/filtres.js";
import { traiterDemande, ecouterEtTraiter } from "../ui/dialogue.js";
import { annoncer } from "../ui/conversation.js";

let initialise = false;

export const sceneAccueil = {
  entrer() {
    document.body.dataset.decor = "accueil";
    if (initialise) return;
    initialise = true;

    const formulaire = document.getElementById("demande");
    const champ = document.getElementById("demande-texte");
    const micro = document.getElementById("micro");

    // Demande écrite ou dite au micro : Shad'Owl répond (voir js/ui/dialogue.js)
    formulaire.addEventListener("submit", (e) => {
      e.preventDefault();
      const texte = champ.value;
      champ.value = "";
      traiterDemande(texte);
    });

    if (!voix.reconnaissanceDisponible) {
      micro.querySelector(".micro-sous-titre").textContent = "micro indisponible ici, écrivez votre demande…";
    }
    micro.addEventListener("click", () => ecouterEtTraiter(champ));

    // Filtres rapides : on lance directement la visite
    const lancer = async (filtres, titre) => {
      annoncer(`C'est parti : ${titre.charAt(0).toLowerCase() + titre.slice(1)}.`); // dit avec la 1re invention
      try {
        await api.lancerVisite(filtres, titre);
      } catch (e) {
        annoncer("");
        dire(e.message);
      }
    };
    initialiserFiltres(lancer);
  },
};
