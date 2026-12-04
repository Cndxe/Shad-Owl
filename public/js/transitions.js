// Transitions entre scènes.
//
// Une transition est une fonction async ({ de, vers, nomDe, nomVers, donnees }) qui doit :
//   1. rendre `vers` visible (vers.hidden = false),
//   2. faire disparaître `de` (de.hidden = true) une fois l'animation terminée,
//   3. se résoudre quand tout est fini.
// `donnees` contient l'état de la visite (invention affichée, étapes…) : de quoi animer
// un voyage vers la bonne salle, zoomer sur une vitrine, etc.
//
// Pour brancher la future animation "accueil -> invention", remplacer simplement
// la ligne correspondante dans `transitions` ci-dessous. Rien d'autre à toucher.

const attendre = (ms) => new Promise((r) => setTimeout(r, ms));
const calme = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Fondu enchaîné simple (transition par défaut). */
export async function fondu({ de, vers }) {
  const duree = calme() ? 0 : 450;
  vers.hidden = false;
  vers.style.opacity = "0";
  if (de) de.style.transition = `opacity ${duree}ms ease`;
  vers.style.transition = `opacity ${duree}ms ease`;
  void vers.offsetWidth; // force le navigateur à prendre en compte l'opacité 0 avant d'animer
  if (de) de.style.opacity = "0";
  vers.style.opacity = "1";
  await attendre(duree);
  if (de) { de.hidden = true; de.style.opacity = ""; de.style.transition = ""; }
  vers.style.transition = "";
}

/**
 * PROVISOIRE : l'accueil glisse et s'efface, puis la scène invention apparaît.
 * À remplacer par l'animation de transition vers l'invention.
 */
async function versInvention(contexte) {
  const { de } = contexte;
  if (de && !calme()) {
    de.animate(
      [{ opacity: 1, transform: "none" }, { opacity: 0, transform: "translateX(-40px)" }],
      { duration: 500, easing: "cubic-bezier(.4,0,.2,1)", fill: "forwards" }
    );
    await attendre(450);
  }
  await fondu(contexte);
  de?.getAnimations().forEach((a) => a.cancel());
}

// Clé : "depart>arrivee". "*" = n'importe quelle scène.
const transitions = {
  "accueil>invention": versInvention,
  "*>*": fondu,
};

export function enregistrerTransition(de, vers, fonction) {
  transitions[`${de}>${vers}`] = fonction;
}

export function trouverTransition(de, vers) {
  return transitions[`${de}>${vers}`] || transitions[`*>${vers}`] || transitions[`${de}>*`] || transitions["*>*"];
}

// ------------------------------------------------------------------
// Passage d'une invention à l'autre dans la salle : flou cinétique.
// La salle et le cartel filent vers la gauche avec un flou de mouvement horizontal,
// le contenu change au milieu (quand tout est flou), puis tout revient depuis la droite.
// sens = 1 : invention suivante (mouvement de droite à gauche) ; sens = -1 : précédente.
// ------------------------------------------------------------------
const easeIn = (t) => t * t * t;
const easeOut = (t) => 1 - Math.pow(1 - t, 3);

function animer(duree, image) {
  return new Promise((fin) => {
    const debut = performance.now();
    const pas = (maintenant) => {
      const t = Math.min((maintenant - debut) / duree, 1);
      image(t);
      if (t < 1) requestAnimationFrame(pas); else fin();
    };
    requestAnimationFrame(pas);
    setTimeout(() => { image(1); fin(); }, duree + 250); // filet de sécurité si l'onglet est en arrière-plan
  });
}

export async function glisserEtape({ sens = 1, changer }) {
  const salle = document.querySelector("#decor-salle .decor-parallaxe");
  const cartel = document.getElementById("cartel");
  const force = document.getElementById("flou-cinetique-force");
  if (calme() || !salle || !cartel || !force) { changer(); return; }

  const FLOU_MAX = 28;           // force du flou horizontal (px)
  const DECALAGE_SALLE = 7;      // déplacement de la salle (% de sa largeur)
  const DECALAGE_CARTEL = 90;    // déplacement du cartel (px)
  const appliquer = (avance, flou, opaciteCartel) => {
    force.setAttribute("stdDeviation", `${flou.toFixed(1)} 0`);
    salle.style.translate = `${(-sens * avance * DECALAGE_SALLE).toFixed(2)}% 0`;
    salle.style.scale = String(1 + Math.abs(avance) * 0.05);
    cartel.style.translate = `${(-sens * avance * DECALAGE_CARTEL).toFixed(1)}px 0`;
    cartel.style.opacity = String(opaciteCartel);
  };
  salle.style.filter = cartel.style.filter = "url(#flou-cinetique)";

  // 1. Départ : tout file vers la gauche et se floute
  await animer(340, (t) => { const e = easeIn(t); appliquer(e, e * FLOU_MAX, 1 - e); });
  // 2. Au plus flou : on change d'invention
  changer();
  // 3. Arrivée : la nouvelle invention arrive depuis la droite et redevient nette
  await animer(480, (t) => { const e = 1 - easeOut(t); appliquer(-e, e * FLOU_MAX, 1 - e); });

  force.setAttribute("stdDeviation", "0 0");
  for (const el of [salle, cartel]) { el.style.filter = el.style.translate = el.style.scale = el.style.opacity = ""; }
}
