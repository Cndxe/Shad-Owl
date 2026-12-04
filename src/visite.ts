// État de la visite en cours + diffusion des changements vers les navigateurs.
// Les outils MCP d'action modifient cet état ; la page de visite l'écoute (SSE, voir server.ts).
import { EventEmitter } from "node:events";
import { rechercherInventions, detailsInvention, type Filtres, type Invention } from "./inventions.js";

export type ActionPilotage = "suivant" | "precedent" | "aller_a" | "terminer";

export interface EtatVisite {
  active: boolean;
  titre: string;
  index: number; // position de l'invention affichée (0 = première)
  total: number;
  invention: Invention | null; // invention affichée en ce moment
  etapes: { id: string; nom: string; annee: number; fictive: boolean }[];
}

export interface EvenementVisite {
  type: "visite_lancee" | "etape" | "visite_terminee";
  etat: EtatVisite;
}

// Une seule visite partagée : suffisant pour la démo (un écran, un visiteur).
let titre = "";
let etapes: Invention[] = [];
let index = 0;
let active = false;

export const evenements = new EventEmitter();
evenements.setMaxListeners(100);

export function etatVisite(): EtatVisite {
  return {
    active,
    titre,
    index,
    total: etapes.length,
    invention: active ? etapes[index] ?? null : null,
    etapes: etapes.map(({ id, nom, annee, fictive }) => ({ id, nom, annee, fictive })),
  };
}

function diffuser(type: EvenementVisite["type"]): EtatVisite {
  const etat = etatVisite();
  evenements.emit("visite", { type, etat } satisfies EvenementVisite);
  return etat;
}

/** `departId` : commencer la visite directement sur cette invention (ex. "montre-moi l'iPhone"). */
export function lancerVisite(filtres: Filtres, titreVisite?: string, departId?: string): EtatVisite {
  const trouvees = rechercherInventions(filtres);
  if (trouvees.length === 0) {
    throw new Error("Aucune invention ne correspond à ces critères : la visite n'a pas été lancée.");
  }
  etapes = trouvees;
  index = departId ? Math.max(0, trouvees.findIndex((i) => i.id === departId)) : 0;
  active = true;
  titre = titreVisite?.trim() || "Visite guidée par Shad'Owl";
  return diffuser("visite_lancee");
}

export function piloterVisite(action: ActionPilotage, id?: string): EtatVisite {
  if (!active) throw new Error("Aucune visite en cours : lance d'abord une visite avec lancer_visite.");

  switch (action) {
    case "suivant":
      if (index >= etapes.length - 1) throw new Error("C'est déjà la dernière invention de la visite.");
      index++;
      break;
    case "precedent":
      if (index === 0) throw new Error("C'est déjà la première invention de la visite.");
      index--;
      break;
    case "aller_a": {
      if (!id) throw new Error("L'action aller_a demande l'id de l'invention.");
      const position = etapes.findIndex((i) => i.id === id);
      if (position === -1) {
        const existe = detailsInvention(id);
        throw new Error(
          existe
            ? `'${existe.nom}' existe mais ne fait pas partie de cette visite.`
            : `Aucune invention avec l'id '${id}'.`
        );
      }
      index = position;
      break;
    }
    case "terminer":
      active = false;
      return diffuser("visite_terminee");
  }
  return diffuser("etape");
}
