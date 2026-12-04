// La vie du décor : Shad'Owl cligne des yeux, la salle bouge légèrement avec la souris,
// de la poussière dorée flotte, et la bulle de dialogue s'affiche près de sa tête.

const attendre = (ms) => new Promise((r) => setTimeout(r, ms));
const hasard = (a, b) => a + Math.random() * (b - a);
const calme = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// Point d'ancrage de la bulle, en fraction de l'image du décor (x / 1672, y / 941)
const ANCRE_BULLE = { x: 0.705, y: 0.255 };   // juste au-dessus de la tête

export function initialiserChouette() {
  clignements();
  animerGuide();
  parallaxe();
  poussiere();
  window.addEventListener("resize", () => bulleOuverte && placerBulle());
}

// ---------------- Clignements ----------------
async function clignements() {
  const paupieres = document.getElementById("chouette-paupieres");
  if (!paupieres) return;
  const cligner = async () => {
    paupieres.classList.add("fermees");
    await attendre(130);
    paupieres.classList.remove("fermees");
  };
  await attendre(1500);
  while (true) {
    await attendre(hasard(calme() ? 6000 : 2600, calme() ? 10000 : 6000));
    await cligner();
    if (Math.random() < 0.25) { await attendre(180); await cligner(); }
  }
}

/** Clignement "j'ai compris" (appelé quand Shad'Owl répond). */
export async function acquiescer() {
  const p = document.getElementById("chouette-paupieres");
  if (!p) return;
  p.classList.add("fermees"); await attendre(220); p.classList.remove("fermees");
}

// ---------------- Shad'Owl en guide (scène invention) : sprites qui clignent et regardent ----------------
async function animerGuide() {
  const poses = {};
  document.querySelectorAll(".guide-pose").forEach((img) => { poses[img.dataset.pose] = img; });
  if (!poses.idle) return;
  const montrer = (nom) => Object.entries(poses).forEach(([k, img]) => img.classList.toggle("on", k === nom));
  while (true) {
    await attendre(hasard(calme() ? 6000 : 2200, calme() ? 9000 : 4200));
    const tirage = Math.random();
    if (tirage < 0.3) {
      const cote = Math.random() < 0.5 ? "left" : "right";
      montrer(cote); await attendre(hasard(700, 1100));
      montrer("idle"); await attendre(240);
      montrer(cote === "left" ? "right" : "left"); await attendre(hasard(600, 900));
    } else {
      montrer("blink"); await attendre(130);
      if (tirage > 0.8) { montrer("idle"); await attendre(160); montrer("blink"); await attendre(130); }
    }
    montrer("idle");
  }
}

// ---------------- Parallaxe ----------------
function parallaxe() {
  // Seulement la salle d'exposition : à l'accueil, l'image ne bouge pas (seule la chouette s'anime)
  const calques = document.querySelectorAll(".decor-salle .decor-parallaxe");
  if (!calques.length || calme() || matchMedia("(pointer: coarse)").matches) return;
  window.addEventListener("pointermove", (e) => {
    const x = e.clientX / innerWidth - 0.5;
    const y = e.clientY / innerHeight - 0.5;
    const t = `translate3d(${(-x * 14).toFixed(1)}px, ${(-y * 10).toFixed(1)}px, 0)`;
    calques.forEach((c) => { c.style.transform = t; });
  });
}

// ---------------- Poussière dorée ----------------
function poussiere() {
  const canvas = document.getElementById("decor-poussiere");
  if (!canvas || calme()) return;
  const ctx = canvas.getContext("2d");
  let grains = [];
  const dimensionner = () => {
    const ratio = Math.min(devicePixelRatio || 1, 2);
    canvas.width = innerWidth * ratio; canvas.height = innerHeight * ratio;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    const n = Math.round(Math.min(60, innerWidth / 25));
    grains = Array.from({ length: n }, () => ({
      x: Math.random() * innerWidth, y: Math.random() * innerHeight,
      r: hasard(0.6, 1.8), v: hasard(4, 14), a: hasard(0.15, 0.55), p: Math.random() * Math.PI * 2,
    }));
  };
  dimensionner();
  addEventListener("resize", dimensionner);
  let avant = performance.now();
  const image = (maintenant) => {
    const dt = Math.min((maintenant - avant) / 1000, 0.05); avant = maintenant;
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    for (const g of grains) {
      g.y -= g.v * dt; g.p += dt * 0.8; g.x += Math.sin(g.p) * 0.15;
      if (g.y < -5) { g.y = innerHeight + 5; g.x = Math.random() * innerWidth; }
      ctx.beginPath();
      ctx.fillStyle = `rgba(236, 200, 140, ${g.a * (0.6 + 0.4 * Math.sin(g.p * 2))})`;
      ctx.arc(g.x, g.y, g.r, 0, Math.PI * 2);
      ctx.fill();
    }
    requestAnimationFrame(image);
  };
  requestAnimationFrame(image);
}

// ---------------- Écoute (micro) ----------------
export function ecoute(active) {
  document.body.classList.toggle("ecoute", active);
}

// ---------------- Bulle de dialogue ----------------
let bulleOuverte = false;
let minuterie = null;

function placerBulle() {
  const bulle = document.getElementById("bulle");
  let x, y;
  const guide = document.getElementById("guide");
  if (document.body.dataset.decor === "salle" && guide && guide.offsetParent) {
    // Pendant la visite : la bulle sort du petit Shad'Owl en bas à droite
    const r = guide.getBoundingClientRect();
    x = r.left + r.width * 0.3;
    y = r.top - 6;
  } else {
    // À l'accueil : au-dessus de la tête de la grande chouette du décor
    const cadre = document.getElementById("decor-cadre").getBoundingClientRect();
    x = cadre.left + cadre.width * ANCRE_BULLE.x;
    y = cadre.top + cadre.height * ANCRE_BULLE.y;
  }
  // rester dans l'écran (la bulle est centrée au-dessus du point d'ancrage)
  const demi = bulle.offsetWidth / 2;
  x = Math.min(Math.max(x, demi + 16), innerWidth - demi - 16);
  y = Math.min(Math.max(y, bulle.offsetHeight + 90), innerHeight - 16);
  bulle.style.left = `${x}px`;
  bulle.style.top = `${y}px`;
}

/** Affiche une phrase de Shad'Owl. duree = 0 pour la laisser affichée. */
export function dire(texte, duree = 7000) {
  const bulle = document.getElementById("bulle");
  document.getElementById("bulle-texte").textContent = texte;
  bulle.hidden = false;
  // relancer l'animation d'entrée
  bulle.style.animation = "none"; void bulle.offsetWidth; bulle.style.animation = "";
  bulleOuverte = true;
  placerBulle();
  clearTimeout(minuterie);
  if (duree) minuterie = setTimeout(fermerBulle, duree);
}

export function fermerBulle() {
  document.getElementById("bulle").hidden = true;
  bulleOuverte = false;
}
