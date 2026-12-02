// node --test web/
import { test } from "node:test";
import assert from "node:assert/strict";
import * as m from "./abbinamenti.js";

m.impostaPelle("#ddb095");

const capo = (id, categoria, hex, extra = {}) => ({
  id, categoria, hex, colore: extra.colore ?? "x", stato: "attivo",
  stagione: ["primavera", "estate", "autunno", "inverno"], occasione: ["casual"], ...extra,
});

test("oklch: valori noti", () => {
  const w = m.oklch("#ffffff");
  assert.ok(Math.abs(w.L - 1) < 1e-3 && w.C < 1e-3);
  assert.ok(m.oklch("#000000").L < 1e-6);
  const r = m.oklch("#ff0000");
  assert.ok(Math.abs(r.L - 0.628) < 0.01 && Math.abs(r.h - 29.2) < 1);
});

test("distanza tinta gira sul cerchio", () => {
  assert.equal(m.distanzaTinta(350, 10), 20);
  assert.equal(m.distanzaTinta(0, 180), 180);
});

test("famiglie colore", () => {
  const f = (h) => m.famiglia(m.oklch(h));
  assert.equal(f("#191d1f"), "scuri");
  assert.equal(f("#f1f1ed"), "chiari");
  assert.equal(f("#8a8d90"), "grigi");
  assert.equal(f("#1f2a44"), "blu");
  assert.equal(f("#d8aa44"), "gialli");
  assert.equal(f("#cbb994"), "terra");
  assert.equal(f("#6b6b3a"), "verdi"); // oliva
  assert.equal(f("#4f7a4f"), "verdi");
  assert.equal(f("#b2302f"), "rossi");
});

test("slot e tipo dalle categorie reali", () => {
  assert.equal(m.slot("pantalone elegante"), "bottom");
  assert.equal(m.slot("jeans"), "bottom");
  assert.equal(m.slot("scarpa elegante (derby/oxford)"), "shoes");
  assert.equal(m.slot("cintura"), "belt");
  // strato sopra: felpe, pile, maglioni, giacche
  for (const c of ["felpa con cappuccio (zip)", "felpa girocollo", "pile", "maglione", "maglione (full-zip)", "giacca"])
    assert.equal(m.slot(c), "mid", c);
  // base: quello che si porta sotto
  for (const c of ["t-shirt", "polo", "canottiera", "camicia"]) assert.equal(m.slot(c), "base", c);
  assert.equal(m.tipo("pile"), "felpe");
  assert.equal(m.tipo("giacca"), "capispalla");
  assert.equal(m.tipo("maglione (full-zip)"), "maglioni");
  assert.equal(m.tipo("maglione"), "maglioni");
  assert.equal(m.tipo("maglia manica lunga"), "maglie");
  assert.equal(m.tipo("polo"), "tshirt");
  assert.equal(m.tipo("felpa girocollo"), "felpe");
});

test("giudizio a fasce", () => {
  assert.equal(m.giudizio(0.9), "Ottimo");
  assert.equal(m.giudizio(0.75), "Buono");
  assert.equal(m.giudizio(0.6), "Discreto");
  assert.equal(m.giudizio(0.3), "Azzardato");
});

test("filtra per tipo, famiglia, stagione, stato e testo", () => {
  const capi = m.prepara([
    capo("1", "t-shirt", "#191d1f", { marca: "Gas", stagione: ["estate"] }),
    capo("2", "jeans", "#2c3e5c", { stato: "dismesso" }),
    capo("3", "maglione", "#d8aa44", { stagione: ["inverno"], materiale: "100% lana merino" }),
  ]);
  const ids = (f) => m.filtra(capi, f).map((c) => c.id);
  assert.deepEqual(ids({ stato: "attivo" }), ["1", "3"]);
  assert.deepEqual(ids({ stato: "tutti", tipi: ["pantaloni"] }), ["2"]);
  assert.deepEqual(ids({ famiglie: ["gialli", "scuri"] }), ["1", "3"]);
  assert.deepEqual(ids({ stagioni: ["inverno"] }), ["2", "3"]);
  assert.deepEqual(ids({ testo: "gas" }), ["1"]);
  assert.deepEqual(ids({ testo: "merino" }), ["3"]);
});

test("faccette: conteggi che tengono conto degli altri filtri, non del proprio gruppo", () => {
  const capi = m.prepara([
    capo("1", "felpa", "#2d4a6e", { stagione: ["inverno"] }),
    capo("2", "felpa", "#1e1e20", { stagione: ["inverno", "autunno"] }),
    capo("3", "camicia", "#2d4a6e", { stagione: ["estate"] }),
    capo("4", "jeans", "#2c3e5c", { stato: "dismesso" }),
  ]);
  const f = { stato: "attivo", tipi: ["felpe"], famiglie: [], stagioni: [], occasioni: [] };
  assert.deepEqual(m.faccette(capi, f, "tipi"), { felpe: 2, camicie: 1 });
  assert.deepEqual(m.faccette(capi, f, "famiglie"), { blu: 1, scuri: 1 });
  assert.deepEqual(m.faccette(capi, f, "stagioni"), { inverno: 2, autunno: 1 });
  // il proprio gruppo non restringe: con un colore scelto gli altri colori contano ancora
  assert.deepEqual(m.faccette(capi, { ...f, famiglie: ["blu"] }, "famiglie"), { blu: 1, scuri: 1 });
  assert.deepEqual(m.faccette(capi, { ...f, famiglie: ["blu"] }, "tipi"), { felpe: 1, camicie: 1 });
  assert.deepEqual(m.faccette(capi, { stato: "attivo", tipi: ["pantaloni"] }, "stato"), { dismesso: 1 });
  assert.deepEqual(m.faccette(capi, { ...f, testo: "camicia" }, "tipi"), { camicie: 1 });
});

test("relazioni cromatiche", () => {
  const [nero, senape, navy, petrolio, bianco, jeans] = m.prepara([
    capo("a", "t-shirt", "#191d1f"), capo("b", "maglione", "#d8aa44"), capo("c", "pantalone", "#1f2a44"),
    capo("d", "pantalone", "#1f4e5a"), capo("e", "camicia", "#f1f1ed"), capo("f", "jeans", "#2c3e5c"),
  ]);
  assert.equal(m.relazione(senape, navy), "neutro+colore", "il navy fa da neutro");
  assert.equal(m.relazione(senape, m.prepara([capo("z", "pantalone", "#3b5bb0")])[0]), "complementari");
  assert.equal(m.relazione(navy, petrolio), "neutro+colore");
  const [blu, celeste] = m.prepara([capo("y1", "maglione", "#3b5bb0"), capo("y2", "pantalone", "#2f8fb8")]);
  assert.equal(m.relazione(blu, celeste), "analoghi");
  assert.equal(m.relazione(nero, senape), "neutro+colore");
  assert.equal(m.relazione(nero, bianco), "neutri");
  assert.ok(jeans.neutro, "il denim conta come neutro");
  // stessa luce tra neutri -> monocromatico, punteggio più basso del contrasto
  const [n2] = m.prepara([capo("g", "pantalone", "#1c1c1e")]);
  assert.equal(m.relazione(nero, n2), "monocromatico");
  assert.ok(m.coppia(nero, bianco).punteggio > m.coppia(nero, n2).punteggio);
});

test("viso: profilo a sottotono caldo", () => {
  const [nero, senape, navy, pant] = m.prepara([
    capo("a", "t-shirt", "#191d1f"), capo("b", "maglione", "#d8aa44", { colore: "giallo senape" }),
    capo("c", "polo", "#1f2a44"), capo("d", "jeans", "#d8aa44"),
  ]);
  assert.ok(m.viso(nero).delta < 0);
  assert.ok(m.viso(senape).delta > 0);
  assert.ok(m.viso(navy).delta > 0);
  assert.equal(m.viso(pant), null, "i pantaloni non stanno vicino al viso");
});

const ARMADIO = () =>
  m.prepara([
    capo("top", "maglione", "#d8aa44", { colore: "giallo senape", stagione: ["autunno", "inverno"] }),
    capo("p1", "pantalone", "#1f2a44", { colore: "blu navy" }),
    capo("p2", "jeans", "#2c3e5c", { colore: "blu denim scuro" }),
    capo("p3", "pantalone", "#d9a75a", { colore: "giallo grano" }),
    capo("p4", "pantalone elegante", "#1c1c1e", { colore: "nero", occasione: ["elegante", "cerimonia"] }),
    capo("pe", "pantalone", "#cbb994", { colore: "beige", stagione: ["estate"] }),
    capo("s1", "sneaker", "#f4f4f1", { colore: "bianco" }),
    capo("s2", "stivale", "#6b4a33", { colore: "marrone" }),
    capo("b1", "cintura", "#6b4a33", { colore: "marrone" }),
    capo("b2", "cintura", "#1c1c1e", { colore: "nero" }),
    capo("t2", "t-shirt", "#191d1f"),
  ]);

test("outfit: uno per slot, niente doppioni, stagione e formalità rispettate", () => {
  const capi = ARMADIO();
  const top = capi[0];
  const { outfit, mancanti } = m.outfit(top, capi, { n: 3 });
  assert.equal(outfit.length, 3);
  assert.deepEqual(mancanti, []);
  for (const o of outfit) {
    assert.equal(o.pezzi[0], top);
    const slots = o.pezzi.map((p) => p.slot);
    assert.equal(new Set(slots).size, slots.length, "uno per slot");
    assert.ok(!o.pezzi.some((p) => p.id === "pe"), "fuori stagione");
    assert.ok(!o.pezzi.some((p) => p.id === "p4"), "troppo elegante per un capo casual");
    assert.deepEqual(slots.slice().sort(), ["base", "belt", "bottom", "mid", "shoes"]);
    assert.ok(o.punteggio >= 0 && o.punteggio <= 1);
    assert.ok(o.perche.length >= 2);
  }
  const chiavi = outfit.map((o) => o.pezzi.map((p) => p.id).join());
  assert.equal(new Set(chiavi).size, 3, "tre outfit diversi");
  // i blu (navy e denim, neutri) battono il giallo grano tono su tono
  assert.ok(m.coppia(top, capi[1]).punteggio > m.coppia(top, capi[3]).punteggio);
  assert.ok(outfit.some((o) => o.perche[0].tipo === "neutro+colore"));
});

test("outfit: cintura in tinta con scarpe non sneaker", () => {
  const capi = ARMADIO();
  const { outfit } = m.outfit(capi[0], capi, { n: 5 });
  const conStivale = outfit.find((o) => o.pezzi.some((p) => p.id === "s2"));
  assert.ok(conStivale);
  assert.equal(conStivale.pezzi.find((p) => p.slot === "belt").id, "b1");
});

test("motivazioni: niente regola cintura/scarpe con le sneaker", () => {
  const capi = ARMADIO();
  const [top, , , , , , sneaker, stivale, cintura] = capi;
  assert.ok(!m.perche([top, capi[1], sneaker, cintura], top).some((r) => r.tipo === "cintura"));
  assert.ok(m.perche([top, capi[1], stivale, cintura], top).some((r) => r.tipo === "cintura"));
});

test("outfit: slot mancanti segnalati, pool vuoto -> nessun outfit", () => {
  const capi = ARMADIO();
  // solo strati: propone comunque cosa mettere sotto e segnala il resto
  const soloStrati = m.outfit(capi[0], [capi[0], capi[10]]);
  assert.deepEqual(soloStrati.mancanti, ["bottom", "shoes", "belt"]);
  assert.deepEqual(soloStrati.outfit[0].pezzi.map((p) => p.id), ["top", "t2"]);
  assert.deepEqual(m.outfit(capi[0], [capi[0]]).outfit, []);
  const senzaCinture = m.outfit(capi[0], capi.filter((c) => c.slot !== "belt"));
  assert.deepEqual(senzaCinture.mancanti, ["belt"]);
  assert.ok(senzaCinture.outfit.length > 0);
});

test("outfit approvato riceve il bonus e la motivazione", () => {
  const capi = ARMADIO();
  const approvati = [["top", "t2", "p3", "s1", "b2"]];
  const base = m.punteggioOutfit(capi.filter((c) => approvati[0].includes(c.id)));
  const bonus = m.punteggioOutfit(capi.filter((c) => approvati[0].includes(c.id)), approvati);
  assert.ok(bonus > base);
  const { outfit } = m.outfit(capi[0], capi, { approvati, n: 3 });
  const app = outfit.find((o) => o.pezzi.map((p) => p.id).sort().join() === [...approvati[0]].sort().join());
  assert.ok(app, "l'approvato è tra i proposti");
  assert.ok(app.perche.some((r) => r.tipo === "approvato"));
});

test("strati: mai due capi dello stesso strato (pile + felpa, t-shirt + camicia)", () => {
  const capi = m.prepara([
    capo("pile", "pile", "#d8aa44"), capo("felpa", "felpa con cappuccio", "#2c2e2f"),
    capo("magl", "maglione", "#e2dfc6"), capo("tee", "t-shirt", "#191d1f"), capo("cam", "camicia", "#f1f1ed"),
    capo("j", "jeans", "#2c3e5c"), capo("s", "sneaker", "#f4f4f1"),
  ]);
  for (const scelto of capi.slice(0, 5)) {
    const { outfit } = m.outfit(scelto, capi, { n: 5 });
    assert.ok(outfit.length > 0, scelto.id);
    for (const o of outfit) {
      assert.ok(o.pezzi.filter((p) => p.slot === "mid").length <= 1, `${scelto.id}: al massimo uno strato sopra`);
      assert.equal(o.pezzi.filter((p) => p.slot === "base").length, 1, `${scelto.id}: una base`);
    }
  }
});

test("strati: una t-shirt estiva va sotto un maglione invernale", () => {
  const capi = m.prepara([
    capo("tee", "t-shirt", "#191d1f", { stagione: ["primavera", "estate"] }),
    capo("magl", "maglione", "#e2dfc6", { stagione: ["autunno", "inverno"] }),
    capo("lino", "pantalone", "#cbb994", { stagione: ["estate"] }),
    capo("j", "jeans", "#2c3e5c", { stagione: ["autunno", "inverno"] }),
  ]);
  const { outfit } = m.outfit(capi[0], capi, { n: 5 });
  assert.ok(outfit.some((o) => o.pezzi.some((p) => p.id === "magl")));
  // ma un maglione invernale non va coi pantaloni di lino estivi
  for (const o of outfit) assert.ok(!(o.pezzi.some((p) => p.id === "magl") && o.pezzi.some((p) => p.id === "lino")));
  assert.ok(outfit[0].perche.some((r) => r.tipo === "strati"));
});

test("giacca scelta: servono base, pantaloni, scarpe", () => {
  const capi = m.prepara([
    capo("g", "giacca", "#474e5e"), capo("t", "t-shirt", "#f1f1ed"), capo("p", "jeans", "#2c3e5c"),
    capo("s", "sneaker", "#f4f4f1"),
  ]);
  const { outfit, mancanti } = m.outfit(capi[0], capi);
  assert.deepEqual(mancanti, ["belt"]);
  assert.deepEqual(outfit[0].pezzi.map((p) => p.slot), ["mid", "base", "bottom", "shoes"]);
});

test("outfit: senza limite li propone tutti, una volta sola, il migliore per primo", () => {
  const capi = ARMADIO();
  const top = capi[0];
  const { outfit } = m.outfit(top, capi);
  // candidati validi: base t2; pantaloni p1 p2 p3 (pe fuori stagione, p4 troppo elegante); scarpe s1 s2; cinture b1 b2
  assert.equal(outfit.length, 1 * 3 * 2 * 2);
  const chiavi = outfit.map((o) => o.pezzi.map((p) => p.id).join());
  assert.equal(new Set(chiavi).size, outfit.length, "nessun doppione");
  const migliore = Math.max(...outfit.map((o) => o.punteggio));
  assert.equal(outfit[0].punteggio, migliore);
});

test("outfit: perSlot limita i candidati per ruolo", () => {
  const capi = ARMADIO();
  const { outfit } = m.outfit(capi[0], capi, { perSlot: 1 });
  assert.equal(outfit.length, 1);
});

test("motivazioni strati: chi è il neutro", () => {
  const [panna, oliva, nero] = m.prepara([
    capo("m", "maglione", "#e2dfc6"), capo("o", "polo", "#a0532f", { colore: "ruggine" }), capo("n", "t-shirt", "#191d1f", { colore: "nero" }),
  ]);
  const strati = (pz) => m.perche(pz, pz[0]).find((r) => r.tipo === "strati").testo;
  assert.match(strati([panna, oliva]), /tocco di colore sotto un neutro/);
  const [senape] = m.prepara([capo("s", "maglione", "#d8aa44")]);
  assert.match(strati([senape, nero]), /neutro che non disturba/);
});

test("outfit del giorno: stabile nel giorno, cambia col giro, rispetta la stagione", () => {
  const capi = m.prepara([
    { id: "t1", categoria: "t-shirt", colore: "nero", hex: "#1e1e1e", stagione: ["estate"], occasione: ["casual"] },
    { id: "t2", categoria: "t-shirt", colore: "bianco", hex: "#eeeeea", stagione: ["estate"], occasione: ["casual"] },
    { id: "f1", categoria: "felpa", colore: "oliva", hex: "#5f5e3a", stagione: ["autunno", "inverno"], occasione: ["casual"] },
    { id: "f2", categoria: "felpa", colore: "ruggine", hex: "#a0532f", stagione: ["autunno", "inverno"], occasione: ["casual"] },
    { id: "f3", categoria: "maglione", colore: "azzurro", hex: "#b2c6cf", stagione: ["primavera"], occasione: ["casual"] },
    { id: "j1", categoria: "jeans", colore: "blu", hex: "#33424d", stagione: ["autunno", "inverno"], occasione: ["casual"] },
    { id: "j2", categoria: "jeans", colore: "chiaro", hex: "#9dafb2", stagione: ["primavera", "estate"], occasione: ["casual"] },
  ]);
  const nov = new Date(2026, 10, 23);
  const a = m.delGiorno(capi, nov), b = m.delGiorno(capi, nov);
  assert.equal(a.stagione, "autunno");
  assert.deepEqual(a.outfit.pezzi.map((p) => p.id), b.outfit.pezzi.map((p) => p.id));
  assert.equal(a.scelto.slot, "mid");
  assert.ok(a.outfit.pezzi.every((p) => p.id !== "f3" && p.id !== "j2"), "niente capi fuori stagione");
  const giri = new Set([0, 1, 2, 3, 4, 5].map((g) => m.delGiorno(capi, nov, g).outfit.pezzi.map((p) => p.id).join()));
  assert.ok(giri.size > 1, "un altro giro propone altro");
  const lug = m.delGiorno(capi, new Date(2026, 6, 10));
  assert.equal(lug.scelto.slot, "base");
  assert.ok(lug.outfit.pezzi.every((p) => p.slot !== "mid"));
  assert.equal(m.delGiorno([], nov).outfit, null);
  for (let g = 0; g < 8; g++) assert.ok(m.viso(m.delGiorno(capi, nov, g).scelto).voto >= 0.6, "parte da un capo che sta bene col viso");
  // ieri hai messo l'outfit di oggi: se c'è un'alternativa, oggi i capi grandi cambiano
  const ieri = a.outfit.pezzi.map((p) => p.id);
  const dopo = m.delGiorno(capi, nov, 0, [], null, null, ieri);
  const grandi = (o) => o.outfit.pezzi.filter((p) => ["base", "mid", "bottom"].includes(p.slot)).map((p) => p.id);
  assert.notDeepEqual(grandi(dopo), grandi(a), "non lo stesso outfit di fila");
  assert.ok(!ieri.includes(dopo.scelto.id), "parte da uno strato non messo ieri");
});

test("recenti: i capi degli ultimi giorni, oggi escluso", () => {
  const oggi = new Date(2026, 10, 28, 15);
  const g = (n) => new Date(2026, 10, 28 - n).setHours(0, 0, 0, 0);
  const st = [{ giorno: g(0), ids: ["oggi"] }, { giorno: g(1), ids: ["ieri"] }, { giorno: g(3), ids: ["tre"] }, { giorno: g(4), ids: ["quattro"] }];
  assert.deepEqual(m.recenti(st, oggi), ["ieri", "tre"]);
  assert.deepEqual(m.recenti([], oggi), []);
});

test("filtra per strato (sopra, sotto, pantaloni)", () => {
  const capi = m.prepara([
    { id: "1", categoria: "t-shirt", colore: "nero", hex: "#1e1e1e" },
    { id: "2", categoria: "felpa con cappuccio", colore: "oliva", hex: "#5f5e3a" },
    { id: "3", categoria: "pile", colore: "senape", hex: "#d8aa44" },
    { id: "4", categoria: "jeans", colore: "blu", hex: "#33424d" },
  ]);
  const ids = (f) => m.filtra(capi, f).map((c) => c.id).join();
  assert.equal(ids({ ruoli: ["mid"] }), "2,3");
  assert.equal(ids({ ruoli: ["base", "bottom"] }), "1,4");
  assert.equal(ids({ ruoli: [] }), "1,2,3,4");
});

test("pelle: caldi e profondi in alto, nero e freddi chiari in basso; conta nell'ordine", () => {
  const [nero, oliva, ruggine, azzurro, panna, navyNome, jeans, tee, maglia] = m.prepara([
    capo("a", "felpa", "#191d1f", { colore: "nero" }), capo("b", "felpa", "#5f5e3a", { colore: "verde oliva" }),
    capo("c", "felpa", "#a0532f", { colore: "ruggine" }), capo("d", "felpa", "#bbcadb", { colore: "azzurro polvere" }),
    capo("e", "felpa", "#e5e5da", { colore: "panna" }), capo("f", "felpa", "#202428", { colore: "blu navy" }),
    capo("g", "jeans", "#1d2426"), capo("h", "t-shirt", "#1e2328", { colore: "blu notte" }),
    capo("i", "maglia manica lunga", "#333b48"),
  ]);
  assert.equal(maglia.slot, "mid", "la maglia a manica lunga si mette sopra");
  assert.ok(m.viso(oliva).voto > m.viso(panna).voto && m.viso(ruggine).voto > m.viso(panna).voto);
  assert.ok(m.viso(panna).voto > m.viso(azzurro).voto && m.viso(azzurro).voto > m.viso(nero).voto);
  assert.ok(m.viso(navyNome).voto > m.viso(nero).voto, "navy quasi nero non è nero");
  assert.match(m.viso(oliva).testo, /^Verde oliva vicino al viso/);
  assert.equal(m.giudizioPelle(m.pelleOutfit([oliva, tee, jeans])), "Valorizza");
  assert.equal(m.giudizioPelle(m.pelleOutfit([nero, tee, jeans])), "Spegne");
  const { outfit: o } = m.outfit(jeans, [nero, oliva, azzurro, tee, jeans]);
  const primo = o[0].pezzi.find((p) => p.slot === "mid");
  assert.equal(primo.id, "b", "a parità di armonia vince il colore che sta bene alla pelle");
  assert.ok(o.every((x) => typeof x.pelle === "number"));
});

test("percentuale del materiale cercato", () => {
  assert.equal(m.percentuale("8,6% lana, 91,4% acrilico", "lana"), 8.6);
  assert.equal(m.percentuale("8,6% lana, 91,4% acrilico", "acrilico"), 91.4);
  assert.equal(m.percentuale("cotone 98%, elastan 2%", "cotone"), 98);
  assert.equal(m.percentuale("70% cotone, 30% cotone riciclato", "cotone"), 100);
  assert.equal(m.percentuale("50% lana merino, 50% cotone", "merino"), 50);
  assert.equal(m.percentuale("pelle", "pelle"), 100);
  assert.equal(m.percentuale("100% cotone", "lana"), -1);
  assert.equal(m.percentuale("100% cotone", ""), -1);
  assert.equal(m.percentuale(undefined, "lana"), -1);
});

test("senza pelle nel profilo: niente voto pelle, outfit del giorno funziona", () => {
  m.impostaPelle(null);
  try {
    const capi = m.prepara([capo("1", "maglione", "#6b2a34"), capo("2", "t-shirt", "#f1f1ed"), capo("3", "jeans", "#2c3e5c")]);
    assert.equal(m.viso(capi[0]), null);
    assert.equal(m.outfit(capi[0], capi).outfit[0].pelle, undefined);
    assert.ok(m.delGiorno(capi, new Date(2026, 10, 23)).scelto);
  } finally { m.impostaPelle("#ddb095"); }
});

test("i capi da casa non entrano negli abbinamenti", () => {
  const capi = m.prepara([
    capo("1", "maglione", "#6b2a34"), capo("2", "t-shirt", "#f1f1ed"), capo("3", "jeans", "#2c3e5c"),
    capo("4", "pile", "#3b5772", { stato: "casa" }), capo("5", "felpa", "#5f5e3a"),
  ]);
  const ids = m.outfit(capi[1], capi).outfit.flatMap((o) => o.pezzi.map((p) => p.id));
  assert.ok(ids.includes("1") && !ids.includes("4"));
  assert.deepEqual(m.outfit(capi[3], capi), { outfit: [], mancanti: [] });
  assert.deepEqual(m.filtra(capi, { stato: "casa" }).map((c) => c.id), ["4"]);
  assert.ok(!m.filtra(capi, { stato: "attivo" }).some((c) => c.id === "4"));
});

test("ordine arcobaleno: solo sopra, bianchi → caldi → blu → verdi → neri", () => {
  const capi = m.prepara([
    capo("n", "t-shirt", "#222422"), capo("v", "maglione", "#2a322e"), capo("w2", "camicia", "#bcc7c5"), capo("b2", "maglione", "#254059"),
    capo("b1", "camicia", "#95bed5"), capo("m", "felpa", "#846d4f"), capo("g", "maglione", "#e6d78e"),
    capo("p", "maglione", "#e2dfc6"), capo("w", "camicia", "#e6e7dd"), capo("r", "maglione", "#cdb3b1"),
    capo("j", "jeans", "#e6e7dd"), capo("x", "t-shirt", "#ffffff", { stato: "dismesso" }),
    capo("k", "pile", "#141a20", { stato: "casa" }),
  ]);
  assert.deepEqual(m.ordineArcobaleno(capi).map((c) => c.id), ["w2", "w", "p", "g", "m", "r", "b1", "b2", "k", "v", "n"]);
});

test("outfit builder: più capi fissati, completa solo gli strati liberi", () => {
  const capi = m.prepara([
    capo("t", "t-shirt", "#f1f1ed"), capo("t2", "t-shirt", "#191d1f"), capo("f", "felpa", "#1f2a44"),
    capo("j", "jeans", "#33424d"), capo("j2", "jeans", "#dce1d4"), capo("s", "sneaker", "#f1f1ed"),
    capo("c", "cintura", "#3b3530"),
  ]);
  const [t, , f, j] = capi;
  const { outfit: o } = m.outfitDa([t, j], capi);
  assert.ok(o.length > 0);
  for (const x of o) {
    assert.ok(x.pezzi.includes(t) && x.pezzi.includes(j));
    assert.equal(new Set(x.pezzi.map((p) => p.slot)).size, x.pezzi.length); // uno per strato
  }
  for (let i = 1; i < o.length; i++) assert.ok(o[i - 1].punteggio >= o[i].punteggio - 0.5);
  // due capi nello stesso strato non stanno insieme
  assert.equal(m.outfitDa([t, capi[1]], capi).doppi, true);
  // tutti gli strati fissati: un solo outfit, quello
  assert.equal(m.outfitDa(capi.filter((c) => c.id !== "t2" && c.id !== "j2"), capi).outfit.length, 1);
  assert.deepEqual(m.outfitDa([f], capi).outfit[0].pezzi.length, m.outfit(f, capi).outfit[0].pezzi.length);
});

test("strato sopra facoltativo: d'estate la polo va da sola, d'inverno serve lo strato", () => {
  const estate = { stagione: ["primavera", "estate"] }, inverno = { stagione: ["autunno", "inverno"] };
  const capi = m.prepara([
    capo("polo", "polo", "#263c47", estate), capo("magl", "maglione", "#e2dfc6", { stagione: ["primavera", "autunno"] }),
    capo("j", "jeans", "#dce1d4", estate), capo("s", "sneaker", "#d2d4ce"),
    capo("jw", "jeans", "#1d2426", inverno), capo("mw", "maglione", "#2a322e", inverno),
  ]);
  const [polo, , , , jw] = capi;
  const { outfit: o } = m.outfit(polo, capi);
  assert.ok(!o[0].pezzi.some((p) => p.slot === "mid"), "la polo da sola batte la polo sotto il maglione");
  assert.ok(o.some((x) => x.pezzi.some((p) => p.slot === "mid")), "lo strato resta tra le proposte");
  // i jeans invernali non reggono un outfit senza strato
  for (const x of m.outfit(jw, capi).outfit) assert.ok(x.pezzi.some((p) => p.slot === "mid"));
});

test("valuta: un preferito ha voto, motivi e pezzi come gli outfit proposti", () => {
  const capi = m.prepara([
    { id: "t", categoria: "t-shirt", hex: "#f1f1ed", colore: "bianco", stato: "attivo", stagione: ["estate"], occasione: ["casual"] },
    { id: "j", categoria: "jeans", hex: "#33424d", colore: "blu", stato: "attivo", stagione: ["estate"], occasione: ["casual"] },
    { id: "s", categoria: "sneaker", hex: "#d2d4ce", colore: "grigio", stato: "attivo", stagione: ["estate"], occasione: ["casual"] },
  ]);
  const o = m.valuta(capi, capi[0], [["t", "j", "s"]]);
  assert.equal(o.pezzi.length, 3);
  assert.ok(o.punteggio > 0 && o.punteggio <= 1);
  assert.ok(Array.isArray(o.perche) && o.perche.length);
});

test("meteo: la temperatura sceglie gli strati, con la pioggia niente scarpe in tela", () => {
  const tutte = ["primavera", "estate", "autunno", "inverno"];
  const capi = m.prepara([
    { id: "t", categoria: "t-shirt", hex: "#f1f1ed", colore: "bianco", stato: "attivo", stagione: tutte, occasione: ["casual"] },
    { id: "w", categoria: "maglione", hex: "#254059", colore: "blu", materiale: "lana", stato: "attivo", stagione: ["autunno", "inverno"], occasione: ["casual"] },
    { id: "j", categoria: "jeans", hex: "#33424d", colore: "blu", stato: "attivo", stagione: tutte, occasione: ["casual"] },
    { id: "c", categoria: "sneaker", hex: "#d2d4ce", colore: "grigio", materiale: "tela di cotone", stato: "attivo", stagione: tutte, occasione: ["casual"] },
    { id: "s", categoria: "sneaker", hex: "#f1f1ed", colore: "bianco", materiale: "mesh + sintetico", stato: "attivo", stagione: ["primavera", "estate"], occasione: ["casual"] },
  ]);
  const d = new Date(2026, 6, 15); // luglio: senza meteo sarebbe estate
  const ids = (r) => r.outfit.pezzi.map((p) => p.id);
  assert.ok(ids(m.delGiorno(capi, d, 0, [], { min: 2, max: 8, pioggia: 0 })).includes("w"), "freddo: maglione anche a luglio");
  assert.ok(!ids(m.delGiorno(capi, d, 0, [], { min: 24, max: 32, pioggia: 0 })).includes("w"), "caldo: niente lana");
  for (let g = 0; g < 5; g++) {
    const pz = ids(m.delGiorno(capi, d, g, [], { min: 2, max: 8, pioggia: 80 }));
    assert.ok(!pz.includes("c") && pz.includes("s"), "pioggia: niente tela; le scarpe estive si usano anche d'inverno");
  }
  assert.deepEqual(m.stagioniMeteo({ min: 25, max: 31 }), ["estate"]);
});

test("alternative: cambia un pezzo, gli altri restano fermi, mai combinazioni vietate", () => {
  const tutte = ["primavera", "estate", "autunno", "inverno"];
  const k = (id, categoria, hex, extra = {}) => ({ id, categoria, hex, colore: "x", stato: "attivo", stagione: tutte, occasione: ["casual"], ...extra });
  const capi = m.prepara([
    k("h", "felpa con cappuccio", "#2c2e2f"), k("t", "t-shirt", "#f1f1ed"), k("c", "camicia", "#bbc8da"),
    k("p", "polo", "#263c47"), k("j", "jeans", "#748991"), k("s", "sneaker", "#d2d4ce"),
  ]);
  const [h, t, c, p, j, s] = capi;
  const alt = m.alternative([h, t, j, s], "base", capi);
  assert.equal(alt.length, 0, "sotto la hoodie niente camicia né polo");
  const alt2 = m.alternative([t, j, s], "base", capi);
  assert.deepEqual(alt2.map((o) => o.pezzi.find((x) => x.slot === "base").id).sort(), ["c", "p"]);
  assert.ok(alt2.every((o) => o.pezzi.includes(j) && o.pezzi.includes(s)));
  assert.ok(alt2[0].punteggio >= alt2[1].punteggio);
});

test("famiglie dei filtri: rosa antico è rosa, navy desaturato è blu, panna resta chiaro", () => {
  const f = (hex) => m.famiglia(m.oklch(hex));
  assert.equal(f("#cdb3b1"), "rosa");
  assert.equal(f("#333b48"), "blu");
  assert.equal(f("#bbc8da"), "blu");
  assert.equal(f("#e3e3d1"), "chiari");
  assert.equal(f("#a7a791"), "grigi");
  assert.equal(f("#a83a32"), "rossi");
});

test("diversi: i primi n non si ripetono nei pezzi grandi, poi il resto dal migliore", () => {
  const tutte = ["primavera", "estate", "autunno", "inverno"];
  const k = (id, categoria, hex) => ({ id, categoria, hex, colore: "x", stato: "attivo", stagione: tutte, occasione: ["casual"] });
  const [t, j1, j2, s1, s2, b1, b2, b3] = m.prepara([
    k("t", "t-shirt", "#f1f1ed"), k("j1", "jeans", "#748991"), k("j2", "chino", "#cbb994"),
    k("s1", "sneaker", "#d2d4ce"), k("s2", "stivali", "#4a3424"), k("b1", "cintura", "#4a3424"), k("b2", "cintura", "#191d1f"), k("b3", "cintura", "#8a8d90"),
  ]);
  const o = (pezzi, punteggio) => ({ pezzi, punteggio });
  // i tre migliori cambiano solo la cintura
  const lista = [o([t, j1, s1, b1], 0.9), o([t, j1, s1, b2], 0.89), o([t, j1, s1, b3], 0.88), o([t, j2, s2, b1], 0.8), o([t, j1, s2, b1], 0.7)];
  const r = m.diversi(lista, 2);
  assert.equal(r.length, lista.length, "nessun outfit perso");
  assert.equal(new Set(r).size, lista.length);
  assert.equal(r[0], lista[0], "il migliore resta primo");
  assert.equal(r[1], lista[3], "il secondo cambia pantaloni e scarpe, non solo la cintura");
  assert.deepEqual(r.slice(2), [lista[1], lista[2], lista[4]], "poi gli altri dal migliore");
  assert.deepEqual(m.diversi([], 5), []);
  assert.deepEqual(m.diversi(lista, 0).map((x) => x.punteggio), [0.9, 0.89, 0.88, 0.8, 0.7]);
});

test("perche: i neutri non ripetono lo stacco quando sono entrambi chiari", () => {
  const tutte = ["primavera", "estate", "autunno", "inverno"];
  const k = (id, categoria, hex, colore) => ({ id, categoria, hex, colore, stato: "attivo", stagione: tutte, occasione: ["casual"] });
  const [panna, beige, nero] = m.prepara([k("p", "felpa", "#e6e6dc", "bianco panna"), k("b", "chino", "#bcae94", "beige"), k("n", "jeans", "#1e211e", "nero")]);
  const chiaro = m.perche([panna, beige], panna).map((x) => x.testo).join(" ");
  assert.doesNotMatch(chiaro, /chiaro e scuro/);
  assert.match(chiaro, /contrasto morbido/);
  const netto = m.perche([panna, nero], panna);
  assert.match(netto[0].testo, /stacco netto tra chiaro e scuro/);
  assert.ok(!netto.some((x) => x.tipo === "luce"), "la luce non si ripete in una seconda riga");
});

test("tre: la più armoniosa, una più elegante, una più audace, mai ripetute", () => {
  const tutte = ["primavera", "estate", "autunno", "inverno"];
  const k = (id, categoria, hex, occasione = ["casual"]) => ({ id, categoria, hex, colore: "x", stato: "attivo", stagione: tutte, occasione });
  const [t, cam, j, chino, sn, mocc, rossa] = m.prepara([
    k("t", "t-shirt", "#e8e6df"), k("cam", "camicia", "#e9ecef", ["elegante"]), k("j", "jeans", "#33424d"),
    k("chino", "chino", "#2a2c30", ["elegante"]), k("sn", "sneaker", "#ecebe6"), k("mocc", "mocassini", "#3b2a20", ["elegante"]),
    k("rossa", "felpa", "#b2302a"),
  ]);
  const o = (pezzi, punteggio) => ({ pezzi, punteggio });
  const calmo = o([t, j, sn], 0.95), formale = o([cam, chino, mocc], 0.8), acceso = o([rossa, t, j, sn], 0.75), azzardo = o([rossa, cam, chino, mocc], 0.4);
  const r = m.tre([acceso, azzardo, formale, calmo]);
  assert.deepEqual(r.slice(0, 3).map((x) => x.carattere), ["armonioso", "elegante", "audace"]);
  assert.equal(r[0].pezzi, calmo.pezzi, "prima la più armoniosa");
  assert.equal(r[1].pezzi, formale.pezzi);
  assert.equal(r[2].pezzi, acceso.pezzi, "l'azzardata non è mai l'audace");
  assert.deepEqual(r[1].cambia, [cam, chino, mocc], "l'elegante dice cosa cambia rispetto alla prima");
  assert.deepEqual(r[2].cambia, [rossa]);
  assert.equal(r.length, 4, "nessun outfit perso");
  assert.equal(new Set(r.map((x) => x.pezzi)).size, 4);
  // senza un'alternativa più elegante, la seconda arriva dai diversi senza etichetta
  const r2 = m.tre([calmo, o([t, j, mocc], 0.7)]);
  assert.deepEqual(r2.map((x) => x.carattere), ["armonioso", "elegante"]);
  // cambiare solo la cintura non fa un carattere
  const [b1, b2] = m.prepara([k("b1", "cintura", "#3b2a20"), k("b2", "cintura", "#191d1f", ["elegante"])]);
  const r3 = m.tre([o([t, j, sn, b1], 0.95), o([t, j, sn, b2], 0.9)]);
  assert.deepEqual(r3.map((x) => x.carattere), ["armonioso", "alternativa"], "solo la cintura: un'altra idea, non un carattere");
  // senza elegante né audace, la seconda prende il nome dalla differenza vera
  const [jl] = m.prepara([k("jl", "jeans", "#c9ced3")]);
  const r4 = m.tre([o([t, j, sn], 0.95), o([t, jl, sn], 0.9)]);
  assert.equal(r4[1].carattere, "luminoso");
  assert.deepEqual(r4[1].cambia, [jl]);
  // il titolo nomina il capo che solo quella proposta ha: stesso tipo di un'altra → anche il colore
  assert.equal(r4[1].etichetta, `Con jeans ${jl.nomeColore}`);
  assert.equal(r3[1].etichetta, `Con cintura ${b2.nomeColore}`);
  assert.equal(r[2].etichetta, "Con felpa", "lo strato sopra si vede più della maglia");
  assert.equal(r[1].etichetta, "Con camicia", "senza strato sopra, la camicia è la prima cosa che si vede");
  // due proposte che differiscono solo nelle scarpe: il titolo dice anche le scarpe
  const r5 = m.tre([o([t, j, sn], 0.95), o([t, jl, sn], 0.9), o([t, jl, mocc], 0.85)]);
  const di = (x) => r5.find((o) => o.pezzi.includes(jl) && o.pezzi.includes(x)).etichetta;
  assert.equal(di(mocc), `Con jeans ${jl.nomeColore} e mocassini`);
  assert.equal(di(sn), `Con jeans ${jl.nomeColore} e sneaker`, "contro la prima i jeans, contro l'altra le scarpe");
  assert.deepEqual(m.tre([]), []);
  assert.deepEqual(m.tre([calmo]).map((x) => x.carattere), ["armonioso"]);
});

test("titoloOutfit: titoli descrittivi dai colori veri", () => {
  const k = (id, categoria, hex, colore) => ({ id, categoria, hex, colore, stato: "attivo", stagione: [], occasione: ["casual"] });
  const c = Object.fromEntries(m.prepara([
    k("felpaPanna", "felpa con cappuccio", "#e6e6dc", "bianco panna"), k("tNera", "t-shirt", "#191d1f", "nero"),
    k("jScuri", "jeans", "#33424d", "blu denim scuro"), k("jNeri", "jeans", "#1e211e", "nero"), k("jChiari", "jeans", "#7f979f", "blu denim chiaro"),
    k("pBianco", "pantalone", "#e6e7db", "bianco"), k("sNere", "sneaker", "#181517", "bianco/nero"), k("sAzzurre", "sneaker", "#5271a2", "azzurro"),
    k("sBianche", "sneaker", "#d2d4ce", "bianco totale"), k("stivali", "stivale", "#b0642c", "wheat (giallo grano)"),
    k("verde", "felpa con cappuccio", "#323d3a", "verde scuro"), k("navy", "felpa girocollo", "#202428", "blu navy"),
    k("cuoio", "cintura", "#826846", "cuoio"), k("maglNera", "maglione", "#1c1e1d", "nero"), k("camAzz", "camicia", "#bbc8da", "azzurro chiaro"),
  ]).map((x) => [x.id, x]));
  const t = (...ids) => m.titoloOutfit(ids.map((i) => c[i]));
  assert.equal(t("felpaPanna", "tNera", "jScuri", "stivali", "cuoio"), "Panna e denim scuro");
  assert.equal(t("maglNera", "tNera", "jNeri", "sAzzurre"), "Scuro con accento azzurro");
  assert.equal(t("maglNera", "tNera", "jNeri", "sNere"), "Tutto nero");
  assert.equal(t("maglNera", "jNeri", "sBianche"), "Nero su nero");
  assert.equal(t("felpaPanna", "pBianco", "sBianche"), "Tutto chiaro");
  assert.equal(t("verde", "tNera", "jChiari", "sAzzurre", "cuoio"), "Verde e denim chiaro", "il verde scuro non è 'solo neutri'");
  assert.equal(t("navy", "camAzz", "jNeri", "stivali"), "Scuro con accento azzurro");
  assert.equal(t("navy", "camAzz", "pBianco", "sBianche"), "Navy e bianco, accento azzurro");
  assert.equal(t("navy", "jScuri", "stivali", "cuoio"), "Navy e denim scuro");
  assert.equal(m.titoloOutfit([]), "Abbinamento");
  assert.equal(m.parolaColore(c.stivali), "cuoio");
});

test("titoloOutfit: jeans 'blu quasi nero' resta denim", () => {
  const [j] = m.prepara([{ id: "j", categoria: "jeans", hex: "#1d2426", colore: "blu quasi nero", stato: "attivo" }]);
  assert.equal(m.parolaColore(j), "denim scuro");
});

test("oggi vado a…: i capi versatili stanno in più occasioni, segnala cosa manca", () => {
  const capi = m.prepara([
    { id: "c", categoria: "camicia", hex: "#e6e7dd", colore: "bianco", stato: "attivo", stagione: ["autunno"], occasione: ["elegante", "smart-casual"] },
    { id: "j", categoria: "jeans", hex: "#33424d", colore: "blu", stato: "attivo", stagione: ["autunno"], occasione: ["casual", "smart-casual"] },
    { id: "s", categoria: "sneaker", hex: "#f1f1ed", colore: "bianco", stato: "attivo", stagione: ["autunno"], occasione: ["casual", "smart-casual"] },
    { id: "t", categoria: "t-shirt", hex: "#191d1f", colore: "nero", stato: "attivo", stagione: ["autunno"], occasione: ["casual"] },
  ]);
  assert.deepEqual(m.perOccasione(capi, "smart-casual").map((c) => c.id), ["c", "j", "s", "t"], "la t-shirt entra come capo sotto");
  assert.deepEqual(m.perOccasione(capi, "casual").map((c) => c.id), ["j", "s", "t"]);
  assert.deepEqual(m.perOccasione(capi, "elegante", [capi[3]]).map((c) => c.id), ["c", "t"], "i capi fissati restano");
  assert.deepEqual(m.mancaPer(capi, "smart-casual"), []);
  assert.deepEqual(m.mancaPer(capi, "elegante"), ["bottom", "shoes"]);
});

test("oggi vado a…: la t-shirt casual va in università solo sotto un maglione", () => {
  const capi = m.prepara([
    { id: "t", categoria: "t-shirt", hex: "#191d1f", colore: "nero", stato: "attivo", stagione: ["autunno"], occasione: ["casual"] },
    { id: "m", categoria: "maglione", hex: "#e2dfc6", colore: "panna", stato: "attivo", stagione: ["autunno"], occasione: ["casual", "smart-casual"] },
    { id: "j", categoria: "jeans", hex: "#33424d", colore: "blu", stato: "attivo", stagione: ["autunno"], occasione: ["casual", "smart-casual"] },
    { id: "f", categoria: "felpa con cappuccio", hex: "#2c2e2f", colore: "grigio", stato: "attivo", stagione: ["autunno"], occasione: ["casual"] },
  ]);
  const [t, mg, j, f] = capi;
  assert.ok(m.perOccasione(capi, "smart-casual").includes(t));
  assert.ok(m.vaPer([t, mg, j], "smart-casual"), "coperta dal maglione");
  assert.ok(!m.vaPer([t, j], "smart-casual"), "da sola resta casual");
  assert.ok(!m.vaPer([t, f, j], "smart-casual"), "la felpa casual non diventa smart");
});

test("effetto: cosa cambia con un'alternativa, a parole", () => {
  const [felpa, maglione, felpaChiara, felpaUguale] = m.prepara([
    capo("a", "felpa", "#1e2a44", { colore: "blu navy" }),
    capo("b", "maglione", "#1e2a44", { colore: "blu navy", occasione: ["smart-casual"] }),
    capo("c", "felpa", "#e8e4da", { colore: "panna" }),
    capo("d", "felpa", "#1f2b45", { colore: "blu navy" }),
  ]);
  assert.equal(m.effetto(felpa, maglione), "Stesso colore, più elegante, maglione invece di felpa");
  assert.equal(m.effetto(felpa, felpaChiara), "In panna, più chiaro");
  assert.equal(m.effetto(felpa, felpaUguale), "Stesso colore");
  const [chiari, scuri] = m.prepara([capo("j", "jeans", "#8fa3b5"), capo("k", "jeans", "#1f2633")]);
  assert.equal(m.effetto(chiari, scuri), "In denim scuro");
});

test("cielo: dal codice meteo WMO al tipo di giornata", () => {
  assert.equal(m.cielo(0), "sereno");
  assert.equal(m.cielo(3), "nuvoloso");
  assert.equal(m.cielo(45), "nebbia");
  assert.equal(m.cielo(61), "pioggia");
  assert.equal(m.cielo(81), "pioggia");
  assert.equal(m.cielo(73), "neve");
  assert.equal(m.cielo(95), "temporale");
  assert.equal(m.cielo(undefined), null);
});

test("meteo: pioggia, neve e sole cambiano scarpe, pantaloni e colori", () => {
  const tutte = ["primavera", "estate", "autunno", "inverno"];
  const k = (id, categoria, hex, extra = {}) => ({ id, categoria, hex, colore: "x", stato: "attivo", stagione: tutte, occasione: ["casual"], ...extra });
  const capi = m.prepara([
    k("t", "t-shirt", "#1e2a44"), k("tb", "t-shirt", "#f1f1ed"),
    k("jb", "pantalone", "#ece8dc", { colore: "panna" }), k("j", "jeans", "#33424d"),
    k("m", "sneaker", "#d2d4ce", { materiale: "mesh + sintetico" }),
    k("b", "stivale", "#a0703a", { materiale: "nabuk" }),
    k("l", "pantalone", "#d9cdb4", { materiale: "100% lino", stagione: ["estate"] }),
  ]);
  const d = new Date(2026, 6, 15);
  const ids = (meteo, g) => m.delGiorno(capi, d, g, [], meteo).outfit.pezzi.map((p) => p.id);
  for (let g = 0; g < 6; g++) {
    const pioggia = ids({ min: 12, max: 18, pioggia: 20, cielo: "pioggia" }, g);
    assert.ok(pioggia.includes("b") && !pioggia.includes("m"), "pioggia: scarpe che reggono l'acqua");
    assert.ok(!pioggia.includes("jb") && !pioggia.includes("l"), "pioggia: niente pantaloni chiari");
    assert.ok(ids({ min: -3, max: 1, pioggia: 0, cielo: "neve" }, g).includes("b"), "neve: stivali");
    const sole = ids({ min: 24, max: 32, pioggia: 0, cielo: "sereno" }, g);
    assert.ok(sole.includes("tb") && (sole.includes("l") || sole.includes("jb")), "sole e caldo: sopra e pantaloni chiari");
  }
  assert.ok([0, 1, 2, 3, 4, 5].some((g) => ids({ min: 24, max: 32, pioggia: 0, cielo: "sereno" }, g).includes("l")), "sole: il lino esce");
});

test("prossimi: suggerisce i posti vuoti che sbloccano outfit, non ciò che hai già né i colori che spengono", () => {
  const armadio = m.prepara([
    capo("t1", "t-shirt", "#f0f0ea", { colore: "bianco" }), capo("t2", "t-shirt", "#1f2a44", { colore: "navy" }),
    capo("m1", "maglione", "#e6e0cc", { colore: "panna", stagione: ["autunno", "inverno"] }),
    capo("p1", "jeans", "#2b3a4e", { colore: "denim scuro" }), capo("p2", "pantalone", "#cbbd9e", { colore: "sabbia", modello: "chino" }),
    capo("s1", "sneaker", "#f0f0ea", { colore: "bianco", materiale: "pelle" }),
  ]);
  const r = m.prossimi(armadio, { quanti: 10 });
  assert.ok(r.length >= 3);
  assert.ok(r.every((x) => x.nuovi > 0 && x.capo.nuovo && x.esempi.length));
  // un suggerimento per tipo, dal più utile
  assert.equal(new Set(r.map((x) => x.archetipo)).size, r.length);
  assert.ok(r.every((x, i) => i === 0 || r[i - 1].valore >= x.valore));
  // niente doppioni: i jeans denim scuro e le sneaker bianche ce li hai
  assert.ok(!r.some((x) => /jeans denim scuro|sneaker in pelle bianco/i.test(x.nome)));
  assert.ok(r.flatMap((x) => [x, ...x.alternative]).every((x) => !/^(Jeans denim scuro|Sneaker in pelle bianco)$/.test(x.nome)));
  // vicino al viso solo colori che non ti spengono
  assert.ok(r.every((x) => !x.pelle || x.pelle.voto >= 0.55));
  // con un solo paio di scarpe, un paio nuovo moltiplica tutto: è tra i primi due
  assert.ok(r.slice(0, 2).some((x) => x.capo.slot === "shoes"));
  // deterministico
  assert.deepEqual(m.prossimi(armadio, { quanti: 10 }).map((x) => [x.nome, x.nuovi]), r.map((x) => [x.nome, x.nuovi]));
});

test("prossimi per strato: solo capi di quello strato, più colori, al massimo 3 per tipo", () => {
  const armadio = m.prepara([
    capo("t1", "t-shirt", "#f0f0ea", { colore: "bianco" }), capo("t2", "t-shirt", "#1f2a44", { colore: "navy" }),
    capo("m1", "maglione", "#e6e0cc", { colore: "panna", stagione: ["autunno", "inverno"] }),
    capo("p1", "jeans", "#2b3a4e", { colore: "denim scuro" }), capo("p2", "pantalone", "#cbbd9e", { colore: "sabbia", modello: "chino" }),
    capo("s1", "sneaker", "#f0f0ea", { colore: "bianco", materiale: "pelle" }),
  ]);
  const r = m.prossimi(armadio, { strato: "shoes", quanti: 8 });
  assert.ok(r.length > 4);
  assert.ok(r.every((x) => x.capo.slot === "shoes" && !x.alternative.length));
  assert.ok(new Set(r.map((x) => x.archetipo)).size >= 2);
  const per = {}; for (const x of r) per[x.archetipo] = (per[x.archetipo] ?? 0) + 1;
  assert.ok(Object.values(per).every((n) => n <= 3));
  // stessa categoria e stesso colore (pelle o tela) non si ripete
  assert.equal(new Set(r.map((x) => x.capo.categoria + x.capo.colore)).size, r.length);
  // e diventa una proposta sola che dice entrambi i materiali
  assert.ok(r.some((x) => / in pelle o in tela$/.test(x.nome)), r.map((x) => x.nome).join("; "));
  const tutto = m.prossimi(armadio, { quanti: 20 });
  assert.equal(new Set(tutto.map((x) => x.capo.categoria + x.capo.colore)).size, tutto.length, "niente doppioni nemmeno in Tutto");
});


test("motivo: perché comprare il prossimo capo, uno per ogni caso", () => {
  const capo = (slot) => ({ slot });
  assert.equal(m.motivo({ vicino: 1, pelle: { voto: 0.9 }, capo: capo("mid") }), "Un tipo di capo che non hai");
  assert.equal(m.motivo({ vicino: 0.4, pelle: { voto: 0.88 }, capo: capo("base") }), "Un colore che ti dona vicino al viso");
  assert.equal(m.motivo({ vicino: 0.4, pelle: { voto: 0.88 }, capo: capo("bottom") }), "Un colore che ancora non hai", "le gambe non sono vicino al viso");
  assert.equal(m.motivo({ vicino: 0.1, capo: capo("shoes") }), "Un'alternativa a quelli che hai");
});

test("prepara: i capi con lo stesso nome si distinguono dal modello", () => {
  const k = (id, marca, modello, stato = "attivo") => ({ id, categoria: "maglione", colore: "panna", hex: "#eee", marca, modello, stato });
  const [a, b, c] = m.prepara([k("a", "Alcott", "dolcevita, coste"), k("b", "Alcott", "girocollo, coste"), k("c", "Zara", "girocollo"), k("d", "Alcott", "girocollo", "dismesso")]);
  assert.equal(a.dettaglio, "dolcevita");
  assert.equal(b.dettaglio, "girocollo", "il dismesso d non fa da gemello, sennò girocollo non distinguerebbe");
  assert.equal(c.dettaglio, undefined, "marca diversa: il nome basta");
});

test("capospalla: strato a sé, solo col freddo, sempre sopra uno strato", () => {
  for (const c of ["giubbotto", "cappotto", "parka", "piumino", "bomber"]) assert.equal(m.slot(c), "outer", c);
  assert.equal(m.tipo("cappotto"), "capispalla");
  const inv = ["autunno", "inverno"];
  const capi = m.prepara([
    capo("m", "maglione", "#6b2a34", { stagione: inv }), capo("t", "t-shirt", "#f1f1ed"),
    capo("j", "jeans", "#2c3e5c"), capo("s", "sneaker", "#f0f0ea"),
    capo("c", "cappotto", "#4a3426", { stagione: inv }), capo("p", "piumino", "#cbbd9e", { stagione: inv }),
  ]);
  const [mag, tee, , , capp] = capi;
  const conOuter = (o) => o.pezzi.some((p) => p.slot === "outer");
  // senza freddo nessun capospalla; col freddo ogni outfit con lo strato ne ha uno, uno solo
  assert.ok(!m.outfit(tee, capi).outfit.some(conOuter));
  const fr = m.outfit(mag, capi, { freddo: true }).outfit;
  assert.ok(fr.length && fr.every(conOuter));
  assert.ok(fr.every((o) => o.pezzi.filter((p) => p.slot === "outer").length === 1));
  // scelto il cappotto: sempre con lo strato sotto, mai sulla sola t-shirt
  const daCapp = m.outfit(capp, capi).outfit;
  assert.ok(daCapp.length && daCapp.every((o) => o.pezzi.some((p) => p.slot === "mid")));
  // il cappotto conta per la pelle; senza capospalla i pesi restano 0.7 strato / 0.3 base
  const v = (c) => m.viso(c).voto;
  assert.ok(Math.abs(m.pelleOutfit([mag, tee]) - (0.7 * v(mag) + 0.3 * v(tee))) < 1e-9);
  assert.ok(Math.abs(m.pelleOutfit([capp, mag, tee]) - (0.5 * v(capp) + 0.35 * v(mag) + 0.15 * v(tee))) < 1e-9);
  // il titolo parla dell'outfit, non del cappotto
  assert.equal(m.titoloOutfit([capp, mag, tee]), m.titoloOutfit([mag, tee]));
});

test("outfit del giorno: d'inverno col capospalla, d'estate senza", () => {
  const capi = m.prepara([
    capo("m", "maglione", "#6b2a34", { stagione: ["autunno", "inverno"] }), capo("t", "t-shirt", "#f1f1ed"),
    capo("j", "jeans", "#2c3e5c"), capo("s", "sneaker", "#f0f0ea"),
    capo("c", "cappotto", "#4a3426", { stagione: ["autunno", "inverno"] }),
  ]);
  const dic = m.delGiorno(capi, new Date(2026, 11, 2)).outfit;
  assert.ok(dic.pezzi.some((p) => p.id === "c"));
  const lug = m.delGiorno(capi, new Date(2026, 6, 2)).outfit;
  assert.ok(lug && !lug.pezzi.some((p) => p.slot === "outer"));
  // giornata mite a dicembre (meteo): niente cappotto
  const mite = m.delGiorno(capi, new Date(2026, 11, 2), 0, [], { min: 14, max: 20, pioggia: 0 }).outfit;
  assert.ok(!mite?.pezzi.some((p) => p.slot === "outer"));
});

test("prossimo capo: anche i capispalla, per strato", () => {
  const capi = m.prepara([
    capo("m", "maglione", "#6b2a34", { stagione: ["autunno", "inverno"] }), capo("m2", "felpa", "#5f5e3a"), capo("t", "t-shirt", "#f1f1ed"),
    capo("j", "jeans", "#2c3e5c"), capo("k", "pantalone", "#cbbd9e"), capo("s", "sneaker", "#f0f0ea"),
  ]);
  const lista = m.prossimi(capi, { strato: "outer", quanti: 3, campioni: 40 });
  assert.ok(lista.length && lista.every((x) => x.capo.slot === "outer"));
  assert.ok(lista.every((x) => x.esempi.every((o) => o.pezzi.some((p) => p.slot === "mid"))));
});

test("capi multicolore: anche l'accento deve legare", () => {
  const [tee, oliva, navy] = m.prepara([
    capo("t", "t-shirt", "#414352", { hex_secondari: ["#c95345", "#e4e2dc"] }), // navy con fascia rossa e bianca
    capo("o", "felpa con cappuccio", "#5f5e3a", { colore: "verde oliva" }), capo("n", "maglione", "#1f2a44"),
  ]);
  assert.equal(tee.accenti.length, 1, "il bianco della fascia è neutro: non conta");
  const senza = { ...tee, accenti: [] };
  // rosso e oliva stonano: la coppia scende e l'outfit avvisa
  assert.ok(m.coppia(tee, oliva).punteggio < m.coppia(senza, oliva).punteggio - 0.05);
  assert.ok(m.punteggioOutfit([oliva, tee]) < m.punteggioOutfit([oliva, senza]));
  assert.ok(m.perche([oliva, tee], oliva).some((r) => r.testo === "Il rosso della t-shirt non lega con il verde oliva."));
  // col navy il rosso lega: niente avviso
  assert.equal(m.accentoStonato([navy, tee]), null);
});
