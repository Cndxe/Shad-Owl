// Comprendre une demande du visiteur, SANS rien exécuter (module pur, testable avec `npm test`).
//
//   interpreter("Parle-moi du vaccin", { inventions, visite }) -> une action :
//     { type: "lancer", filtres, titre, mode }      lancer une visite (mode : invention | annee | categorie | periode | futur…)
//     { type: "aller_a", id }                        aller à une invention de la visite en cours
//     { type: "piloter", action }                    suivant | precedent | terminer
//     { type: "hors_musee", message }                année ou période en dehors de 2006-2046
//     { type: "inconnu", message }                   rien compris
//
// Les 4 façons de demander une visite : par invention, par année, par catégorie, par période.

export const ANNEE_MIN = 2006;
export const ANNEE_MAX = 2046;

export const normaliser = (s) =>
  String(s).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[’']/g, " ").replace(/\s+/g, " ").trim();

// Mots qui mènent à chaque catégorie (comparés mot à mot, sans accents)
export const SYNONYMES = {
  "Intelligence artificielle": ["ia", "ai", "intelligence artificielle", "chatbot", "neurone", "neurones"],
  "Santé": ["sante", "medecine", "medical", "medicale", "medicales", "maladie", "maladies", "soigner", "soins", "hopital", "genetique"],
  "Numérique": ["numerique", "informatique", "internet", "ordinateur", "ordinateurs", "smartphone", "smartphones", "telephone", "web"],
  "Espace": ["espace", "spatial", "spatiale", "astronomie", "etoile", "etoiles", "planete", "planetes", "univers", "cosmos"],
  "Énergie": ["energie", "energies", "electricite", "batterie", "batteries"],
  "Robotique": ["robot", "robots", "robotique", "humanoide", "humanoides"],
  "Transports": ["transport", "transports", "voiture", "voitures", "vehicule", "vehicules", "mobilite"],
  "Ville & habitat": ["ville", "villes", "maison", "maisons", "habitat", "logement", "urbain"],
};

// Mots qui ne désignent jamais une invention
const MOTS_VIDES = new Set([
  "parle", "parlez", "moi", "nous", "montre", "montrez", "voir", "va", "vas", "aller", "allons", "allez", "veux", "voudrais",
  "peux", "pouvez", "tu", "vous", "dis", "raconte", "explique", "presente", "presentez", "visite", "visiter", "fais", "faites",
  "lance", "lancer", "les", "des", "une", "sur", "pour", "avec", "dans", "quoi", "comment", "quel", "quelle", "quels", "quelles",
  "cette", "cet", "est", "sont", "plus", "tout", "tous", "invention", "inventions", "invente", "inventes", "musee", "decouvrir",
  "bonjour", "salut", "merci", "truc", "trucs", "chose", "choses", "permet", "permettent", "nouvelle", "generation",
  "premiere", "premier", "entre", "annee", "annees", "periode", "depuis", "jusqu", "partir", "apres", "avant", "qu", "que",
  "qui", "ont", "etait", "etaient", "fait", "faire", "aux", "par", "theme", "salle", "salles", "categorie",
]);

const singulier = (m) => (m.length > 3 && /[sx]$/.test(m) ? m.slice(0, -1) : m);
const contientMot = (texte, mot) => new RegExp(`(^|[^a-z0-9])${mot}([^a-z0-9]|$)`).test(texte);

export function categorieDite(t) {
  return Object.entries(SYNONYMES).find(([, mots]) => mots.some((m) => contientMot(t, m)))?.[0];
}

const MOTS_DE_CATEGORIE = new Set(Object.values(SYNONYMES).flat().flatMap((m) => m.split(" ")).map(singulier));
const extraireMots = (t) =>
  t.split(/[^a-z0-9]+/).filter((m) => m.length >= 3 && !MOTS_VIDES.has(m) && !/^\d+$/.test(m)).map(singulier);

/**
 * Inventions visées par les mots importants de la phrase.
 * 1. Une invention qui contient plusieurs mots dits ("voiture autonome", "robot assistant médical") gagne.
 * 2. Sinon on cherche avec les mots qui ne sont pas des thèmes : dans le nom, puis dans la description.
 */
export function chercherParMots(t, inventions) {
  const tous = extraireMots(t);
  const dansNom = (i, m) => normaliser(i.nom).includes(m) || i.id.includes(m);
  if (tous.length >= 2) {
    const scores = inventions.map((i) => ({ i, score: tous.filter((m) => dansNom(i, m)).length }));
    const meilleur = Math.max(0, ...scores.map((s) => s.score));
    const premiers = scores.filter((s) => s.score === meilleur);
    if (meilleur >= 2 && premiers.length === 1) return { trouvees: [premiers[0].i], parNom: true, mots: tous };
  }
  const mots = tous.filter((m) => !MOTS_DE_CATEGORIE.has(m));
  if (!mots.length) return { trouvees: [], parNom: false, mots };
  const parNom = inventions.filter((i) => mots.some((m) => dansNom(i, m)));
  if (parNom.length) return { trouvees: parNom, parNom: true, mots };
  return { trouvees: inventions.filter((i) => mots.some((m) => normaliser(i.description).includes(m))), parNom: false, mots };
}

/** Années écrites en chiffres (on accepte toutes les années pour pouvoir dire « hors du musée »). */
export function anneesDites(t) {
  return [...t.matchAll(/(^|[^0-9])(1[0-9]{3}|2[0-9]{3})(?![0-9])/g)].map((m) => Number(m[2]));
}

export function interpreter(texte, { inventions = [], visite = null } = {}) {
  const t = normaliser(texte);
  if (!t) return { type: "inconnu", message: "Dites-moi ce que vous aimeriez découvrir." };

  const annees = anneesDites(t);
  const categorie = categorieDite(t);
  const futur = /(futur|imagin|demain|fictif|fictive|prochaines? annees)/.test(t);
  const reel = !futur && /(reelles?|reels?|existent|aujourd hui|vraies?)/.test(t);
  const visiteActive = Boolean(visite?.active);

  // ---- Pilotage d'une visite en cours ("suivante", "reviens", "termine") ----
  if (visiteActive && !annees.length) {
    if (/(^| )(suivante?|continue|continuer|avance|avancer|ensuite|on continue)( |$)/.test(t)) return { type: "piloter", action: "suivant" };
    if (/(^| )(precedente?|reviens|revenir|retour|recule|reculer|en arriere)( |$)/.test(t)) return { type: "piloter", action: "precedent" };
    if (/(^| )(termine|terminer|arrete|arreter|stop|fin de la visite|quitter)( |$)/.test(t)) return { type: "piloter", action: "terminer" };
  }

  // ---- Par année / par période ----
  if (annees.length) {
    let debut, fin;
    if (annees.length >= 2) { debut = Math.min(...annees); fin = Math.max(...annees); }
    else if (/(avant|jusqu)/.test(t)) { debut = ANNEE_MIN; fin = annees[0]; }
    else if (/(apres|depuis|a partir)/.test(t)) { debut = annees[0]; fin = ANNEE_MAX; }
    else {
      const a = annees[0];
      if (a < ANNEE_MIN || a > ANNEE_MAX) {
        return { type: "hors_musee", message: `Mon musée couvre les années ${ANNEE_MIN} à ${ANNEE_MAX} : je n'ai rien pour ${a}. Essayez par exemple ${a < ANNEE_MIN ? ANNEE_MIN : ANNEE_MAX}.` };
      }
      const filtres = { annee: a };
      if (categorie) filtres.categorie = categorie;
      return { type: "lancer", mode: "annee", filtres, titre: `Les inventions de ${a}` + (categorie ? ` · ${categorie}` : "") };
    }
    const d = Math.max(debut, ANNEE_MIN), f = Math.min(fin, ANNEE_MAX);
    if (d > f) {
      return { type: "hors_musee", message: `Mon musée couvre les années ${ANNEE_MIN} à ${ANNEE_MAX} : rien entre ${debut} et ${fin}. Voulez-vous la grande visite de ${ANNEE_MIN} à ${ANNEE_MAX} ?` };
    }
    const filtres = { periodeDebut: d, periodeFin: f };
    if (categorie) filtres.categorie = categorie;
    if (futur) filtres.fictive = true;
    if (reel) filtres.fictive = false;
    return {
      type: "lancer", mode: "periode", filtres,
      titre: `De ${d} à ${f}` + (categorie ? ` · ${categorie}` : ""),
      ajuste: d !== debut || f !== fin ? `Mon musée commence en ${ANNEE_MIN} et s'arrête en ${ANNEE_MAX}.` : undefined,
    };
  }

  // ---- Par invention ("parle-moi du vaccin", "l'iPhone") ----
  const { trouvees, parNom, mots } = chercherParMots(t, inventions);
  const themeSeul = categorie && !parNom; // "la santé", "les robots" = un thème ; "le robot assistant médical" = une invention
  if (trouvees.length && !themeSeul) {
    const cibles = parNom ? trouvees : trouvees.slice(0, 1);
    if (cibles.length === 1) {
      const i = cibles[0];
      if (visiteActive && visite.etapes?.some((e) => e.id === i.id)) return { type: "aller_a", id: i.id };
      return { type: "lancer", mode: "invention", filtres: { nom: i.id }, titre: i.nom };
    }
    const commun = mots.find((m) => cibles.every((i) => normaliser(i.nom).includes(m)));
    if (commun) return { type: "lancer", mode: "invention", filtres: { nom: commun }, titre: `Autour de « ${commun} »` };
    return { type: "lancer", mode: "invention", filtres: { nom: cibles[0].id }, titre: cibles[0].nom };
  }

  // ---- Par catégorie (et/ou réelles / imaginées) ----
  if (categorie || futur || reel) {
    const filtres = {};
    if (categorie) filtres.categorie = categorie;
    if (futur) filtres.fictive = true;
    if (reel) filtres.fictive = false;
    const titre = [categorie ?? "Le musée", futur ? "du futur" : reel ? "réel" : ""].filter(Boolean).join(" ");
    return { type: "lancer", mode: categorie ? "categorie" : "futur", filtres, titre };
  }

  if (/(tout|grande visite|tout le musee|commence|commencer|depuis le debut)/.test(t)) {
    return { type: "lancer", mode: "tout", filtres: {}, titre: "La grande visite" };
  }

  return {
    type: "inconnu",
    message: "Je n'ai pas trouvé. Dites-moi une invention, un thème comme la santé, une année comme 2016, ou une période comme entre 2010 et 2020.",
  };
}
