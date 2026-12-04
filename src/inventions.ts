// Fonctions métier : elles lisent les données et ne savent rien du MCP.
// On peut les tester seules, le serveur MCP n'est qu'une couche par-dessus.
import data from "./data/inventions.json" with { type: "json" };

export interface Invention {
  id: string;
  nom: string;
  annee: number;        // entre 2006 et 2046 (plusieurs inventions peuvent partager une année)
  categorie: string;    // une des CATEGORIES ci-dessous
  fictive: boolean;     // false = réelle (2006 à 2026), true = imaginée (2026 à 2046)
  description: string;
  image: string;        // chemin servi par le site : photo (réelle) ou SVG (imaginée)
}

export interface Filtres {
  nom?: string;
  annee?: number;
  categorie?: string;
  periodeDebut?: number;
  periodeFin?: number;
  fictive?: boolean;
}

export const ANNEE_MIN = 2006;
export const ANNEE_MAX = 2046;
export const DERNIERE_ANNEE_REELLE = 2026;   // les inventions réelles vont jusqu'à 2026 inclus
export const PREMIERE_ANNEE_FICTIVE = 2026;  // les inventions imaginées commencent en 2026

// Catégories du musée et les mots qui y mènent (une recherche "ia" ou "robots" doit marcher).
export const CATEGORIES: { nom: string; alias: string[] }[] = [
  { nom: "Intelligence artificielle", alias: ["ia", "ai", "intelligence artificielle", "apprentissage automatique"] },
  { nom: "Santé", alias: ["sante", "medecine", "medical", "biologie", "genetique"] },
  { nom: "Numérique", alias: ["numerique", "informatique", "internet", "digital", "technologie"] },
  { nom: "Espace", alias: ["espace", "spatial", "astronomie", "lune", "cosmos"] },
  { nom: "Énergie", alias: ["energie", "electricite", "batterie", "batteries"] },
  { nom: "Robotique", alias: ["robotique", "robot", "robots", "humanoide"] },
  { nom: "Transports", alias: ["transports", "transport", "voiture", "mobilite"] },
  { nom: "Ville & habitat", alias: ["ville", "villes", "habitat", "maison", "logement", "ville et habitat"] },
];

const inventions: Invention[] = data as Invention[];

// "Santé" et "sante", "Énergie" et "energie" doivent correspondre.
const normaliser = (s: string) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();

/** Nom officiel d'une catégorie à partir de ce que l'utilisateur ou l'IA a écrit ("ia", "sante"…). */
export function resoudreCategorie(saisie: string): string | undefined {
  const s = normaliser(saisie);
  return CATEGORIES.find((c) => normaliser(c.nom) === s || c.alias.includes(s))?.nom;
}

export function rechercherInventions(f: Filtres = {}): Invention[] {
  // Catégorie inconnue = aucun résultat (et pas "tout le musée")
  const categorie = f.categorie ? resoudreCategorie(f.categorie) ?? "\u0000inconnue" : undefined;
  const nom = f.nom ? normaliser(f.nom) : undefined;
  return inventions
    .filter((i) => !nom || normaliser(i.nom).includes(nom) || i.id === nom || i.id.includes(nom))
    .filter((i) => f.annee === undefined || i.annee === f.annee)
    .filter((i) => !categorie || i.categorie === categorie)
    .filter((i) => f.periodeDebut === undefined || i.annee >= f.periodeDebut)
    .filter((i) => f.periodeFin === undefined || i.annee <= f.periodeFin)
    .filter((i) => f.fictive === undefined || i.fictive === f.fictive)
    // ordre chronologique ; à année égale, le réel avant l'imaginé
    .sort((a, b) => a.annee - b.annee || Number(a.fictive) - Number(b.fictive));
}

export function detailsInvention(id: string): Invention | undefined {
  return inventions.find((i) => i.id === id);
}

export function listerCategories(): { categorie: string; nombre: number; reelles: number; imaginees: number; alias: string[] }[] {
  return CATEGORIES.map((c) => {
    const liste = inventions.filter((i) => i.categorie === c.nom);
    return {
      categorie: c.nom,
      nombre: liste.length,
      reelles: liste.filter((i) => !i.fictive).length,
      imaginees: liste.filter((i) => i.fictive).length,
      alias: c.alias,
    };
  }).filter((c) => c.nombre > 0);
}

// ---------------- Garde-fous au démarrage : des données propres ou rien ----------------
const erreurs: string[] = [];
const ids = new Set<string>();
for (const i of inventions) {
  if (ids.has(i.id)) erreurs.push(`id en double : ${i.id}`);
  ids.add(i.id);
  if (i.annee < ANNEE_MIN || i.annee > ANNEE_MAX) erreurs.push(`${i.id} : année ${i.annee} hors de ${ANNEE_MIN}-${ANNEE_MAX}`);
  if (!i.fictive && i.annee > DERNIERE_ANNEE_REELLE) erreurs.push(`${i.id} : invention réelle après ${DERNIERE_ANNEE_REELLE}`);
  if (i.fictive && i.annee < PREMIERE_ANNEE_FICTIVE) erreurs.push(`${i.id} : invention imaginée avant ${PREMIERE_ANNEE_FICTIVE}`);
  if (!CATEGORIES.some((c) => c.nom === i.categorie)) erreurs.push(`${i.id} : catégorie inconnue « ${i.categorie} »`);
  if (!i.image) erreurs.push(`${i.id} : image manquante`);
}
if (erreurs.length > 0) throw new Error(`Données du musée invalides :\n- ${erreurs.join("\n- ")}`);
