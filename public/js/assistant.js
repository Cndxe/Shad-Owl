// Ce que Shad'Owl fait d'une demande du visiteur (tapée ou dite au micro).
//
// 1. Si le chatbot est configuré (clé API Claude sur le serveur) : POST /api/assistant.
//    Claude lance / pilote la visite avec les outils MCP et renvoie une courte phrase.
// 2. Sinon (ou s'il ne répond pas) : compréhension locale (js/interpretation.js), puis exécution ici.
//
// Renvoie { reponse, visite } :
//   - visite = true  : la visite a changé ; `reponse` est une courte introduction que la scène
//                      invention dira AVEC la présentation de l'invention (une seule prise de parole).
//   - visite = false : `reponse` est à dire telle quelle (question, erreur, fin de visite…).

import { api } from "./api.js";
import { interpreter } from "./interpretation.js";

let chatbotIndisponible = false; // évite de redemander au serveur à chaque phrase quand il n'y a pas de clé

export const assistant = {
  async demander(texte) {
    texte = String(texte ?? "").trim();
    if (!texte) return { reponse: "Dites-moi ce que vous aimeriez découvrir.", visite: false };

    if (!chatbotIndisponible) {
      try {
        const r = await api.assistant(texte);
        if (r?.reponse) return { reponse: r.reponse, visite: Boolean(r.visite) };
      } catch (e) {
        if (e.statut === 503 || e.statut === 404) chatbotIndisponible = true;
        else console.warn("[assistant] chatbot indisponible, compréhension locale utilisée :", e.message);
      }
    }
    return executerLocalement(texte);
  },
};

const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? "s" : ""}`;

async function executerLocalement(texte) {
  const [inventions, visite] = await Promise.all([
    api.inventions().catch(() => []),
    api.etatVisite().catch(() => null),
  ]);
  const action = interpreter(texte, { inventions, visite });

  try {
    switch (action.type) {
      case "piloter": {
        await api.piloterVisite(action.action);
        if (action.action === "terminer") return { reponse: "Merci pour la visite ! Que voulez-vous découvrir maintenant ?", visite: false };
        return { reponse: "", visite: true };
      }
      case "aller_a":
        await api.piloterVisite("aller_a", action.id);
        return { reponse: "", visite: true };

      case "lancer": {
        const etat = await api.lancerVisite(action.filtres, action.titre);
        const n = etat.total;
        const f = action.filtres;
        const intro = {
          invention: n > 1 ? `Voici ${pluriel(n, "invention")} : ${action.titre.toLowerCase()}.` : "",
          annee: `Voici ce qu'on a inventé en ${f.annee}${n > 1 ? ` : ${pluriel(n, "invention")}` : ""}.`,
          categorie: `C'est parti pour la visite ${action.titre} : ${pluriel(n, "invention")}.`,
          periode: `${action.ajuste ? action.ajuste + " " : ""}De ${f.periodeDebut} à ${f.periodeFin} : ${pluriel(n, "invention")}.`,
          futur: `Direction le futur : ${pluriel(n, "invention")} imaginée${n > 1 ? "s" : ""}.`,
          tout: `La grande visite : ${pluriel(n, "invention")}, de 2006 à 2046.`,
        }[action.mode] ?? "";
        return { reponse: intro, visite: true };
      }
      default:
        return { reponse: action.message, visite: false };
    }
  } catch (e) {
    return { reponse: e.message, visite: false };
  }
}
