// Scène invention : la vitrine au centre (hologramme), le cartel à gauche, Shad'Owl en guide.
// Reçoit l'état complet de la visite : { titre, index, total, invention, etapes }.

import { api } from "../api.js";
import { dire } from "../ui/chouette.js";
import { voix } from "../voix.js";
import { ecouterEtTraiter } from "../ui/dialogue.js";
import { glisserEtape } from "../transitions.js";
import { introduction } from "../ui/conversation.js";

// Dans la vitrine : l'image de l'invention (photo pour les réelles, SVG pour les imaginées).
// Si une invention n'a pas d'image, on affiche une icône de sa catégorie (dessin au trait).
const trait = 'fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"';
const ICONES = {
  "Santé": `<svg viewBox="0 0 64 64"><path ${trait} d="M32 54S10 41 10 24a11 11 0 0 1 22-3 11 11 0 0 1 22 3c0 17-22 30-22 30Z"/><path ${trait} d="M16 31h9l4-7 6 14 4-7h9"/></svg>`,
  "Espace": `<svg viewBox="0 0 64 64"><circle ${trait} cx="32" cy="32" r="13"/><ellipse ${trait} cx="32" cy="32" rx="27" ry="9" transform="rotate(-20 32 32)"/></svg>`,
  "Énergie": `<svg viewBox="0 0 64 64"><path ${trait} d="M36 6 14 36h16l-4 22 24-32H34l2-20Z"/></svg>`,
  "Intelligence artificielle": `<svg viewBox="0 0 64 64"><rect ${trait} x="18" y="18" width="28" height="28" rx="4"/><rect ${trait} x="26" y="26" width="12" height="12" rx="2"/><path ${trait} d="M24 18v-8M32 18v-8M40 18v-8M24 46v8M32 46v8M40 46v8M18 24h-8M18 32h-8M18 40h-8M46 24h8M46 32h8M46 40h8"/></svg>`,
  "Robotique": `<svg viewBox="0 0 64 64"><rect ${trait} x="18" y="14" width="28" height="22" rx="6"/><circle cx="27" cy="25" r="2.5" fill="currentColor"/><circle cx="37" cy="25" r="2.5" fill="currentColor"/><path ${trait} d="M32 14V8M22 36v8h20v-8M22 44l-6 10M42 44l6 10"/></svg>`,
  "Numérique": `<svg viewBox="0 0 64 64"><rect ${trait} x="20" y="8" width="24" height="48" rx="5"/><path ${trait} d="M28 50h8"/></svg>`,
  "Transports": `<svg viewBox="0 0 64 64"><path ${trait} d="M10 40h44v-8l-8-2-8-8H24l-8 8-6 2Z"/><circle ${trait} cx="20" cy="42" r="5"/><circle ${trait} cx="44" cy="42" r="5"/></svg>`,
  "Ville & habitat": `<svg viewBox="0 0 64 64"><path ${trait} d="M10 30 32 12l22 18M16 26v28h32V26"/><path ${trait} d="M28 54V40h8v14"/></svg>`,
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
  hologramme.replaceChildren();
  if (i.image) {
    const img = new Image();
    img.src = i.image;
    img.alt = "";
    img.decoding = "async";
    img.onerror = () => { hologramme.innerHTML = ICONES[i.categorie] ?? ICONES.defaut; hologramme.classList.remove("avec-image"); };
    hologramme.append(img);
  } else {
    hologramme.innerHTML = ICONES[i.categorie] ?? ICONES.defaut;
  }
  hologramme.classList.toggle("avec-image", Boolean(i.image));
  hologramme.classList.toggle("futur", i.fictive);

  const illustration = $("cartel-image");
  illustration.hidden = !i.image;
  if (i.image) {
    illustration.src = i.image;
    illustration.alt = i.fictive ? `Illustration imaginée : ${i.nom}` : i.nom;
  }

  document.querySelector('[data-pilotage="precedent"]').disabled = etat.index === 0;
  document.querySelector('[data-pilotage="suivant"]').disabled = etat.index >= etat.total - 1;

  if (animerApparition && presentee !== i.id) {
    rejouer($("cartel"));
    rejouer(hologramme);
  }
}

const minusculeDebut = (s) => s.charAt(0).toLowerCase() + s.slice(1);

/** Ce que Shad'Owl dit d'une invention (une seule phrase, lisible à voix haute). */
export function fiche(i) {
  return i.fictive
    ? `Imaginons ${i.annee} : ${i.nom}. Objectif : ${minusculeDebut(i.description)}`
    : `En ${i.annee} : ${i.nom}. ${i.description}`;
}

/** Une seule prise de parole : l'introduction éventuelle de la demande + la présentation. */
async function presenter(etat) {
  const i = etat?.invention;
  if (!i) return;
  if (presentee === i.id) { await introduction(etat._demande); return; }
  presentee = i.id;
  const intro = await introduction(etat._demande);
  if (presentee !== i.id) return; // on est passé à une autre invention entre-temps
  const texte = [intro, fiche(i)].filter(Boolean).join(" ");
  dire(texte, 14000);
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
  apresEntree(etat) { presenter(etat); },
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
    presenter(etat); // sans attendre : la file des scènes ne doit pas être bloquée
  },
  sortir() {
    presentee = null;
    indexAffiche = -1;
  },
};
