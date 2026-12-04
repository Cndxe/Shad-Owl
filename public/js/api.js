// Appels au serveur Shad'Owl (src/server.ts). Un seul endroit à modifier si une route change.

async function requete(url, options = {}) {
  const reponse = await fetch(url, {
    headers: { "Content-Type": "application/json" },
    ...options,
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
  const donnees = await reponse.json().catch(() => ({}));
  if (!reponse.ok) {
    const erreur = new Error(donnees.erreur || `Erreur ${reponse.status}`);
    erreur.statut = reponse.status;
    throw erreur;
  }
  return donnees;
}

let cacheInventions = null;

// Identifiant de conversation (pour que Shad'Owl se souvienne des derniers échanges de cet onglet)
function idSession() {
  try {
    let id = sessionStorage.getItem("shadowl.session");
    if (!id) { id = crypto.randomUUID(); sessionStorage.setItem("shadowl.session", id); }
    return id;
  } catch {
    return (idSession.secours ??= Math.random().toString(36).slice(2));
  }
}

export const api = {
  /** Toutes les inventions du musée (mises en cache). */
  async inventions() {
    cacheInventions ??= requete("/api/inventions");
    return cacheInventions;
  },

  categories: () => requete("/api/categories"),
  etatVisite: () => requete("/api/visite"),

  /** filtres : { nom, annee, categorie, periodeDebut, periodeFin, fictive } */
  /** depart (optionnel) : id de l'invention par laquelle commencer */
  lancerVisite: (filtres, titre, depart) => requete("/api/visite/lancer", { method: "POST", body: { filtres, titre, depart } }),

  /** action : "suivant" | "precedent" | "aller_a" | "terminer" */
  piloterVisite: (action, id) => requete("/api/visite/piloter", { method: "POST", body: { action, id } }),

  /**
   * Chatbot Shad'Owl (LLM + MCP). Route à créer côté serveur : POST /api/assistant { texte }
   * qui renvoie { reponse }. Tant qu'elle n'existe pas, l'appel échoue (404) et
   * js/assistant.js bascule sur la compréhension locale.
   */
  assistant: (texte) => requete("/api/assistant", { method: "POST", body: { texte, session: idSession() } }),
};
