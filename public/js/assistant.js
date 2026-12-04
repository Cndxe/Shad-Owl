// Ce que Shad'Owl fait d'une demande du visiteur (tapée ou dite au micro).
//
// 1. Mode normal : on envoie la phrase au chatbot (POST /api/assistant, LLM + MCP, à brancher).
//    Le chatbot lance / pilote lui-même la visite via les outils MCP et renvoie sa réponse.
// 2. Si le chatbot n'existe pas encore, ne répond pas, ou en "Mode Sans IA" :
//    compréhension locale par règles simples (catégories, années, "futur", noms d'inventions…).
//
// Dans les deux cas, la page change de scène grâce aux événements de visite (js/visite.js),
// pas ici : ce module ne fait que comprendre et répondre.

import { api } from "./api.js";

let modeSansIA = false;
export const assistant = {
  definirModeSansIA(valeur) { modeSansIA = valeur; },
  get modeSansIA() { return modeSansIA; },

  /** Renvoie { reponse } : le texte que Shad'Owl doit dire. */
  async demander(texte) {
    texte = texte.trim();
    if (!texte) return { reponse: "Hou hou ! Dites-moi ce que vous aimeriez découvrir." };

    if (!modeSansIA) {
      try {
        const { reponse } = await api.assistant(texte);
        if (reponse) return { reponse };
      } catch (e) {
        if (e.statut !== 404) console.warn("[assistant] chatbot indisponible, règles locales utilisées :", e.message);
      }
    }
    return comprendreLocalement(texte);
  },
};

// ------------------------------------------------------------------
// Compréhension locale (sans IA)
// ------------------------------------------------------------------

const normaliser = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

const SYNONYMES = {
  "Santé": ["sante", "medecine", "medical", "maladie", "soigner", "soins", "hopital"],
  "Espace": ["espace", "spatial", "astronomie", "etoile", "planete", "univers", "fusee", "cosmos"],
  "Environnement": ["environnement", "climat", "ecologie", "pollution", "nature", "recyclage", "ocean"],
  "Énergie": ["energie", "electricite", "solaire", "batterie", "fusion"],
  "Accessibilité": ["accessibilite", "handicap", "aveugle", "sourd", "malvoyant", "inclusion"],
  "Savoir": ["savoir", "education", "ecole", "apprendre", "science", "connaissance"],
  "Communication": ["communication", "langue", "traduction", "communiquer"],
  "Alimentation": ["alimentation", "nourriture", "manger", "agriculture", "cuisine"],
};
const MOTS_VIDES = new Set(["parle", "moi", "montre", "visite", "lance", "veux", "voir", "avec", "pour", "dans", "les", "des", "une", "sur", "quoi", "comment", "inventions", "invention", "musee", "decouvrir", "peux", "tu"]);

async function comprendreLocalement(texte) {
  const t = normaliser(texte);

  // Pilotage d'une visite en cours
  const avecAnnee = /\b20\d{2}\b/.test(t);
  const pilotage = avecAnnee ? null :
    /\b(suivante?|apres|continue|avance)\b/.test(t) ? "suivant" :
    /\b(precedente?|avant|retour|recule)\b/.test(t) ? "precedent" :
    /\b(termine|terminer|arrete|stop)\b|fin de la visite/.test(t) ? "terminer" : null;
  if (pilotage) {
    try {
      const etat = await api.piloterVisite(pilotage);
      if (pilotage === "terminer") return { reponse: "Hou hou ! Merci pour la visite, à très bientôt." };
      return { reponse: `Hou hou ! Voici ${etat.invention.nom}, en ${etat.invention.annee}.` };
    } catch (e) {
      return { reponse: e.message };
    }
  }

  const filtres = {};
  const morceaux = [];

  // Réelles / imaginées
  if (/(futur|imagin|demain|fictif|fictive|prochaine)/.test(t)) { filtres.fictive = true; morceaux.push("du futur"); }
  else if (/(reelle|reels|existe|aujourd)/.test(t)) { filtres.fictive = false; morceaux.push("réelles"); }

  // Années
  const annees = [...t.matchAll(/\b(20\d{2})\b/g)].map((m) => Number(m[1]));
  if (annees.length >= 2) {
    filtres.periodeDebut = Math.min(...annees); filtres.periodeFin = Math.max(...annees);
    morceaux.push(`de ${filtres.periodeDebut} à ${filtres.periodeFin}`);
  } else if (annees.length === 1) {
    const a = annees[0];
    if (/(avant|jusqu)/.test(t)) { filtres.periodeFin = a; morceaux.push(`jusqu'en ${a}`); }
    else if (/(apres|depuis|partir)/.test(t)) { filtres.periodeDebut = a; morceaux.push(`à partir de ${a}`); }
    else { filtres.annee = a; morceaux.push(`de ${a}`); }
  }

  // Catégorie
  for (const [categorie, mots] of Object.entries(SYNONYMES)) {
    if (mots.some((m) => t.includes(m))) { filtres.categorie = categorie; morceaux.unshift(`« ${categorie} »`); break; }
  }

  // Nom d'invention (si aucun autre filtre ne suffit)
  if (!filtres.categorie && filtres.annee === undefined) {
    const inventions = await api.inventions().catch(() => []);
    const mots = t.split(/[^a-z0-9]+/).filter((m) => m.length >= 3 && !MOTS_VIDES.has(m));
    const trouvees = inventions.filter((i) => mots.some((m) => normaliser(i.nom).includes(m) || i.id.includes(m)));
    if (trouvees.length === 1) {
      filtres.nom = trouvees[0].id;
      morceaux.splice(0, morceaux.length, trouvees[0].nom);
    } else if (trouvees.length > 1) {
      const commun = mots.find((m) => trouvees.every((i) => normaliser(i.nom).includes(m)));
      if (commun) { filtres.nom = commun; morceaux.unshift(`autour de « ${commun} »`); }
    }
  }

  if (Object.keys(filtres).length === 0) {
    return {
      reponse: "Hou hou… je n'ai pas bien compris. Essayez « la santé », « les inventions du futur », « entre 2010 et 2020 » ou le nom d'une invention.",
    };
  }

  try {
    const etat = await api.lancerVisite(filtres, `Visite ${morceaux.join(" ")}`.trim());
    const n = etat.total;
    return {
      reponse: `Hou hou ! Suivez-moi : ${n} ${n > 1 ? "inventions vous attendent" : "invention vous attend"}. On commence par ${etat.invention.nom}.`,
    };
  } catch (e) {
    return { reponse: `Hou hou… ${e.message}` };
  }
}
