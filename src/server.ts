// Point d'entrée : un seul serveur Node qui sert le site ET le point d'entrée MCP (/mcp).
import express from "express";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { creerServeurMcp } from "./mcp.js";
import { repondre } from "./assistant.js";
import { etatVisite, evenements, lancerVisite, piloterVisite, type EvenementVisite, type ActionPilotage } from "./visite.js";
import { rechercherInventions, listerCategories, type Filtres } from "./inventions.js";

const PORT = Number(process.env.PORT ?? 3000);
const racine = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dossierSite = path.join(racine, "public"); // seul ce dossier est servi au navigateur

// Clés secrètes (ElevenLabs…) lues dans .env, jamais envoyées au navigateur
try {
  process.loadEnvFile(path.join(racine, ".env"));
} catch {
  console.log("Pas de fichier .env : voix ElevenLabs désactivée (voix du navigateur utilisée).");
}

const app = express();
app.use(express.json());

// Le site : public/index.html, public/css, public/js, public/assets…
app.use(express.static(dossierSite, { index: "index.html" }));

// MCP en mode "sans session" : chaque requête crée son serveur et son transport.
// Suffisant pour des outils de lecture ; on ajoutera l'état de la visite à côté.
app.post("/mcp", async (req, res) => {
  const server = creerServeurMcp();
  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
  res.on("close", () => {
    transport.close();
    server.close();
  });
  try {
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  } catch (err) {
    console.error("Erreur MCP :", err);
    if (!res.headersSent) {
      res.status(500).json({ jsonrpc: "2.0", error: { code: -32603, message: "Erreur interne" }, id: null });
    }
  }
});

// ---- API pour la page ----

// Données du musée (filtres rapides, compréhension locale)
app.get("/api/inventions", (_req, res) => {
  res.json(rechercherInventions());
});
app.get("/api/categories", (_req, res) => {
  res.json(listerCategories());
});

// Lancer / piloter la visite depuis la page (boutons, filtres, mode sans IA).
// Même effet que les outils MCP lancer_visite / piloter_visite.
const nombre = (v: unknown) => (v === undefined || v === null || v === "" ? undefined : Number(v));
app.post("/api/visite/lancer", (req, res) => {
  const f = req.body?.filtres ?? {};
  const filtres: Filtres = {
    nom: typeof f.nom === "string" ? f.nom.slice(0, 80) : undefined,
    categorie: typeof f.categorie === "string" ? f.categorie.slice(0, 40) : undefined,
    annee: nombre(f.annee),
    periodeDebut: nombre(f.periodeDebut),
    periodeFin: nombre(f.periodeFin),
    fictive: typeof f.fictive === "boolean" ? f.fictive : undefined,
  };
  const titre = typeof req.body?.titre === "string" ? req.body.titre.slice(0, 80) : undefined;
  try {
    const depart = typeof req.body?.depart === "string" ? req.body.depart.slice(0, 80) : undefined;
    res.json(lancerVisite(filtres, titre, depart));
  } catch (e) {
    res.status(400).json({ erreur: (e as Error).message });
  }
});
app.post("/api/visite/piloter", (req, res) => {
  const action = req.body?.action as ActionPilotage;
  if (!["suivant", "precedent", "aller_a", "terminer"].includes(action)) {
    res.status(400).json({ erreur: "Action inconnue." });
    return;
  }
  try {
    res.json(piloterVisite(action, typeof req.body?.id === "string" ? req.body.id : undefined));
  } catch (e) {
    res.status(400).json({ erreur: (e as Error).message });
  }
});

// Voix de Shad'Owl (ElevenLabs) : la page envoie le texte, reçoit un MP3.
// Sans clé : 503, et la page utilise la voix du navigateur.
const cacheVoix = new Map<string, Buffer>(); // évite de repayer les phrases répétées
app.post("/api/voix", async (req, res) => {
  const cle = process.env.ELEVENLABS_API_KEY?.trim();
  if (!cle) {
    res.status(503).json({ erreur: "Voix ElevenLabs non configurée." });
    return;
  }
  const texte = typeof req.body?.texte === "string" ? req.body.texte.trim().slice(0, 500) : "";
  if (!texte) {
    res.status(400).json({ erreur: "Texte manquant." });
    return;
  }
  const voixId = process.env.ELEVENLABS_VOICE_ID?.trim() || "JBFqnCBsd6RMkjVDRZzb";
  const modele = process.env.ELEVENLABS_MODEL?.trim() || "eleven_flash_v2_5";
  const cleCache = `${voixId}|${modele}|${texte}`;
  try {
    let audio = cacheVoix.get(cleCache);
    if (!audio) {
      const r = await fetch(
        `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voixId)}?output_format=mp3_44100_128`,
        {
          method: "POST",
          headers: { "xi-api-key": cle, "Content-Type": "application/json", Accept: "audio/mpeg" },
          body: JSON.stringify({ text: texte, model_id: modele }),
        }
      );
      if (!r.ok) {
        const brut = await r.text().catch(() => "");
        let code = "";
        try { code = JSON.parse(brut)?.detail?.status ?? ""; } catch {}
        console.error(`ElevenLabs a répondu ${r.status} ${code} :`, brut.slice(0, 300));
        // statut + code d'erreur ElevenLabs (ex. invalid_api_key, quota_exceeded) pour diagnostiquer, sans secret
        res.status(502).json({ erreur: "La voix ElevenLabs n'a pas répondu.", elevenlabs: { statut: r.status, code } });
        return;
      }
      audio = Buffer.from(await r.arrayBuffer());
      if (cacheVoix.size >= 100) cacheVoix.delete(cacheVoix.keys().next().value!);
      cacheVoix.set(cleCache, audio);
    }
    res.set({ "Content-Type": "audio/mpeg", "Cache-Control": "no-store" }).send(audio);
  } catch (e) {
    console.error("ElevenLabs injoignable :", (e as Error).message);
    res.status(502).json({ erreur: "La voix ElevenLabs n'a pas répondu." });
  }
});

// Chatbot Shad'Owl : Claude (clé ANTHROPIC_API_KEY du .env) + nos outils MCP (src/assistant.ts).
// Sans clé : 503, et la page utilise sa compréhension locale (public/js/assistant.js).
const appelsParIp = new Map<string, number[]>();
const LIMITE_PAR_MINUTE = 15; // protège tes crédits API si le site est public
app.post("/api/assistant", async (req, res) => {
  const ip = req.ip ?? "inconnu";
  const maintenant = Date.now();
  const recents = (appelsParIp.get(ip) ?? []).filter((t) => maintenant - t < 60_000);
  if (recents.length >= LIMITE_PAR_MINUTE) {
    res.status(429).json({ erreur: "Trop de questions d'un coup, Shad'Owl reprend son souffle." });
    return;
  }
  appelsParIp.set(ip, [...recents, maintenant]);

  const texte = typeof req.body?.texte === "string" ? req.body.texte.trim().slice(0, 300) : "";
  const session = typeof req.body?.session === "string" ? req.body.session.slice(0, 64) : ip;
  if (!texte) {
    res.status(400).json({ erreur: "Demande vide." });
    return;
  }
  try {
    res.json(await repondre(texte, session, PORT)); // { reponse, visite }
  } catch (e) {
    const err = e as Error & { statut?: number; detail?: string };
    if (err.statut !== 503) console.error("Assistant :", err.message, err.detail ?? "");
    res.status(err.statut === 503 ? 503 : 502).json({ erreur: err.message });
  }
});

// État actuel (à lire au chargement de la page).
app.get("/api/visite", (_req, res) => {
  res.json(etatVisite());
});

// Flux en direct (Server-Sent Events) : un message à chaque action de Shad'Owl.
// Côté page : new EventSource("/api/visite/evenements").addEventListener("visite", e => JSON.parse(e.data))
app.get("/api/visite/evenements", (req, res) => {
  res.set({
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache",
    Connection: "keep-alive",
  });
  res.flushHeaders();

  const envoyer = (evt: EvenementVisite) => res.write(`event: visite\ndata: ${JSON.stringify(evt)}\n\n`);
  envoyer({ type: etatVisite().active ? "etape" : "visite_terminee", etat: etatVisite() }); // état initial
  evenements.on("visite", envoyer);
  const ping = setInterval(() => res.write(": ping\n\n"), 25000); // garde la connexion ouverte

  req.on("close", () => {
    clearInterval(ping);
    evenements.off("visite", envoyer);
  });
});

// En mode sans session, GET et DELETE sur /mcp ne sont pas utilisés.
const nonAutorise = (_req: express.Request, res: express.Response) => {
  res.status(405).json({ jsonrpc: "2.0", error: { code: -32000, message: "Méthode non autorisée" }, id: null });
};
app.get("/mcp", nonAutorise);
app.delete("/mcp", nonAutorise);

app.listen(PORT, () => {
  console.log(`Site       : http://localhost:${PORT}`);
  console.log(`Serveur MCP: http://localhost:${PORT}/mcp`);
});
