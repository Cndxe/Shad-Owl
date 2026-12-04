// Écoute en direct de la visite (Server-Sent Events) : chaque fois que Shad'Owl
// (le MCP, le chatbot ou un bouton) change la visite, le serveur prévient la page.

const abonnes = { lancee: [], etape: [], terminee: [] };

/** surVisite("lancee" | "etape" | "terminee", (etat) => …) */
export function surVisite(type, rappel) {
  abonnes[type].push(rappel);
}

const correspondance = { visite_lancee: "lancee", etape: "etape", visite_terminee: "terminee" };

export function ecouterVisite() {
  let premier = true;

  const connecter = () => {
    const flux = new EventSource("/api/visite/evenements");

    flux.addEventListener("visite", (e) => {
      const { type, etat } = JSON.parse(e.data);
      // Le 1er message est l'état actuel envoyé à la connexion, pas une action :
      // on ne change pas de scène pour lui (sinon chaque rechargement relance la visite).
      if (premier) { premier = false; return; }
      for (const rappel of abonnes[correspondance[type]] ?? []) rappel(etat);
    });

    flux.onerror = () => {
      // Le navigateur abandonne si le serveur répond une erreur (ex. redémarrage) : on relance nous-mêmes.
      if (flux.readyState === EventSource.CLOSED) setTimeout(connecter, 2000);
    };
  };

  connecter();
}
