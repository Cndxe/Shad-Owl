// Tests de la compréhension des demandes (public/js/interpretation.js).
// Lancer : npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { interpreter } from "../public/js/interpretation.js";

const inventions = JSON.parse(readFileSync(new URL("../src/data/inventions.json", import.meta.url), "utf8"));
const comprendre = (texte, visite = null) => interpreter(texte, { inventions, visite });
const visiteDe = (ids) => ({ active: true, etapes: ids.map((id) => ({ id })) });

// ---------------- Les 4 façons de demander une visite ----------------

test("par invention : « Parle-moi du vaccin » -> visite de cette seule invention", () => {
  const a = comprendre("Parle-moi du vaccin");
  assert.equal(a.type, "lancer");
  assert.equal(a.mode, "invention");
  assert.deepEqual(a.filtres, { nom: "vaccins-arn" });
});

test("par invention : variantes de formulation", () => {
  const cas = {
    "Montre-moi l'iPhone": "iphone",
    "le bitcoin": "bitcoin",
    "ChatGPT": "ia-generative",
    "la fusée": "falcon-9",
    "AlphaFold": "alphafold-2",
    "parle-moi de l'ADN": "crispr-cas9",
    "je veux voir la voiture autonome": "voiture-autonome",
    "le robot assistant médical": "robot-assistant-medical",
    "les lunettes intelligentes": "lunettes-intelligentes",
    "informatique quantique": "informatique-quantique",
  };
  for (const [phrase, id] of Object.entries(cas)) {
    const a = comprendre(phrase);
    assert.equal(a.type, "lancer", phrase);
    assert.deepEqual(a.filtres, { nom: id }, phrase);
  }
});

test("par invention : un mot commun à plusieurs inventions -> visite de ces inventions", () => {
  const a = comprendre("les trous noirs");
  assert.equal(a.type, "lancer");
  assert.equal(a.filtres.nom, "trou");
});

test("par année : « Qu'a-t-on inventé en 2016 ? »", () => {
  const a = comprendre("Qu'a-t-on inventé en 2016 ?");
  assert.equal(a.type, "lancer");
  assert.equal(a.mode, "annee");
  assert.deepEqual(a.filtres, { annee: 2016 });
});

test("par année hors du musée : « Qu'a-t-on inventé en 1928 ? » -> message, pas de visite", () => {
  const a = comprendre("Qu'a-t-on inventé en 1928 ?");
  assert.equal(a.type, "hors_musee");
  assert.match(a.message, /2006/);
});

test("par catégorie : « Fais-moi visiter la médecine » -> Santé", () => {
  const a = comprendre("Fais-moi visiter la médecine");
  assert.equal(a.type, "lancer");
  assert.equal(a.mode, "categorie");
  assert.deepEqual(a.filtres, { categorie: "Santé" });
});

test("par catégorie : variantes", () => {
  const cas = {
    "la santé": "Santé",
    "les robots": "Robotique",
    "l'intelligence artificielle": "Intelligence artificielle",
    "parle-moi d'IA": "Intelligence artificielle",
    "l'espace": "Espace",
    "fais-moi visiter l'espace": "Espace",
    "l'énergie": "Énergie",
    "les transports": "Transports",
    "la ville": "Ville & habitat",
    "l'informatique": "Numérique",
  };
  for (const [phrase, categorie] of Object.entries(cas)) {
    const a = comprendre(phrase);
    assert.equal(a.type, "lancer", phrase);
    assert.equal(a.filtres.categorie, categorie, phrase);
    assert.equal(a.filtres.nom, undefined, phrase);
  }
});

test("par période : « Les inventions entre 2010 et 2020 »", () => {
  const a = comprendre("Les inventions entre 2010 et 2020");
  assert.equal(a.type, "lancer");
  assert.equal(a.mode, "periode");
  assert.deepEqual(a.filtres, { periodeDebut: 2010, periodeFin: 2020 });
});

test("par période hors du musée : « entre 1800 et 1900 » -> message", () => {
  assert.equal(comprendre("Les inventions entre 1800 et 1900").type, "hors_musee");
});

test("par période qui déborde : « entre 2000 et 2010 » -> ramenée à 2006-2010", () => {
  const a = comprendre("entre 2000 et 2010");
  assert.deepEqual(a.filtres, { periodeDebut: 2006, periodeFin: 2010 });
  assert.ok(a.ajuste);
});

test("par période : « avant 2010 », « après 2040 »", () => {
  assert.deepEqual(comprendre("les inventions avant 2010").filtres, { periodeDebut: 2006, periodeFin: 2010 });
  assert.deepEqual(comprendre("après 2040").filtres, { periodeDebut: 2040, periodeFin: 2046 });
});

test("combinaisons : thème + période, futur", () => {
  assert.deepEqual(comprendre("la santé entre 2010 et 2030").filtres, { periodeDebut: 2010, periodeFin: 2030, categorie: "Santé" });
  assert.deepEqual(comprendre("les inventions du futur").filtres, { fictive: true });
  assert.deepEqual(comprendre("l'espace dans le futur").filtres, { categorie: "Espace", fictive: true });
});

// ---------------- Pendant une visite ----------------

test("pendant une visite : suivante / précédente / termine", () => {
  const v = visiteDe(["iphone", "bitcoin"]);
  assert.deepEqual(comprendre("suivante", v), { type: "piloter", action: "suivant" });
  assert.deepEqual(comprendre("on continue", v), { type: "piloter", action: "suivant" });
  assert.deepEqual(comprendre("reviens en arrière", v), { type: "piloter", action: "precedent" });
  assert.deepEqual(comprendre("termine la visite", v), { type: "piloter", action: "terminer" });
});

test("pendant une visite : nommer une invention de la visite -> on y va", () => {
  const v = visiteDe(["iphone", "bitcoin", "alphago"]);
  assert.deepEqual(comprendre("le bitcoin", v), { type: "aller_a", id: "bitcoin" });
});

test("pendant une visite : une invention hors de la visite -> nouvelle visite de cette invention", () => {
  const a = comprendre("la fusée", visiteDe(["iphone", "bitcoin"]));
  assert.equal(a.type, "lancer");
  assert.deepEqual(a.filtres, { nom: "falcon-9" });
});

test("sans visite, « suivante » n'est pas une commande", () => {
  assert.notEqual(comprendre("suivante").type, "piloter");
});

test("rien de compréhensible -> message d'aide", () => {
  const a = comprendre("blablabla");
  assert.equal(a.type, "inconnu");
  assert.ok(a.message.length > 10);
});

// ---------------- Chaque demande de visite trouve bien quelque chose ----------------

test("toutes les inventions sont trouvables par leur nom", () => {
  for (const i of inventions) {
    const a = comprendre(i.nom);
    assert.equal(a.type, "lancer", i.nom);
    const nom = a.filtres.nom;
    assert.ok(nom === i.id || (nom && i.id.includes(nom)) || (nom && i.nom.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").includes(nom)), `${i.nom} -> ${JSON.stringify(a.filtres)}`);
  }
});
