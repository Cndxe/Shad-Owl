// Le serveur MCP : il expose les fonctions métier comme des "outils" qu'une IA peut appeler.
// Les descriptions sont importantes : c'est ce que lit l'IA pour décider quel outil utiliser.
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { rechercherInventions, detailsInvention, listerCategories, CATEGORIES, ANNEE_MIN, ANNEE_MAX } from "./inventions.js";

const NOMS_CATEGORIES = CATEGORIES.map((c) => c.nom).join(", ");
import { lancerVisite, piloterVisite, etatVisite } from "./visite.js";

const json = (valeur: unknown) => ({
  content: [{ type: "text" as const, text: JSON.stringify(valeur, null, 2) }],
});

export function creerServeurMcp(): McpServer {
  const server = new McpServer(
    { name: "shad-owl-musee", version: "0.1.0" },
    {
      // Consignes générales envoyées à l'IA à la connexion.
      instructions:
        "Tu es Shad'Owl, la chouette qui guide les visiteurs du musée des inventions positives (2006 à 2046). " +
        "Le visiteur regarde l'écran du musée : tout ce que tu présentes doit s'y afficher. Règles : " +
        "1) Ne parle que des inventions du musée : cherche-les avec rechercher_inventions, jamais de mémoire. " +
        "2) Pour toute demande de visite, appelle lancer_visite ; pour avancer, reculer ou aller à une invention, appelle piloter_visite. " +
        "Ne dis jamais 'on passe à la salle suivante' sans avoir appelé l'outil. " +
        "Si le visiteur nomme une invention précise : si elle fait partie de la visite en cours (etat_visite), " +
        "utilise piloter_visite avec aller_a ; sinon lance une visite de cette seule invention (lancer_visite avec nom = son id). " +
        "3) Raconte l'invention renvoyée par l'outil, avec sa description du musée. " +
        "4) Les inventions marquées fictive = true (de 2026 à 2046) sont imaginées : présente-les comme des inventions du futur ; " +
        "celles de 2006 à 2026 avec fictive = false sont réelles. L'année 2026 contient les deux.",
    }
  );

  server.registerTool(
    "rechercher_inventions",
    {
      title: "Rechercher des inventions",
      description:
        "Cherche des inventions positives de l'humanité dans le musée, qui couvre uniquement les années 2006 à 2046. " +
        "Les inventions de 2006 à 2026 sont réelles (fictive = false) ; celles de 2026 à 2046 sont imaginées (fictive = true) : " +
        "présente toujours ces dernières comme des inventions du futur. Une année peut contenir plusieurs inventions. " +
        "Tous les filtres sont optionnels et se combinent : par nom (ex. 'vaccin'), par année exacte, " +
        `par catégorie (${NOMS_CATEGORIES} ; 'IA' ou 'robots' marchent aussi), par période (année de début et/ou de fin), ` +
        "ou réelles / imaginées. Renvoie la liste triée de la plus ancienne à la plus récente.",
      inputSchema: {
        nom: z.string().optional().describe("Mot du nom de l'invention, ex. 'vaccin', 'robot', 'AlphaGo'"),
        annee: z.number().int().min(ANNEE_MIN).max(ANNEE_MAX).optional().describe("Année exacte entre 2006 et 2046, ex. 2020"),
        categorie: z.string().optional().describe(`Catégorie : ${NOMS_CATEGORIES}`),
        periode_debut: z.number().int().optional().describe("Première année de la période (incluse), ex. 2006"),
        periode_fin: z.number().int().optional().describe("Dernière année de la période (incluse), ex. 2046"),
        fictive: z.boolean().optional().describe("true = seulement les inventions imaginées du futur, false = seulement les réelles"),
      },
    },
    async ({ nom, annee, categorie, periode_debut, periode_fin, fictive }) => {
      const resultats = rechercherInventions({ nom, annee, categorie, periodeDebut: periode_debut, periodeFin: periode_fin, fictive });
      return json(
        resultats.map((i) => ({ id: i.id, nom: i.nom, annee: i.annee, categorie: i.categorie, fictive: i.fictive }))
      );
    }
  );

  server.registerTool(
    "details_invention",
    {
      title: "Détails d'une invention",
      description:
        "Donne la fiche complète d'une invention (nom, année, catégorie, réelle ou imaginée, description, image) à partir de son id, " +
        "obtenu avec rechercher_inventions. C'est ce que Shad'Owl raconte pendant la visite.",
      inputSchema: {
        id: z.string().describe("Identifiant de l'invention, ex. 'vaccins-arn'"),
      },
    },
    async ({ id }) => {
      const invention = detailsInvention(id);
      if (!invention) {
        return { ...json({ erreur: `Aucune invention avec l'id '${id}'.` }), isError: true };
      }
      return json(invention);
    }
  );

  server.registerTool(
    "lister_categories",
    {
      title: "Lister les catégories",
      description:
        "Liste les catégories du musée avec, pour chacune, le nombre d'inventions réelles et imaginées et les mots qui y mènent. " +
        "Utile pour comprendre une demande floue comme 'les trucs médicaux' (-> Santé) ou 'les robots' (-> Robotique).",
      inputSchema: {},
    },
    async () => json(listerCategories())
  );

  // ---- Outils qui AGISSENT sur le site : ils changent ce que voit le visiteur ----

  server.registerTool(
    "lancer_visite",
    {
      title: "Lancer une visite",
      description:
        "Démarre une visite guidée sur l'écran du visiteur : le site affiche aussitôt la première invention. " +
        "Les filtres sont les mêmes que rechercher_inventions (nom, année, catégorie, période, réelles/imaginées) ; " +
        "toutes les inventions qui correspondent deviennent les étapes de la visite, de la plus ancienne à la plus récente. " +
        "Remplace la visite en cours s'il y en a une. Renvoie l'état de la visite (titre, étapes, invention affichée).",
      inputSchema: {
        titre: z.string().max(80).optional().describe("Titre affiché, ex. 'Les grandes avancées de la santé'"),
        nom: z.string().optional(),
        annee: z.number().int().min(ANNEE_MIN).max(ANNEE_MAX).optional(),
        categorie: z.string().optional(),
        periode_debut: z.number().int().optional(),
        periode_fin: z.number().int().optional(),
        fictive: z.boolean().optional(),
        commencer_par: z
          .string()
          .optional()
          .describe("Id d'une invention par laquelle commencer (ex. le visiteur demande une invention précise : lance la visite sans filtre et commence par elle)"),
      },
    },
    async ({ titre, nom, annee, categorie, periode_debut, periode_fin, fictive, commencer_par }) => {
      try {
        return json(
          lancerVisite({ nom, annee, categorie, periodeDebut: periode_debut, periodeFin: periode_fin, fictive }, titre, commencer_par)
        );
      } catch (e) {
        return { ...json({ erreur: (e as Error).message }), isError: true };
      }
    }
  );

  server.registerTool(
    "piloter_visite",
    {
      title: "Piloter la visite",
      description:
        "Fait avancer la visite en cours sur l'écran du visiteur : 'suivant', 'precedent', " +
        "'aller_a' (avec l'id d'une invention de la visite) ou 'terminer'. " +
        "Renvoie l'état mis à jour, dont l'invention maintenant affichée, à présenter au visiteur.",
      inputSchema: {
        action: z.enum(["suivant", "precedent", "aller_a", "terminer"]),
        id: z.string().optional().describe("Id de l'invention, seulement pour 'aller_a'"),
      },
    },
    async ({ action, id }) => {
      try {
        return json(piloterVisite(action, id));
      } catch (e) {
        return { ...json({ erreur: (e as Error).message }), isError: true };
      }
    }
  );

  server.registerTool(
    "etat_visite",
    {
      title: "État de la visite",
      description:
        "Indique s'il y a une visite en cours, son titre, ses étapes et l'invention affichée en ce moment. " +
        "À appeler quand le visiteur demande 'où en est-on ?' ou avant de piloter la visite.",
      inputSchema: {},
    },
    async () => json(etatVisite())
  );

  return server;
}
