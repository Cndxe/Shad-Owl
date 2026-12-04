// Tests du serveur : données, recherches (par invention, année, catégorie, période) et déroulé d'une visite.
// Lancer : npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { rechercherInventions, detailsInvention, listerCategories, resoudreCategorie, CATEGORIES } from "../src/inventions.js";
import { lancerVisite, piloterVisite, etatVisite, evenements } from "../src/visite.js";

const ids = (liste: { id: string }[]) => liste.map((i) => i.id);
const tout = rechercherInventions();

// ---------------- Données ----------------

test("le musée contient 42 inventions, de 2006 à 2046", () => {
  assert.equal(tout.length, 42);
  assert.equal(tout[0].annee, 2006);
  assert.equal(tout.at(-1)!.annee, 2046);
});

test("réelles de 2006 à 2026, imaginées de 2026 à 2046, une catégorie connue et une image pour chacune", () => {
  for (const i of tout) {
    if (i.fictive) assert.ok(i.annee >= 2026, i.id);
    else assert.ok(i.annee <= 2026, i.id);
    assert.ok(CATEGORIES.some((c) => c.nom === i.categorie), i.id);
    assert.match(i.image, i.fictive ? /^assets\/inventions\/futur\/.+\.svg$/ : /^assets\/inventions\/.+\.webp$/, i.id);
  }
  assert.equal(tout.filter((i) => !i.fictive).length, 21);
  assert.equal(tout.filter((i) => i.fictive).length, 21);
});

// ---------------- Recherches ----------------

test("par invention : nom ou id, sans tenir compte des accents ni de la casse", () => {
  assert.deepEqual(ids(rechercherInventions({ nom: "iphone" })), ["iphone"]);
  assert.deepEqual(ids(rechercherInventions({ nom: "IPHONE" })), ["iphone"]);
  assert.deepEqual(ids(rechercherInventions({ nom: "vaccins-arn" })), ["vaccins-arn"]);
  assert.deepEqual(ids(rechercherInventions({ nom: "fusee" })), ["falcon-9"]);
  assert.equal(detailsInvention("bitcoin")?.annee, 2008);
  assert.equal(detailsInvention("licorne"), undefined);
});

test("par année : toutes les inventions de l'année, réelles avant imaginées", () => {
  assert.deepEqual(ids(rechercherInventions({ annee: 2016 })), ["alphago"]);
  assert.deepEqual(ids(rechercherInventions({ annee: 2026 })), ["therapies-edition-genetique", "ia-autonome"]);
  assert.deepEqual(rechercherInventions({ annee: 1928 }), []);
});

test("par catégorie : nom officiel ou mot courant", () => {
  assert.equal(resoudreCategorie("sante"), "Santé");
  assert.equal(resoudreCategorie("IA"), "Intelligence artificielle");
  assert.equal(resoudreCategorie("robots"), "Robotique");
  assert.equal(resoudreCategorie("cuisine"), undefined);
  assert.equal(rechercherInventions({ categorie: "Santé" }).length, 11);
  assert.equal(rechercherInventions({ categorie: "ia" }).length, 8);
  assert.deepEqual(rechercherInventions({ categorie: "cuisine" }), []); // inconnue = rien, pas tout le musée
});

test("par période, et combinaisons", () => {
  const p = rechercherInventions({ periodeDebut: 2010, periodeFin: 2015 });
  assert.deepEqual(p.map((i) => i.annee), [2010, 2011, 2012, 2013, 2014, 2015]);
  assert.deepEqual(
    ids(rechercherInventions({ categorie: "Santé", periodeDebut: 2010, periodeFin: 2020, fictive: false })),
    ["cellule-synthetique", "impression-3d-tissus", "therapie-car-t", "vaccins-arn"]
  );
  assert.equal(rechercherInventions({ fictive: true }).length, 21);
});

test("les catégories annoncées correspondent aux données", () => {
  const total = listerCategories().reduce((n, c) => n + c.nombre, 0);
  assert.equal(total, 42);
  for (const c of listerCategories()) assert.equal(c.reelles + c.imaginees, c.nombre);
});

// ---------------- Visite ----------------

test("visite par invention : une seule étape", () => {
  const e = lancerVisite({ nom: "iphone" }, "iPhone");
  assert.equal(e.total, 1);
  assert.equal(e.invention?.id, "iphone");
});

test("visite : suivant, précédent, aller_a, limites et fin", () => {
  const recus: string[] = [];
  const ecoute = (evt: { type: string }) => recus.push(evt.type);
  evenements.on("visite", ecoute);

  let e = lancerVisite({ categorie: "Espace" }, "Espace");
  assert.equal(e.index, 0);
  assert.throws(() => piloterVisite("precedent"), /première/);
  e = piloterVisite("suivant");
  assert.equal(e.index, 1);
  e = piloterVisite("aller_a", "base-lunaire");
  assert.equal(e.invention?.id, "base-lunaire");
  assert.throws(() => piloterVisite("suivant"), /dernière/);
  assert.throws(() => piloterVisite("aller_a", "iphone"), /ne fait pas partie/);
  e = piloterVisite("terminer");
  assert.equal(e.active, false);
  assert.throws(() => piloterVisite("suivant"), /Aucune visite/);

  evenements.off("visite", ecoute);
  assert.deepEqual(recus, ["visite_lancee", "etape", "etape", "visite_terminee"]);
});

test("visite : commencer directement sur une invention", () => {
  const e = lancerVisite({}, "Tout", "alphago");
  assert.equal(e.invention?.id, "alphago");
  assert.equal(e.total, 42);
  piloterVisite("terminer");
  assert.equal(etatVisite().active, false);
});

test("visite : aucun résultat -> erreur claire, pas de visite", () => {
  assert.throws(() => lancerVisite({ annee: 1928 }), /Aucune invention/);
});
