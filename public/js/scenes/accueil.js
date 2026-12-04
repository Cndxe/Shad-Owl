// Scène d'accueil : demande écrite ou vocale, filtres rapides, mode sans IA, "Découvrir le musée".

import { api } from "../api.js";
import { assistant } from "../assistant.js";
import { voix } from "../voix.js";
import { dire } from "../ui/chouette.js";
import { initialiserFiltres } from "../ui/filtres.js";
import { traiterDemande, ecouterEtTraiter } from "../ui/dialogue.js";

const CLE_SANS_IA = "shadowl.modeSansIA";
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

    // Filtres rapides et "Découvrir le musée" : on lance directement la visite
    const lancer = async (filtres, titre) => {
      try {
        const etat = await api.lancerVisite(filtres, titre);
        dire(`Hou hou ! Suivez-moi, ${etat.total} ${etat.total > 1 ? "inventions" : "invention"} au programme.`);
      } catch (e) {
        dire(`Hou hou… ${e.message}`);
      }
    };
    initialiserFiltres(lancer);
    document.getElementById("decouvrir").addEventListener("click", () => lancer({}, "La grande visite du musée"));

    // Mode sans IA (mémorisé dans ce navigateur)
    const boutonSansIA = document.getElementById("bouton-sans-ia");
    const appliquer = (actif) => {
      assistant.definirModeSansIA(actif);
      boutonSansIA.setAttribute("aria-pressed", String(actif));
      document.body.classList.toggle("sans-ia", actif);
    };
    let memorise = false;
    try { memorise = localStorage.getItem(CLE_SANS_IA) === "1"; } catch {}
    appliquer(memorise);
    boutonSansIA.addEventListener("click", () => {
      const actif = boutonSansIA.getAttribute("aria-pressed") !== "true";
      appliquer(actif);
      try { localStorage.setItem(CLE_SANS_IA, actif ? "1" : "0"); } catch {}
      dire(actif
        ? "Mode sans IA : je comprends vos demandes avec des règles simples, rien n'est envoyé à une IA."
        : "Mode IA réactivé : je vous réponds avec mon intelligence artificielle.");
    });
  },
};
