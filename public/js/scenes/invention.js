// Scène invention : la vitrine au centre (hologramme), le cartel à gauche, Shad'Owl en guide.
// Reçoit l'état complet de la visite : { titre, index, total, invention, etapes }.

import { api } from "../api.js";
import { dire } from "../ui/chouette.js";
import { voix } from "../voix.js";
import { ecouterEtTraiter } from "../ui/dialogue.js";
import { glisserEtape } from "../transitions.js";

// Hologramme affiché dans la vitrine, selon la catégorie (dessins au trait, couleur = currentColor).
// Quand les inventions auront leur propre image (champ "image"), elle remplacera l'icône.
const trait = 'fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"';
const ICONES = {
  "Santé": `<svg viewBox="0 0 64 64"><path ${trait} d="M32 54S10 41 10 24a11 11 0 0 1 22-3 11 11 0 0 1 22 3c0 17-22 30-22 30Z"/><path ${trait} d="M16 31h9l4-7 6 14 4-7h9"/></svg>`,
  "Espace": `<svg viewBox="0 0 64 64"><circle ${trait} cx="32" cy="32" r="13"/><ellipse ${trait} cx="32" cy="32" rx="27" ry="9" transform="rotate(-20 32 32)"/><circle cx="50" cy="13" r="1.6" fill="currentColor"/><circle cx="12" cy="50" r="1.2" fill="currentColor"/></svg>`,
  "Énergie": `<svg viewBox="0 0 64 64"><path ${trait} d="M36 6 14 36h16l-4 22 24-32H34l2-20Z"/></svg>`,
  "Environnement": `<svg viewBox="0 0 64 64"><path ${trait} d="M14 50C10 26 26 12 52 12c0 26-14 40-38 38Z"/><path ${trait} d="M14 50 38 26"/></svg>`,
  "Accessibilité": `<svg viewBox="0 0 64 64"><circle ${trait} cx="32" cy="32" r="25"/><circle cx="32" cy="18" r="3.4" fill="currentColor"/><path ${trait} d="M18 26l14 3 14-3M32 29v10l-7 12M32 39l7 12"/></svg>`,
  "Savoir": `<svg viewBox="0 0 64 64"><path ${trait} d="M32 18c-6-5-14-6-22-5v34c8-1 16 0 22 5 6-5 14-6 22-5V13c-8-1-16 0-22 5Z"/><path ${trait} d="M32 18v34"/></svg>`,
  "Communication": `<svg viewBox="0 0 64 64"><path ${trait} d="M8 14h32v20H22l-8 7v-7H8Z"/><path ${trait} d="M44 24h12v20h-6v7l-8-7H26v-4"/></svg>`,
  "Alimentation": `<svg viewBox="0 0 64 64"><path ${trait} d="M32 56V26"/><path ${trait} d="M32 34c-12 0-18-8-18-18 12 0 18 8 18 18ZM32 28c0-10 6-18 18-18 0 10-6 18-18 18Z"/><path ${trait} d="M20 56h24"/></svg>`,
  defaut: `<svg viewBox="0 0 64 64"><path ${trait} d="M24 42c-5-4-8-9-8-15a16 16 0 0 1 32 0c0 6-3 11-8 15v6H24Z"/><path ${trait} d="M26 54h12"/></svg>`,
};

const $ = (id) => document.getElementById(id);
let presentee = null;      // id de l'invention déjà présentée (évite de répéter)
let indexAffiche = -1;     // position affichée, pour savoir dans quel sens on avance
let branche = false;

function rejouer(element) {
  element.classList.remove("change");
  void element.offsetWidth;
  element.classList.add("change");
}

function remplir(etat, { animerApparition = true } = {}) {
  const i = etat?.invention;
  if (!i) return;
  indexAffiche = etat.index;

  $("invention-visite").textContent = etat.titre;
  $("invention-progression").innerHTML = etat.etapes
    .map((e, k) => `<li class="${k === etat.index ? "courante" : k < etat.index ? "vue" : ""}"></li>`)
    .join("");

  $("cartel-categorie").textContent = i.categorie;
  $("cartel-futur").hidden = !i.fictive;
  $("cartel-annee").textContent = i.annee;
  $("invention-nom").textContent = i.nom;
  $("cartel-description").textContent = i.description;

  const hologramme = $("vitrine-hologramme");
  hologramme.innerHTML = ICONES[i.categorie] ?? ICONES.defaut;
  hologramme.classList.toggle("futur", i.fictive);

  document.querySelector('[data-pilotage="precedent"]').disabled = etat.index === 0;
  document.querySelector('[data-pilotage="suivant"]').disabled = etat.index >= etat.total - 1;

  if (animerApparition && presentee !== i.id) {
    rejouer($("cartel"));
    rejouer(hologramme);
  }
}

function presenter(etat) {
  const i = etat?.invention;
  if (!i || presentee === i.id) return;
  presentee = i.id;
  const texte = i.fictive
    ? `Voici ${i.nom}, une invention imaginée pour ${i.annee}. ${i.description}`
    : `Voici ${i.nom}, en ${i.annee}. ${i.description}`;
  dire(texte, 11000);
  if (voix.narration) voix.raconter(texte);
}

function brancher() {
  if (branche) return;
  branche = true;
  const piloter = (action) => api.piloterVisite(action).catch((e) => dire(`Hou hou… ${e.message}`));

  for (const bouton of document.querySelectorAll("[data-pilotage]")) {
    bouton.addEventListener("click", () => piloter(bouton.dataset.pilotage));
  }
  // Flèches du clavier pendant la visite
  document.addEventListener("keydown", (e) => {
    if (document.body.dataset.scene !== "invention" || e.target.closest("input, textarea")) return;
    if (e.key === "ArrowRight") piloter("suivant");
    if (e.key === "ArrowLeft") piloter("precedent");
  });
  // Cliquer sur Shad'Owl = lui parler
  $("guide").addEventListener("click", () => ecouterEtTraiter());
}

export const sceneInvention = {
  entrer(etat) {
    document.body.dataset.decor = "salle";
    brancher();
    presentee = null;
    remplir(etat);
  },
  apresEntree: presenter,
  async mettreAJour(etat) {
    const i = etat?.invention;
    if (!i) return;
    if (presentee !== i.id && indexAffiche !== -1 && etat.index !== indexAffiche) {
      // Autre invention : la salle file avec un flou de mouvement (vers la gauche si on avance)
      const sens = etat.index > indexAffiche ? 1 : -1;
      await glisserEtape({ sens, changer: () => remplir(etat, { animerApparition: false }) });
    } else {
      remplir(etat);
    }
    presenter(etat);
  },
  sortir() {
    presentee = null;
    indexAffiche = -1;
  },
};
