// Filtres rapides : ouvrent un petit panneau d'options, puis lancent une visite.
// La fonction `lancer(filtres, titre)` est fournie par la scène d'accueil.

import { api } from "../api.js";

const echapper = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

export function initialiserFiltres(lancer) {
  const panneau = document.getElementById("panneau-filtre");
  const boutons = [...document.querySelectorAll(".filtre")];
  let ouvert = null;

  const fermer = () => {
    panneau.hidden = true; panneau.innerHTML = "";
    boutons.forEach((b) => b.setAttribute("aria-expanded", "false"));
    ouvert = null;
  };

  for (const bouton of boutons) {
    bouton.setAttribute("aria-expanded", "false");
    bouton.setAttribute("aria-controls", "panneau-filtre");
    bouton.addEventListener("click", async () => {
      const type = bouton.dataset.filtre;
      if (ouvert === type) return fermer();
      ouvert = type;
      boutons.forEach((b) => b.setAttribute("aria-expanded", String(b === bouton)));
      panneau.hidden = false;
      panneau.innerHTML = `<p class="micro-sous-titre">Chargement…</p>`;
      const inventions = await api.inventions().catch(() => []);
      panneau.innerHTML = construire(type, inventions);
    });
  }

  // Un clic sur une option lance la visite correspondante
  panneau.addEventListener("click", (e) => {
    const option = e.target.closest("[data-lancer]");
    if (!option) return;
    let filtres = JSON.parse(option.dataset.lancer);
    if (filtres.periode) {
      const debut = Number(panneau.querySelector("#periode-debut").value);
      const fin = Number(panneau.querySelector("#periode-fin").value);
      filtres = { periodeDebut: Math.min(debut, fin), periodeFin: Math.max(debut, fin) };
    }
    lancer(filtres, option.dataset.titre || "Visite guidée");
    fermer();
  });

  document.addEventListener("keydown", (e) => e.key === "Escape" && ouvert && fermer());
}

function construire(type, inventions) {
  const option = (filtres, libelle, titre, extra = "") =>
    `<button type="button" class="option" data-lancer='${echapper(JSON.stringify(filtres))}' data-titre="${echapper(titre)}">${echapper(libelle)}${extra}</button>`;

  if (type === "invention") {
    return `<h3>Quelle invention ?</h3><div class="panneau-options">${
      inventions.map((i) => option({ nom: i.id }, i.nom, i.nom, i.fictive ? `<span class="futur">${i.annee}</span>` : "")).join("")
    }</div>`;
  }
  if (type === "annee") {
    const annees = [...new Set(inventions.map((i) => i.annee))].sort((a, b) => a - b);
    return `<h3>Quelle année ?</h3><div class="panneau-options">${
      annees.map((a) => option({ annee: a }, a, `Visite de l'année ${a}`)).join("")
    }</div>`;
  }
  if (type === "categorie") {
    const categories = [...new Set(inventions.map((i) => i.categorie))].sort((a, b) => a.localeCompare(b, "fr"));
    return `<h3>Quelle catégorie ?</h3><div class="panneau-options">${
      categories.map((c) => option({ categorie: c }, c, `Visite « ${c} »`)).join("")
    }${option({ fictive: true }, "Inventions du futur", "Les inventions du futur")}</div>`;
  }
  // période
  const annees = [...new Set(inventions.map((i) => i.annee))].sort((a, b) => a - b);
  const choix = (id, defaut) => `<select id="${id}">${annees.map((a) => `<option ${a === defaut ? "selected" : ""}>${a}</option>`).join("")}</select>`;
  return `<h3>Quelle période ?</h3><div class="panneau-periode">De ${choix("periode-debut", annees[0])} à ${choix("periode-fin", annees.at(-1))}
    <button type="button" class="bouton-or" data-lancer='{"periode":true}' data-titre="Visite par période">Lancer la visite</button></div>`;
}
