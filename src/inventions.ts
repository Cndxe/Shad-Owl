// Fonctions métier : elles lisent les données et ne savent rien du MCP.
// On peut les tester seules, le serveur MCP n'est qu'une couche par-dessus.
import data from "./data/inventions.json" with { type: "json" };

export interface Invention {
  id: string;
  nom: string;
  annee: number; // toujours entre 2006 et 2046
  categorie: string;
  fictive: boolean; // true = invention imaginée (à partir de 2026)
  description: string;
  image: string;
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
export const PREMIERE_ANNEE_FICTIVE = 2026; // avant : uniquement du réel

const inventions: Invention[] = data as Invention[];

// "Écriture" et "ecriture" doivent correspondre.
const normaliser = (s: string) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

export function rechercherInventions(f: Filtres = {}): Invention[] {
  return inventions
    .filter((i) => !f.nom || normaliser(i.nom).includes(normaliser(f.nom)) || i.id === normaliser(f.nom))
    .filter((i) => f.annee === undefined || i.annee === f.annee)
    .filter((i) => !f.categorie || normaliser(i.categorie) === normaliser(f.categorie))
    .filter((i) => f.periodeDebut === undefined || i.annee >= f.periodeDebut)
    .filter((i) => f.periodeFin === undefined || i.annee <= f.periodeFin)
    .filter((i) => f.fictive === undefined || i.fictive === f.fictive)
    .sort((a, b) => a.annee - b.annee);
}

export function detailsInvention(id: string): Invention | undefined {
  return inventions.find((i) => i.id === id);
}

export function listerCategories(): { categorie: string; nombre: number }[] {
  const compte = new Map<string, number>();
  for (const i of inventions) compte.set(i.categorie, (compte.get(i.categorie) ?? 0) + 1);
  return [...compte].map(([categorie, nombre]) => ({ categorie, nombre }));
}

// Garde-fous : le musée ne couvre que 2006-2046,
// tout ce qui est avant 2026 est réel, tout ce qui est à partir de 2026 est imaginé.
const malClassees = inventions.filter((i) => i.fictive !== i.annee >= PREMIERE_ANNEE_FICTIVE);
if (malClassees.length > 0) {
  throw new Error(`Réel/fictif incohérent avec l'année : ${malClassees.map((i) => i.id).join(", ")}`);
}
const horsBornes = inventions.filter((i) => i.annee < ANNEE_MIN || i.annee > ANNEE_MAX);
if (horsBornes.length > 0) {
  throw new Error(`Inventions hors de ${ANNEE_MIN}-${ANNEE_MAX} : ${horsBornes.map((i) => i.id).join(", ")}`);
}
