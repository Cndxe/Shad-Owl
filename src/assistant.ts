// Le chatbot Shad'Owl : Claude (API Anthropic, avec TA clé dans .env) + les outils de NOTRE serveur MCP.
//
// Le serveur se connecte à son propre point d'entrée /mcp comme un client MCP (comme Claude Desktop),
// récupère les outils, et les donne à Claude. Quand Claude appelle lancer_visite / piloter_visite,
// l'appel passe par le MCP et la page change en direct (événements de visite).

import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

const API = "https://api.anthropic.com/v1/messages";
const MAX_TOURS = 6;        // appels d'outils enchaînés au maximum pour une demande
const MAX_HISTORIQUE = 12;  // messages gardés par conversation

type Bloc = { type: string; [cle: string]: unknown };
type Message = { role: "user" | "assistant"; content: string | Bloc[] };

let client: Client | null = null;
let outils: { name: string; description?: string; input_schema: unknown }[] = [];
let consignesMcp = "";
const conversations = new Map<string, Message[]>();

async function connecterMcp(port: number) {
  if (client) return client;
  const c = new Client({ name: "shadowl-site", version: "0.1.0" });
  await c.connect(new StreamableHTTPClientTransport(new URL(`http://127.0.0.1:${port}/mcp`)));
  const { tools } = await c.listTools();
  outils = tools.map((t) => ({ name: t.name, description: t.description, input_schema: t.inputSchema }));
  consignesMcp = c.getInstructions() ?? "";
  client = c;
  return c;
}

const SYSTEME = () => `${consignesMcp}

Tu parles à un visiteur via le site du musée. Ta réponse est affichée dans une bulle et souvent lue à voix haute :
- réponds en français, en 1 à 3 phrases courtes, sans markdown, sans liste, sans émoji ;
- commence volontiers par « Hou hou ! », sans en abuser ;
- quand tu lances ou pilotes la visite, l'écran présente déjà l'invention (nom, année, description) :
  dis seulement une courte phrase d'accroche, ne répète pas la description ;
- si la demande sort du musée, ramène gentiment la conversation vers les inventions.`;

async function appelerClaude(cle: string, messages: Message[]) {
  const r = await fetch(API, {
    method: "POST",
    headers: { "x-api-key": cle, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({
      model: process.env.ANTHROPIC_MODEL?.trim() || "claude-haiku-5-5",
      max_tokens: 400,
      system: SYSTEME(),
      tools: outils,
      messages,
    }),
  });
  if (!r.ok) {
    const brut = await r.text().catch(() => "");
    throw Object.assign(new Error(`API Claude : ${r.status}`), { statut: r.status, detail: brut.slice(0, 300) });
  }
  return (await r.json()) as { content: Bloc[]; stop_reason: string };
}

/** Répond à une phrase du visiteur. `session` = identifiant de conversation fourni par la page. */
export async function repondre(texte: string, session: string, port: number): Promise<string> {
  const cle = process.env.ANTHROPIC_API_KEY?.trim();
  if (!cle) throw Object.assign(new Error("Clé API Claude absente."), { statut: 503 });

  let mcp: Client;
  try {
    mcp = await connecterMcp(port);
  } catch (e) {
    client = null;
    throw e;
  }

  const historique = conversations.get(session) ?? [];
  const messages: Message[] = [...historique, { role: "user", content: texte }];

  for (let tour = 0; tour < MAX_TOURS; tour++) {
    const reponse = await appelerClaude(cle, messages);
    messages.push({ role: "assistant", content: reponse.content });

    const appels = reponse.content.filter((b) => b.type === "tool_use");
    if (reponse.stop_reason !== "tool_use" || appels.length === 0) {
      const texteFinal = reponse.content
        .filter((b) => b.type === "text")
        .map((b) => String(b.text))
        .join(" ")
        .trim();
      const final = texteFinal || "Hou hou !";
      // On ne garde que les échanges en texte (paires question / réponse), pas le détail des outils
      conversations.set(
        session,
        [...historique, { role: "user" as const, content: texte }, { role: "assistant" as const, content: final }].slice(-MAX_HISTORIQUE)
      );
      if (conversations.size > 200) conversations.delete(conversations.keys().next().value!);
      return final;
    }

    // Exécuter chaque outil demandé via le MCP, puis renvoyer les résultats à Claude
    const resultats: Bloc[] = [];
    for (const appel of appels) {
      try {
        const res = await mcp.callTool({ name: String(appel.name), arguments: appel.input as Record<string, unknown> });
        const contenu = (res.content as { type: string; text?: string }[])
          .map((c) => (c.type === "text" ? c.text : ""))
          .join("\n");
        resultats.push({ type: "tool_result", tool_use_id: appel.id, content: contenu, is_error: Boolean(res.isError) });
      } catch (e) {
        resultats.push({ type: "tool_result", tool_use_id: appel.id, content: (e as Error).message, is_error: true });
      }
    }
    messages.push({ role: "user", content: resultats });
  }
  return "Hou hou… je me suis un peu perdu dans les couloirs. Pouvez-vous reformuler ?";
}
