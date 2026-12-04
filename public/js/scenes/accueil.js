// Scène d'accueil : demande écrite ou vocale, filtres rapides.

import { api } from "../api.js";
import { voix } from "../voix.js";
import { dire } from "../ui/chouette.js";
import { initialiserFiltres } from "../ui/filtres.js";
import { traiterDemande, ecouterEtTraiter } from "../ui/dialogue.js";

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
      try {
        const etat = await api.lancerVisite(filtres, titre);
        dire(`Hou hou ! Suivez-moi, ${etat.total} ${etat.total > 1 ? "inventions" : "invention"} au programme.`);
      } catch (e) {
        dire(`Hou hou… ${e.message}`);
      }
    };
    initialiserFiltres(lancer);
  },
};
