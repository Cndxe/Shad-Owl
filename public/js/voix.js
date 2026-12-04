// Voix : reconnaissance (micro -> texte, par le navigateur) et voix de Shad'Owl (texte -> son).
// La voix de Shad'Owl vient d'ElevenLabs via le serveur (POST /api/voix). Si elle n'est pas
// configurée ou ne répond pas, on utilise la voix du navigateur : la démo ne casse jamais.
// La reconnaissance marche dans Chrome et Edge. Firefox ne l'a pas : le champ texte reste disponible.
//
//   voix.parler(texte)    réponse de Shad'Owl : coupe tout ce qui est en cours
//   voix.raconter(texte)  présentation d'une invention : attend la fin de la réponse en cours,
//                         mais remplace une présentation précédente (changement d'étape)

const Reconnaissance = window.SpeechRecognition || window.webkitSpeechRecognition;

let lecteur = null;            // le son ElevenLabs en cours
let elevenLabsActif = true;    // passe à false si le serveur dit que la voix n'est pas configurée
let jeton = 0;                 // chaque nouvelle phrase invalide les précédentes
let enCours = { type: null, fin: Promise.resolve() };
let derniereNarration = 0;     // seule la présentation la plus récente sera lue
let reconnaissance = null;     // écoute du micro en cours

// Lance une phrase et note ce qui est en train de se dire ; libère la place une fois fini.
function lancer(type, texte, monJeton) {
  const fin = prononcer(texte, monJeton).finally(() => {
    if (enCours.fin === fin) {
      enCours = { type: null, fin: Promise.resolve() };
      // Shad'Owl a fini de parler et rien d'autre n'est prévu : la conversation peut reprendre
      if (monJeton === jeton) window.dispatchEvent(new CustomEvent("shadowl:a-fini-de-parler"));
    }
  });
  enCours = { type, fin };
  return fin;
}

function voixNavigateur(texte) {
  return new Promise((fin) => {
    if (!("speechSynthesis" in window)) return fin();
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(texte.replace(/hou hou/gi, "Hou hou,"));
    u.lang = "fr-FR";
    u.rate = 1;
    u.pitch = 1.1;
    const fr = speechSynthesis.getVoices().find((v) => v.lang?.startsWith("fr"));
    if (fr) u.voice = fr;
    u.onend = u.onerror = fin;
    speechSynthesis.speak(u);
  });
}

async function prononcer(texte, monJeton) {
  if (elevenLabsActif) {
    try {
      const r = await fetch("/api/voix", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ texte }),
      });
      if (r.status === 503) elevenLabsActif = false; // pas de clé : inutile de redemander
      if (r.ok) {
        const blob = await r.blob();
        if (monJeton !== jeton) return; // une autre phrase a pris la parole entre-temps
        const url = URL.createObjectURL(blob);
        const audio = new Audio(url);
        lecteur = audio;
        document.body.classList.add("parle");
        await new Promise((fin) => {
          audio.onended = audio.onerror = audio.onpause = fin;
          audio.play().catch(fin);
        });
        if (lecteur === audio) { lecteur = null; document.body.classList.remove("parle"); }
        URL.revokeObjectURL(url);
        return;
      }
    } catch (e) {
      console.warn("[voix] ElevenLabs indisponible, voix du navigateur utilisée :", e.message);
    }
  }
  if (monJeton !== jeton) return;
  document.body.classList.add("parle");
  await voixNavigateur(texte);
  if (monJeton === jeton) document.body.classList.remove("parle");
}

export const voix = {
  reconnaissanceDisponible: Boolean(Reconnaissance),

  /** true dès que le visiteur a parlé au micro : Shad'Owl lit alors aussi les inventions à voix haute. */
  narration: false,

  /**
   * Écoute une phrase et la renvoie en texte.
   * surPartiel(texte) est appelé pendant que le visiteur parle (affichage en direct).
   * Rejette avec erreur.code = "silence" si personne ne parle, "refuse" si le micro est bloqué, "arret" si on a coupé.
   */
  ecouter({ surPartiel } = {}) {
    return new Promise((resoudre, rejeter) => {
      if (!Reconnaissance) return rejeter(Object.assign(new Error("Reconnaissance vocale indisponible dans ce navigateur."), { code: "absent" }));
      const r = new Reconnaissance();
      reconnaissance = r;
      r.lang = "fr-FR";
      r.interimResults = true;
      r.maxAlternatives = 1;
      let final = "";
      let dernierPartiel = "";
      r.onresult = (e) => {
        let partiel = "";
        for (const res of e.results) {
          if (res.isFinal) final = res[0].transcript;
          else partiel += res[0].transcript;
        }
        dernierPartiel = partiel || final;
        surPartiel?.(dernierPartiel);
      };
      r.onerror = (e) => {
        const code = e.error === "not-allowed" || e.error === "service-not-allowed" ? "refuse" : e.error === "aborted" ? "arret" : "silence";
        rejeter(Object.assign(new Error(code === "refuse" ? "Le micro est bloqué : autorisez-le dans le navigateur." : "Je n'ai rien entendu."), { code }));
      };
      r.onend = () => {
        if (reconnaissance === r) reconnaissance = null;
        const texte = (final || dernierPartiel).trim();
        if (texte) resoudre(texte);
        else rejeter(Object.assign(new Error("Je n'ai rien entendu."), { code: "silence" }));
      };
      r.start();
    });
  },

  /** Coupe l'écoute en cours (clic sur le micro pendant qu'il écoute). */
  arreterEcoute() {
    reconnaissance?.abort();
    reconnaissance = null;
  },

  get ecoute() {
    return Boolean(reconnaissance);
  },

  /** Réponse de Shad'Owl : coupe ce qui est en cours. Se résout à la fin de la phrase. */
  parler(texte) {
    if (!texte) return Promise.resolve();
    this.taire();
    return lancer("reponse", texte, ++jeton);
  },

  /** Présentation d'une invention : laisse finir la réponse en cours, remplace l'ancienne présentation. */
  async raconter(texte) {
    if (!texte) return;
    const moi = ++derniereNarration;
    while (enCours.type === "reponse") {
      await enCours.fin;                       // laisser Shad'Owl finir sa réponse
      if (moi !== derniereNarration) return;   // une présentation plus récente a été demandée
    }
    if (moi !== derniereNarration) return;
    this.taire();
    return lancer("narration", texte, ++jeton);
  },

  taire() {
    jeton++;
    if (lecteur) { const a = lecteur; lecteur = null; a.pause(); }
    document.body.classList.remove("parle");
    if ("speechSynthesis" in window) speechSynthesis.cancel();
    enCours = { type: null, fin: Promise.resolve() };
  },
};
