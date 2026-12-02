// Logica pura dell'armadio: colore (OKLCH), filtri, punteggi di abbinamento, outfit e motivazioni.
import { gusto, impostaContrasto, neutroEsteso, peso as pesoTessuto } from "./gusto.js";
export { taraSuApprovati } from "./gusto.js";

// ---------- colore ----------
const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);

export function oklch(hex) {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [n >> 16, (n >> 8) & 255, n & 255].map((v) => lin(v / 255));
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return { L, C: Math.hypot(A, B), h: ((Math.atan2(B, A) * 180) / Math.PI + 360) % 360 };
}

export const distanzaTinta = (a, b) => {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
};

const SOGLIA_NEUTRO = 0.035;

export const FAMIGLIE = [
  ["chiari", "Bianchi e chiari"], ["scuri", "Neri e scuri"], ["grigi", "Grigi"],
  ["terra", "Terra e beige"], ["gialli", "Gialli"], ["verdi", "Verdi"],
  ["blu", "Blu e azzurri"], ["rossi", "Rossi"], ["rosa", "Rosa e viola"],
];

// solo per i filtri: beige/panna (tinte calde) restano neutri fino a 0.035,
// rosa antico, navy e azzurri polvere si leggono come colore già da 0.02
export function famiglia({ L, C, h }) {
  const soglia = h >= 60 && h <= 130 ? SOGLIA_NEUTRO : 0.02;
  if (C < soglia) return L > 0.82 ? "chiari" : L < 0.42 ? "scuri" : "grigi";
  if (h >= 40 && h < 100 && C < 0.09) return "terra";
  if (h >= 345 || h < 40) return L > 0.7 ? "rosa" : "rossi";
  if (h < 105) return "gialli";
  if (h < 180) return "verdi";
  if (h < 290) return "blu";
  return "rosa";
}

// ---------- capi ----------
// Strati: una base (t-shirt, polo, camicia, maglia) sotto, uno strato sopra (felpa, pile, maglione, giacca)
// e, quando fa freddo, un capospalla sopra tutto (giubbotto, cappotto, parka, piumino).
// Due capi dello stesso strato non stanno mai nello stesso outfit.
export function slot(categoria) {
  const c = categoria.toLowerCase();
  if (/pantalon|jeans|bermuda|short/.test(c)) return "bottom";
  if (/sneaker|stival|scarp|mocassin/.test(c)) return "shoes";
  if (/cintur/.test(c)) return "belt";
  if (/giubbott|cappott|parka|piumin|bomber|trench|montgomery|impermeabil/.test(c)) return "outer";
  if (/felpa|pile|maglia|maglione|giacca|cardigan|gilet/.test(c)) return "mid";
  return "base";
}

export const TIPI = [
  ["tshirt", "T-shirt e polo"], ["camicie", "Camicie"], ["maglie", "Maglie"],
  ["maglioni", "Maglioni"], ["felpe", "Felpe"], ["capispalla", "Capispalla"],
  ["pantaloni", "Pantaloni"], ["scarpe", "Scarpe"], ["cinture", "Cinture"],
];

export function tipo(categoria) {
  const c = categoria.toLowerCase();
  if (/t-shirt|polo|canott/.test(c)) return "tshirt";
  if (/camicia/.test(c)) return "camicie";
  if (/maglione|cardigan/.test(c)) return "maglioni";
  if (/maglia/.test(c)) return "maglie";
  if (/felpa|pile/.test(c)) return "felpe";
  if (/giacca|gilet/.test(c) || slot(c) === "outer") return "capispalla";
  return { bottom: "pantaloni", shoes: "scarpe", belt: "cinture" }[slot(c)] ?? "maglie";
}

const LIVELLO = { sportivo: 0, outdoor: 0, vacanza: 0, casual: 1, "smart-casual": 2, elegante: 3, cerimonia: 4 };

/** Arricchisce i capi letti dall'API con i campi calcolati. */
// due capi con lo stesso nome (tipo, colore, marca): il primo pezzo del modello che l'altro non ha li distingue
const parti = (c) => (c.modello || "").split(",").map((x) => x.trim()).filter(Boolean);
function distingui(capi) {
  const chiave = (c) => [c.categoria, c.nomeColore, /^sconosciut/i.test(c.marca || "") ? "" : c.marca].join("|");
  return capi.map((c) => {
    const gemelli = capi.filter((x) => x !== c && x.stato !== "dismesso" && chiave(x) === chiave(c));
    if (!gemelli.length) return c;
    const loro = new Set(gemelli.flatMap(parti));
    return { ...c, dettaglio: parti(c).find((x) => !loro.has(x)) };
  });
}

export function prepara(capi) {
  return distingui(capi.map((c) => {
    const lch = oklch(c.hex);
    const livelli = (c.occasione || []).map((o) => LIVELLO[o]).filter((x) => x !== undefined);
    const s = slot(c.categoria || "");
    return {
      ...c,
      lch,
      // colori secondari con una tinta vera (fasce, righe, loghi): contano negli abbinamenti, i neutri no
      accenti: (c.hex_secondari || []).filter((h) => /^#[0-9a-f]{6}$/i.test(h)).map(oklch).filter((x) => x.C >= 0.06),
      slot: s,
      tipo: tipo(c.categoria || ""),
      famiglia: famiglia(lch),
      // il denim si comporta da neutro
      // navy, beige/marrone e oliva fanno da neutri (gusto.js); il denim pure
      neutro: neutroEsteso(lch) || (/jeans|denim/i.test(c.categoria + c.colore) && lch.C < 0.09),
      formalita: livelli.length ? [Math.min(...livelli), Math.max(...livelli)] : [1, 1],
      stagione: c.stagione || [],
      occasione: c.occasione || [],
      nomeColore: (c.colore || "").split(/ con | a | \(|\//)[0].trim(),
    };
  }));
}

export function filtra(capi, f = {}) {
  const q = (f.testo || "").trim().toLowerCase();
  return capi.filter(
    (c) =>
      (!f.stato || f.stato === "tutti" || c.stato === f.stato) &&
      (!f.ruoli?.length || f.ruoli.includes(c.slot)) &&
      (!f.tipi?.length || f.tipi.includes(c.tipo)) &&
      (!f.famiglie?.length || f.famiglie.includes(c.famiglia)) &&
      (!f.stagioni?.length || f.stagioni.some((s) => c.stagione.includes(s))) &&
      (!f.occasioni?.length || f.occasioni.some((o) => c.occasione.includes(o))) &&
      (!q || [c.marca, c.categoria, c.colore, c.modello, c.materiale, c.id].join(" ").toLowerCase().includes(q)),
  );
}

const CAMPO_FILTRO = { stato: "stato", tipi: "tipo", famiglie: "famiglia", stagioni: "stagione", occasioni: "occasione" };

/** Conteggi a faccette: per ogni valore del gruppo, quanti capi passano gli ALTRI filtri attivi e hanno quel valore. */
export function faccette(capi, f, gruppo) {
  const conti = {};
  for (const c of filtra(capi, { ...f, [gruppo]: gruppo === "stato" ? "tutti" : [] }))
    for (const v of [c[CAMPO_FILTRO[gruppo]]].flat()) conti[v] = (conti[v] || 0) + 1;
  return conti;
}

/** Quota (0-100) del materiale cercato nella composizione; -1 se il materiale non c'entra. "pelle" senza % vale 100. */
export function percentuale(materiale, testo) {
  const q = (testo || "").trim().toLowerCase();
  if (!q || !materiale) return -1;
  let tot = -1;
  for (const pezzo of materiale.toLowerCase().split(/,(?!\d)/)) {
    if (!pezzo.includes(q)) continue;
    const n = pezzo.match(/(\d+(?:,\d+)?)\s*%/);
    tot = Math.max(tot, 0) + (n ? parseFloat(n[1].replace(",", ".")) : 100);
  }
  return Math.min(tot, 100);
}

// ---------- armonia ----------
export const RELAZIONI = {
  "neutro+colore": { nome: "Neutro e colore", base: 0.85 },
  neutri: { nome: "Solo neutri", base: 0.78 },
  monocromatico: { nome: "Stessa luce", base: 0.6 },
  "tono su tono": { nome: "Tono su tono", base: 0.74 },
  analoghi: { nome: "Analoghi", base: 0.78 },
  complementari: { nome: "Complementari", base: 0.86 },
  triade: { nome: "Triade", base: 0.68 },
  contrasto: { nome: "Toni slegati", base: 0.42 },
};

export function relazione(a, b) {
  const dL = Math.abs(a.lch.L - b.lch.L);
  if (a.neutro && b.neutro) return dL < 0.12 ? "monocromatico" : "neutri";
  if (a.neutro || b.neutro) return "neutro+colore";
  const dh = distanzaTinta(a.lch.h, b.lch.h);
  if (dh < 15) return "tono su tono";
  if (dh < 60) return "analoghi";
  if (dh >= 150) return "complementari";
  if (dh >= 100) return "triade";
  return "contrasto";
}

const PESI = {
  "bottom|mid": 1, "base|mid": 0.8, "base|bottom": 0.5, "bottom|shoes": 0.7, "mid|shoes": 0.4,
  "base|shoes": 0.2, "belt|shoes": 0.9, "belt|bottom": 0.4, "base|belt": 0.15, "belt|mid": 0.1,
  // il capospalla: da fuori si vede con pantaloni e scarpe; il colletto dello strato sotto spunta, la cintura sparisce
  "bottom|outer": 1, "outer|shoes": 0.7, "mid|outer": 0.6, "base|outer": 0.2, "belt|outer": 0.05,
};
// senza strato sopra la base è ciò che si vede: pesa come lo strato sopra
const peso = (a, b, conMid) => {
  const s = (x) => (x.slot === "base" && !conMid ? "mid" : x.slot);
  return PESI[[s(a), s(b)].sort().join("|")] ?? 0.3;
};

/** Cintura e scarpe: contano solo se in tinta (stessa luce e stesso grado di colore). */
function cinturaScarpe(belt, shoes) {
  const inTinta = Math.abs(belt.lch.L - shoes.lch.L) < 0.15 && Math.abs(belt.lch.C - shoes.lch.C) < 0.04;
  return { punteggio: inTinta ? 0.92 : 0.5, tipo: inTinta ? "in tinta" : "non in tinta" };
}

export function coppia(a, b) {
  const [belt, shoes] = a.slot === "belt" ? [a, b] : [b, a];
  if (belt.slot === "belt" && shoes.slot === "shoes") return cinturaScarpe(belt, shoes);
  const tipo = relazione(a, b);
  let p = RELAZIONI[tipo].base;
  // tinte lontane funzionano solo come piccolo accento (scarpe, cintura), non tra capi grandi
  const piccolo = [a, b].some((x) => x.slot === "shoes" || x.slot === "belt");
  if (!piccolo && (tipo === "complementari" || tipo === "triade")) p -= 0.18;
  const dL = Math.abs(a.lch.L - b.lch.L);
  if (tipo !== "monocromatico" && tipo !== "tono su tono") {
    if (dL < 0.1) p -= 0.12;
    else if (dL >= 0.2 && dL <= 0.6) p += 0.1;
  }
  if (tipo === "complementari" && a.lch.C > 0.12 && b.lch.C > 0.12) p -= 0.12; // troppo acceso
  // capo multicolore: anche le fasce e i loghi devono legare. Pesa l'accento peggiore, per un terzo
  const acc = accentoPeggiore(a, b);
  if (acc) p = 0.7 * p + 0.3 * acc.punteggio;
  return { punteggio: p, tipo };
}

/** Il primo accento che stona tra due capi grandi (cintura esclusa), o null. */
export function accentoStonato(pezzi) {
  const grandi = pezzi.filter((p) => p.slot !== "belt");
  for (let i = 0; i < grandi.length; i++)
    for (let j = i + 1; j < grandi.length; j++) {
      const acc = accentoPeggiore(grandi[i], grandi[j]);
      if (acc && acc.punteggio < 0.55) return acc;
    }
  return null;
}

/** Il colore secondario che lega peggio con l'altro capo (tra gli accenti di entrambi), o null. */
export function accentoPeggiore(a, b) {
  let peggio = null;
  for (const [x, y] of [[a, b], [b, a]])
    for (const lch of x.accenti ?? []) {
      const finto = { ...x, lch, neutro: false, accenti: [] };
      // per un accento conta la tinta vera: oliva, navy e beige qui non fanno da neutri (rosso e oliva stonano)
      const r = coppia(finto, { ...y, accenti: [], neutro: y.lch.C < SOGLIA_NEUTRO });
      if (!peggio || r.punteggio < peggio.punteggio) peggio = { ...r, di: x, con: y, lch };
    }
  return peggio;
}

// pelle: `pelle: "#hex"` nel frontmatter di profilo.md (misurata da un selfie calibrato sul foglio grigio).
// Senza, niente voto pelle. ponytail: le regole sotto valgono per sottotono caldo e contrasto alto;
// per altri profili servono regole per stagione-colore.
let PELLE = null;
export const impostaPelle = (hex, capelli) => { PELLE = hex ? oklch(hex) : null; impostaContrasto(PELLE, capelli); };
const distanzaOk = (a, b) => Math.hypot(a.L - b.L, a.C * Math.cos((a.h * Math.PI) / 180) - b.C * Math.cos((b.h * Math.PI) / 180), a.C * Math.sin((a.h * Math.PI) / 180) - b.C * Math.sin((b.h * Math.PI) / 180));

/** Quanto un capo vicino al viso valorizza la tua pelle: voto 0-1 (0.6 = indifferente) e il perché. */
export function viso(capo) {
  if (!PELLE || !capo || !["base", "mid", "outer"].includes(capo.slot)) return null;
  const { L, C, h } = capo.lch;
  const n = capo.nomeColore.charAt(0).toUpperCase() + capo.nomeColore.slice(1);
  const r = (voto, testo) => ({ voto, delta: voto - 0.6, testo: `${n} vicino al viso: ${testo}` });
  const caldo = h >= 20 && h < 120;
  if (C < SOGLIA_NEUTRO) {
    // scurissimi: il nero pieno indurisce, un blu o un verde quasi neri no (l'hex qui è quasi grigio, la tinta la dice il nome)
    if (L < 0.4) return /blu|navy|notte|verde|petrolio|marrone|bordeaux/i.test(capo.nomeColore) ? r(0.72, "scuro ma non nero, più morbido sulla pelle calda.") : r(0.42, "indurisce i lineamenti e spegne la carnagione calda.");
    if (L > 0.82) return caldo ? r(0.75, "un bianco sporco, più morbido del bianco ottico.") : r(0.5, "chiaro e freddo, meglio un panna o un ecru.");
    return caldo ? r(0.65, "un neutro caldo che non ruba la scena.") : r(0.5, "un grigio freddo che spegne un po' il sottotono caldo.");
  }
  if (distanzaOk(capo.lch, PELLE) < 0.08) return r(0.5, "troppo vicino al tono della pelle, ti sbiadisce.");
  if (h >= 20 && h < 110) {
    if (C > 0.18) return r(0.7, "caldo ma molto acceso, meglio in dosi piccole.");
    return L > 0.82 ? r(0.72, "chiaro e caldo; un tono più profondo ti valorizzerebbe di più.") : r(0.88, "caldo come la tua pelle, la illumina.");
  }
  if (h < 20 || h >= 345) return L < 0.5 ? r(0.85, "rosso profondo, ottimo con capelli e occhi scuri.") : r(0.7, "vivace; un tono più profondo ti valorizzerebbe di più.");
  if (h < 180) return L < 0.55 ? r(0.82, "verde profondo, fa risaltare il calore della pelle.") : r(0.6, "verde chiaro, neutro per la tua carnagione.");
  if (h < 280) return L < 0.5 ? r(0.8, "uno dei blu che stanno meglio alla tua carnagione.") : L < 0.72 ? r(0.62, "blu medio, neutro per la tua carnagione.") : r(0.48, "azzurro chiaro e freddo, tende a spegnere il sottotono caldo.");
  return L > 0.7 ? r(0.4, "pastello freddo, non aiuta il sottotono caldo.") : r(0.6, "neutro per la tua carnagione.");
}

/** Pelle dell'outfit: conta soprattutto lo strato esterno, un po' il colletto che spunta sotto. */
export function pelleOutfit(pezzi) {
  const v = (s) => viso(pezzi.find((x) => x.slot === s))?.voto;
  const voti = [[v("outer"), 0.5], [v("mid"), 0.35], [v("base"), 0.15]].filter(([x]) => x !== undefined);
  if (!voti.length) return 0.6;
  // pesi rinormalizzati sugli strati presenti: senza capospalla torna 0.7 strato / 0.3 base
  return voti.reduce((s, [x, w]) => s + x * w, 0) / voti.reduce((s, [, w]) => s + w, 0);
}

export const giudizioPelle = (v) => (v >= 0.8 ? "Valorizza" : v >= 0.65 ? "Bene" : v >= 0.55 ? "Neutro" : "Spegne");

const distanzaFormale = (pezzi) => {
  const lo = Math.max(...pezzi.map((p) => p.formalita[0]));
  const hi = Math.min(...pezzi.map((p) => p.formalita[1]));
  return Math.max(0, lo - hi);
};

export function punteggioOutfit(pezzi, approvati = []) {
  const g = gusto(pezzi);
  if (g.vietato) return 0;
  let somma = 0, pesi = 0;
  const conMid = pezzi.some((x) => x.slot === "mid");
  for (let i = 0; i < pezzi.length; i++)
    for (let j = i + 1; j < pezzi.length; j++) {
      const coppiaPz = [pezzi[i], pezzi[j]];
      const scarpa = coppiaPz.find((x) => x.slot === "shoes");
      // con le sneaker la cintura in tinta conta poco
      const conCintura = coppiaPz.some((x) => x.slot === "belt");
      // con le sneaker, o con la cintura coperta da maglione o felpa, la cintura in tinta conta poco
      const w = conCintura && scarpa && /sneaker/i.test(scarpa.categoria) ? 0.3 : conCintura && conMid ? 0.5 * peso(pezzi[i], pezzi[j], conMid) : peso(pezzi[i], pezzi[j], conMid);
      somma += w * coppia(pezzi[i], pezzi[j]).punteggio;
      pesi += w;
    }
  let p = pesi ? somma / pesi : 0;
  p -= 0.12 * distanzaFormale(pezzi);
  p += 0.4 * (pelleOutfit(pezzi) - 0.6); // quanto sta bene con la tua pelle: da -0.08 a +0.11
  p += g.delta; // regole di stile (gusto.js)
  if (accentoStonato(pezzi)) p -= 0.08; // fascia, righe o logo che non legano con un altro capo
  const ids = new Set(pezzi.map((x) => x.id));
  if (approvati.some((o) => o.length && o.every((id) => ids.has(id)))) p += 0.15;
  // tetto morbido: sopra 0.9 il punteggio si avvicina a 1 senza toccarlo, così i migliori restano in ordine
  if (p > 0.9) p = 0.9 + 0.1 * (1 - Math.exp(-(p - 0.9) / 0.1));
  return Math.max(0, Math.min(1, p));
}

const vicinoAlViso = (pezzi) => ["outer", "mid", "base"].map((s) => pezzi.find((x) => x.slot === s)).find(Boolean);

// la base sta sotto uno strato: si porta in ogni stagione; le scarpe si usano tutte tutto l'anno
const stagioni = (c) => (c.slot === "base" || c.slot === "shoes" || !c.stagione.length ? ["primavera", "estate", "autunno", "inverno"] : c.stagione);
const sovrapponeStagione = (a, b) => stagioni(a).some((s) => stagioni(b).includes(s));
// senza strato sopra: solo se tutti i pezzi (con le stagioni vere, anche della base) reggono primavera o estate
const caldo = ["primavera", "estate"];
const senzaStrato = (pezzi) => pezzi.some((p) => p.slot === "base") &&
  caldo.some((s) => pezzi.every((p) => !p.stagione.length || p.stagione.includes(s)));
const stagioneComune = (pezzi) =>
  ["primavera", "estate", "autunno", "inverno"].some((s) => pezzi.every((p) => stagioni(p).includes(s)));

/** `c` può stare con i capi `fissi`? Stagione in comune, formalità vicina, nessuna regola di gusto violata. */
export const staBene = (fissi, c) =>
  fissi.every((f) => sovrapponeStagione(f, c)) && distanzaFormale([...fissi, c]) <= 1 && !gusto([...fissi, c]).vietato;

// "Oggi vado a…": un outfit entra se ogni capo ha quell'occasione (i capi versatili stanno in più liste)
export const USCITE = [["casual", "Tempo libero"], ["smart-casual", "Università / lavoro"], ["elegante", "Serata elegante"]];
// la t-shirt sotto un maglione o una felpa si vede appena: va bene per ogni occasione, purché coperta
const sottoStrato = (c) => c.slot === "base" && /^t-shirt/i.test(c.categoria);
export const perOccasione = (pool, occ, fissi = []) => pool.filter((c) => fissi.includes(c) || c.occasione.includes(occ) || sottoStrato(c));
export const vaPer = (pezzi, occ, fissi = []) => pezzi.every((p) => fissi.includes(p) || p.occasione.includes(occ) || (sottoStrato(p) && pezzi.some((x) => x.slot === "mid")));
// strati senza cui l'outfit non si fa: pantaloni, scarpe e almeno un capo sopra
export const mancaPer = (pool, occ) => {
  const ok = perOccasione(pool, occ);
  const ha = (s) => ok.some((c) => c.slot === s);
  return [...(ha("base") || ha("mid") ? [] : ["base"]), ...["bottom", "shoes"].filter((s) => !ha(s))];
};
export const NOMI_SLOT = { outer: "giubbotto o cappotto", base: "t-shirt, polo o camicia", mid: "felpa, pile o maglione", bottom: "pantaloni", shoes: "scarpe", belt: "cintura" };
// il capospalla va sempre sopra uno strato: mai il cappotto sulla sola t-shirt
const strutturaOk = (pz) => (pz.some((p) => p.slot === "mid") || senzaStrato(pz)) && (!pz.some((p) => p.slot === "outer") || pz.some((p) => p.slot === "mid"));

/** Gli outfit attorno al capo scelto, presi da `pool` (già filtrato per stato): tutte le combinazioni
 * dei `perSlot` capi migliori per ruolo, dal migliore in giù, alternando i pezzi per non ripetersi. */
export function outfit(scelto, pool, opzioni = {}) {
  return outfitDa([scelto], pool, opzioni);
}

/** Come `outfit`, ma attorno a più capi fissati (l'outfit builder): uno per strato, il resto si completa. */
// freddo = autunno/inverno o giornata fredda: se non l'hai scelto tu, a ogni outfit si aggiunge il capospalla migliore
export function outfitDa(fissi, pool, { n = Infinity, approvati = [], perSlot = 6, freddo = false } = {}) {
  const scelto = fissi[0];
  // i capi da casa (stato: casa) sono censiti ma non entrano mai negli abbinamenti
  if (!scelto || fissi.some((f) => f.stato === "casa")) return { outfit: [], mancanti: [] };
  const occupati = fissi.map((f) => f.slot);
  if (new Set(occupati).size < occupati.length) return { outfit: [], mancanti: [], doppi: true };
  const vietato = gusto(fissi).vietato;
  if (vietato) return { outfit: [], mancanti: [], vietato };
  pool = pool.filter((c) => c.stato !== "casa");
  // il capospalla non è uno strato da completare: si aggiunge dopo, solo col freddo
  const servono = ["base", "mid", "bottom", "shoes", "belt"].filter((s) => !occupati.includes(s));
  const candidati = {};
  const mancanti = [];
  for (const s of servono) {
    const lista = pool
      .filter((c) => c.slot === s && staBene(fissi, c))
      .map((c) => ({ c, p: punteggioOutfit([...fissi, c], approvati) }))
      .sort((a, b) => b.p - a.p)
      .slice(0, perSlot)
      .map((x) => x.c);
    if (lista.length) candidati[s] = lista;
    else mancanti.push(s);
  }
  // ponytail: perSlot^4 combinazioni (1296 con 6), ordinamento O(n²); alzare perSlot solo con un ordinamento più furbo
  // lo strato sopra è facoltativo: d'estate la base si porta da sola (null = niente strato)
  const opzionaleMid = servono.includes("mid");
  if (opzionaleMid) candidati.mid = [...(candidati.mid ?? []), null];
  let combo = [fissi];
  for (const s of Object.keys(candidati)) combo = combo.flatMap((pz) => candidati[s].map((c) => (c ? [...pz, c] : pz)));
  combo = combo.filter(strutturaOk);
  if (!combo.length || (combo.length === 1 && combo[0].length === 1)) return { outfit: [], mancanti };
  // se la base basta da sola, lo strato sopra non "manca"
  if (mancanti.includes("mid") && combo.some((pz) => !pz.some((p) => p.slot === "mid"))) mancanti.splice(mancanti.indexOf("mid"), 1);
  const restanti = combo.filter((pz) => stagioneComune(pz) && !gusto(pz).vietato).map((pezzi) => ({ pezzi, punteggio: punteggioOutfit(pezzi, approvati) }));
  const giubbotti = freddo && !occupati.includes("outer") ? pool.filter((c) => c.slot === "outer" && staBene(fissi, c)) : [];
  if (giubbotti.length)
    for (const o of restanti) {
      if (!o.pezzi.some((p) => p.slot === "mid")) continue;
      let meglio = null;
      for (const g of giubbotti) {
        const pz = [...o.pezzi, g];
        if (!stagioneComune(pz) || gusto(pz).vietato) continue;
        const p = punteggioOutfit(pz, approvati);
        if (!meglio || p > meglio.punteggio) meglio = { pezzi: pz, punteggio: p };
      }
      if (meglio) Object.assign(o, meglio);
    }

  // varietà: ogni volta che un pezzo è già stato proposto, i suoi outfit successivi scendono un po'
  const uso = new Map();
  const scelti = [];
  while (scelti.length < n && restanti.length) {
    let iMigliore = 0, best = -Infinity;
    restanti.forEach((v, i) => {
      const ripetuti = v.pezzi.reduce((k, p) => k + (fissi.includes(p) ? 0 : uso.get(p.id) ?? 0), 0);
      const s = v.punteggio - 0.08 * ripetuti;
      if (s > best) [best, iMigliore] = [s, i];
    });
    const [migliore] = restanti.splice(iMigliore, 1);
    for (const p of migliore.pezzi) uso.set(p.id, (uso.get(p.id) ?? 0) + 1);
    scelti.push(migliore);
  }
  return { outfit: scelti.map((o) => ({ ...o, pelle: PELLE ? pelleOutfit(o.pezzi) : undefined, perche: perche(o.pezzi, scelto, approvati) })), mancanti };
}

/** Riordina gli outfit: prima gli `n` migliori davvero diversi tra loro (scelta golosa per punteggio,
 * con una penalità per i pezzi in comune con quelli già scelti: pesano di più i pezzi grandi,
 * quasi nulla la cintura), poi tutti gli altri dal migliore. */
const PESO_PEZZO = { outer: 3, mid: 3, base: 2, bottom: 3, shoes: 2, belt: 0.5 };
// quanto due outfit condividono, pesato per pezzo (la cintura conta poco, felpa e pantaloni molto)
const pesoPezzi = (pz) => pz.reduce((s, p) => s + PESO_PEZZO[p.slot], 0);
const simile = (a, b) => pesoPezzi(a.pezzi.filter((p) => b.pezzi.includes(p))) / Math.max(pesoPezzi(a.pezzi), pesoPezzi(b.pezzi));

export function diversi(outfit, n = 5, forza = 0.35) {
  const resto = [...outfit].sort((a, b) => b.punteggio - a.punteggio);
  const scelti = [];
  while (scelti.length < n && resto.length) {
    let i = 0, best = -Infinity;
    resto.forEach((o, j) => {
      const s = o.punteggio - forza * Math.max(0, ...scelti.map((x) => simile(o, x)));
      if (s > best) [best, i] = [s, j];
    });
    scelti.push(...resto.splice(i, 1));
  }
  return [...scelti, ...resto];
}

/**
 * Tre proposte con un carattere ciascuna: la più armoniosa, una più elegante, una più audace.
 * Elegante = formalità media più alta; audace = più colore e stacco di luce. Solo tra le non azzardate
 * e mai due volte lo stesso outfit; se manca un carattere si prende il prossimo dei `diversi`.
 * Restituisce le prime con `carattere` ("armonioso" | "elegante" | "audace" | "luminoso" | "scuro" | "sportivo" | "sobrio" | "alternativa").
 */
export function tre(outfit) {
  const ordine = diversi(outfit);
  if (!ordine.length) return [];
  const [primo] = ordine;
  // un carattere vero cambia almeno un pezzo grande, non solo la cintura
  const buoni = ordine.filter((o) => o.punteggio >= 0.55 && simile(o, primo) < 0.75);
  const formale = (o) => o.pezzi.reduce((s, p) => s + (p.formalita[0] + p.formalita[1]) / 2, 0) / o.pezzi.length;
  const ardito = (o) => Math.max(...o.pezzi.map((p) => p.lch.C)) + (Math.max(...o.pezzi.map((p) => p.lch.L)) - Math.min(...o.pezzi.map((p) => p.lch.L))) / 2;
  const migliore = (lista, f, soglia) => lista.filter((o) => f(o) > soglia).sort((a, b) => f(b) - f(a) || b.punteggio - a.punteggio)[0];
  const elegante = migliore(buoni, formale, formale(primo));
  const audace = migliore(buoni.filter((o) => !elegante || simile(o, elegante) < 0.75), ardito, ardito(primo));
  const scelti = [{ ...primo, carattere: "armonioso" }];
  // cosa cambia rispetto alla prima: la spiegazione parla della differenza, non ripete la stessa formula
  const cambia = (o) => o.pezzi.filter((p) => !primo.pezzi.includes(p));
  const con = (o, carattere) => ({ ...o, carattere, cambia: cambia(o) });
  for (const [o, c] of [[elegante, "elegante"], [audace, "audace"]]) if (o) scelti.push(con(o, c));
  // le altre prendono il nome dalla differenza più forte con la prima, mai due titoli uguali senza un perché
  const luce = (o) => o.pezzi.reduce((s, p) => s + p.lch.L, 0) / o.pezzi.length;
  const differenza = (o) => {
    const d = [["luminoso", (luce(o) - luce(primo)) / 0.08], ["scuro", (luce(primo) - luce(o)) / 0.08],
      ["sportivo", (formale(primo) - formale(o)) / 0.4], ["sobrio", (ardito(primo) - ardito(o)) / 0.15]].sort((a, b) => b[1] - a[1])[0];
    return d[1] >= 1 ? d[0] : "alternativa";
  };
  for (const o of ordine) if (scelti.length < 3 && !scelti.some((x) => x.pezzi === o.pezzi)) scelti.push(con(o, differenza(o)));
  // il titolo dice cosa la distingue: contro ognuna delle altre, il capo più visibile che quella non ha
  for (const o of scelti.slice(1)) {
    const VISTA = o.pezzi.some((p) => p.slot === "mid") ? ["outer", "mid", "bottom", "shoes", "base", "belt"] : ["base", "bottom", "shoes", "belt"];
    const per = (a, b) => (VISTA.indexOf(a.slot) + 10) % 10 - (VISTA.indexOf(b.slot) + 10) % 10;
    const altri = scelti.filter((x) => x !== o);
    const tratti = [...new Set(altri.map((x) => o.pezzi.filter((p) => !x.pezzi.includes(p)).sort(per)[0]).filter(Boolean))].sort(per);
    const tutti = altri.flatMap((x) => x.pezzi);
    if (tratti.length) o.etichetta = `Con ${tratti.map((p) => `${p.categoria}${tutti.some((q) => q !== p && q.categoria === p.categoria) ? ` ${p.nomeColore}` : ""}`).join(" e ")}`;
  }
  return [...scelti, ...ordine.filter((o) => !scelti.some((x) => x.pezzi === o.pezzi))];
}

/** Un outfit già fatto (es. un preferito) con voto, pelle e motivi, come quelli proposti. */
export const valuta = (pezzi, scelto = pezzi[0], approvati = []) =>
  ({ pezzi, punteggio: punteggioOutfit(pezzi, approvati), pelle: PELLE ? pelleOutfit(pezzi) : undefined, perche: perche(pezzi, scelto, approvati) });

export function giudizio(p) {
  return p >= 0.85 ? "Ottimo" : p >= 0.72 ? "Buono" : p >= 0.55 ? "Discreto" : "Azzardato";
}

// ---------- titolo dell'outfit: i colori che si vedono, in parole semplici ----------
// il nome del colore vince sull'hex: un verde quasi nero resta "verde", non "nero"
const PAROLE = [
  [/navy|notte/, "navy"], [/petrolio/, "petrolio"], [/azzurr|celeste|university/, "azzurro"], [/blu/, "blu"],
  [/panna|ecru|crema|avorio/, "panna"], [/bianc/, "bianco"], [/ner[oa]/, "nero"], [/grigi|antracite|melange/, "grigio"],
  [/verde|oliva|militare/, "verde"], [/beige|tortora|sabbia|kaki/, "beige"], [/wheat|cuoio|cognac|cammello|tabacco/, "cuoio"],
  [/marron|moro/, "marrone"], [/giall|senape/, "giallo"], [/bordeaux/, "bordeaux"], [/rosa/, "rosa"], [/ross/, "rosso"],
];
const DA_FAMIGLIA = { chiari: "bianco", scuri: "nero", grigi: "grigio", terra: "beige", gialli: "giallo", verdi: "verde", blu: "blu", rossi: "rosso", rosa: "rosa" };
const NEUTRE = new Set(["navy", "panna", "bianco", "nero", "grigio", "beige", "cuoio", "marrone", "denim", "denim chiaro", "denim scuro"]);
const CALDE = new Set(["beige", "cuoio", "marrone", "giallo", "rosso", "bordeaux"]);

export function parolaColore(p) {
  const nome = (p.nomeColore || p.colore || "").toLowerCase();
  if (/jeans|denim/.test(`${p.categoria} ${nome}`) && !/^(ner|bianc|panna)/.test(nome))
    return p.lch.L > 0.6 ? "denim chiaro" : p.lch.L < 0.4 ? "denim scuro" : "denim";
  const w = PAROLE.find(([re]) => re.test(nome))?.[1] ?? DA_FAMIGLIA[p.famiglia ?? famiglia(p.lch)];
  // "bianco/nero": decide la luce misurata
  if ((w === "bianco" || w === "panna") && p.lch.L < 0.4) return "nero";
  return w === "nero" && p.lch.L > 0.75 ? "bianco" : w;
}

/** Titolo breve e descrittivo dai colori veri: "Panna e denim", "Scuro con accento azzurro", "Nero su nero"... */
export function titoloOutfit(pezzi) {
  const per = (s) => pezzi.find((p) => p.slot === s);
  const sopra = per("mid") ?? per("base"), sotto = per("bottom");
  // il titolo parla dell'outfit: il capospalla si toglie, la cintura si vede appena
  const visti = pezzi.filter((p) => p.slot !== "belt" && p.slot !== "outer");
  const grandi = [sopra, sotto].filter(Boolean);
  if (!grandi.length) return "Abbinamento";
  const w = (p) => parolaColore(p);
  const [a, b = a] = grandi.map(w);
  const tutti = new Set(visti.map(w));
  if (tutti.size === 1) return `Tutto ${a}`;
  const accenti = visti.filter((p) => !NEUTRE.has(w(p)));
  if (visti.every((p) => p.lch.L > 0.72)) return "Tutto chiaro";
  if (!accenti.length && visti.every((p) => p.lch.L < 0.4)) return "Tutto scuro";
  // un solo colore, e su un pezzo piccolo (scarpe o colletto sotto lo strato): è un accento
  if (accenti.length === 1 && !grandi.includes(accenti[0])) {
    const c = w(accenti[0]);
    if (grandi.every((p) => p.lch.L < 0.4)) return `Scuro con accento ${c}`;
    if (grandi.every((p) => p.lch.L > 0.72)) return `Chiaro con accento ${c}`;
    return a === b ? `${cap(a)} con accento ${c}` : `${cap(a)} e ${b}, accento ${c}`;
  }
  if (visti.length >= 3 && visti.every((p) => CALDE.has(w(p)))) return "Toni caldi";
  if (a === b) return `${cap(a)} su ${a}`;
  return `${cap(a)} e ${b}`;
}

// ---------- motivazioni ----------
const FRASI = {
  "neutro+colore": (a, b) => {
    const [col, neu] = a.neutro ? [b, a] : [a, b];
    return `Il ${col.nomeColore} è l'unico colore pieno: il ${neu.nomeColore} gli fa da cornice.`;
  },
  // la luce è già nella frase: per i neutri non serve la riga "luce"
  neutri: (a, b) => `${cap(a.nomeColore)} e ${b.nomeColore}, due neutri: ${Math.abs(a.lch.L - b.lch.L) >= 0.35 ? "li tiene insieme lo stacco netto tra chiaro e scuro" : "contrasto morbido, lo stacco lo danno scarpe e dettagli"}.`,
  monocromatico: (a, b) => `${cap(a.nomeColore)} e ${b.nomeColore} hanno quasi la stessa luce: effetto total look.`,
  "tono su tono": (a, b) => `${cap(a.nomeColore)} e ${b.nomeColore} sono la stessa tinta a intensità diverse: tono su tono.`,
  analoghi: (a, b) => `${cap(a.nomeColore)} e ${b.nomeColore} sono vicini sulla ruota: passaggio morbido, senza stacchi.`,
  complementari: (a, b) => `${cap(a.nomeColore)} e ${b.nomeColore} stanno ai lati opposti della ruota: si accendono a vicenda.`,
  triade: (a, b) => `${cap(a.nomeColore)} e ${b.nomeColore} distano un terzo di ruota: contrasto vivace ma in equilibrio.`,
  contrasto: (a, b) => `${cap(a.nomeColore)} e ${b.nomeColore} non hanno un legame cromatico: è la scelta più rischiosa.`,
};
const STRATI = {
  "neutro+colore": "un neutro che non disturba", neutri: "uno stacco pulito tra due neutri",
  monocromatico: "quasi invisibile, effetto continuo", "tono su tono": "stessa tinta, profondità in più",
  analoghi: "stessa famiglia di colore", complementari: "un piccolo contrasto deciso",
  triade: "un tocco vivace", contrasto: "un accostamento azzardato",
};
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
// "della t-shirt", "del maglione", "delle sneaker"
const di = (categoria) => {
  const c = categoria.toLowerCase();
  return /^(sneaker|scarpe)/.test(c) ? `delle ${c}` : /^(t-shirt|felpa|camicia|maglia|polo|giacca|canott|cintura|scarpa)/.test(c) ? `della ${c}` : `del ${c}`;
};

export function perche(pezzi, scelto, approvati = []) {
  const per = (s) => pezzi.find((p) => p.slot === s);
  // la coppia che si vede di più: strato esterno e pantaloni
  const a = vicinoAlViso(pezzi) ?? scelto;
  const b = per("bottom") && per("bottom") !== a ? per("bottom") : pezzi.find((p) => p !== a);
  const righe = [];
  if (b) {
    const tipo = relazione(a, b);
    righe.push({ tipo, testo: FRASI[tipo](a, b) });
    const dL = Math.abs(a.lch.L - b.lch.L);
    if (tipo !== "monocromatico" && tipo !== "neutri")
      righe.push({
        tipo: "luce",
        testo: dL >= 0.35 ? "Forte stacco chiaro/scuro tra sopra e sotto." : dL >= 0.15 ? "Contrasto di luce moderato tra sopra e sotto." : "Sopra e sotto hanno luce simile: lo stacco lo danno scarpe e cintura.",
      });
  }
  const base = per("base"), mid = per("mid"), outer = per("outer");
  if (outer && mid) {
    const r = relazione(mid, outer);
    righe.push({ tipo: "strati", testo: `Sotto ${outer.categoria.toLowerCase()} ${outer.nomeColore} si vede ${mid.nomeColore === outer.nomeColore ? "lo stesso colore" : `il ${mid.nomeColore}`}: ${STRATI[r]}.` });
  }
  if (base && mid) {
    const r = relazione(base, mid);
    // neutro+colore: conta quale dei due è il neutro
    const come = r === "neutro+colore" && !base.neutro ? "un tocco di colore sotto un neutro" : STRATI[r];
    righe.push({ tipo: "strati", testo: `Dal collo spunta il ${base.nomeColore}: ${come}.` });
  }
  const belt = per("belt"), shoes = per("shoes");
  if (belt && shoes && !/sneaker/i.test(shoes.categoria))
    righe.push({ tipo: "cintura", testo: cinturaScarpe(belt, shoes).tipo === "in tinta" ? "Cintura in tinta con le scarpe." : "Cintura e scarpe non sono in tinta: meglio una cintura più vicina alle scarpe." });
  // un accento (fascia, righe, logo) che non lega con un altro capo grande: lo si dice
  const acc = accentoStonato(pezzi);
  if (acc) righe.push({ tipo: "attenzione", testo: `Il ${DA_FAMIGLIA[famiglia(acc.lch)]} ${di(acc.di.categoria)} non lega con il ${acc.con.nomeColore}.` });
  const v = viso(a);
  if (v) righe.push({ tipo: "viso", testo: v.testo });
  righe.push(...gusto(pezzi).note.slice(0, 2));
  const ids = new Set(pezzi.map((x) => x.id));
  if (approvati.some((o) => o.length && o.every((id) => ids.has(id)))) righe.push({ tipo: "approvato", testo: "È tra i tuoi preferiti." });
  return righe;
}

const STAGIONE_MESE = ["inverno", "inverno", "primavera", "primavera", "primavera", "estate", "estate", "estate", "autunno", "autunno", "autunno", "inverno"];
export const stagioneDi = (data) => STAGIONE_MESE[data.getMonth()];

// mulberry32: stesso seme, stessa sequenza
const caso = (n) => () => {
  n = (n + 0x6d2b79f5) | 0;
  let t = Math.imul(n ^ (n >>> 15), 1 | n);
  t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

// ---------- meteo: la temperatura di oggi al posto del mese ----------
/** Stagioni dei capi adatte a una giornata (`meteo` = { min, max, pioggia } in °C e % di probabilità). */
export function stagioniMeteo({ min, max }) {
  const m = (min + max) / 2;
  return m >= 22 ? ["estate"] : m >= 15 ? ["primavera", "estate", "autunno"] : m >= 8 ? ["primavera", "autunno", "inverno"] : ["inverno"];
}
/** Il tipo di giornata dal codice meteo WMO di Open-Meteo. */
export function cielo(codice) {
  if (codice === undefined || codice === null) return null;
  return codice <= 1 ? "sereno" : codice <= 3 ? "nuvoloso" : codice <= 48 ? "nebbia"
    : codice >= 95 ? "temporale" : (codice >= 71 && codice <= 77) || codice === 85 || codice === 86 ? "neve" : "pioggia";
}
/** Con la pioggia non si esce con le scarpe in tela. */
export const temePioggia = (c) => c.slot === "shoes" && /tela|canvas/i.test(`${c.materiale ?? ""} ${c.modello ?? ""}`);
const PIOVE = 50;
/** Quanto un capo soffre il tempo di oggi: 0 va bene, 1 meglio evitarlo, 2 da evitare (tela sotto la pioggia).
 * Pioggia: niente tela, mesh, camoscio, pantaloni chiari. Neve: solo stivali. */
export function rischioMeteo(c, meteo) {
  if (!meteo) return 0;
  const bagnato = meteo.pioggia >= PIOVE || meteo.cielo === "pioggia" || meteo.cielo === "temporale";
  const neve = meteo.cielo === "neve";
  if (!bagnato && !neve) return 0;
  if (temePioggia(c)) return 2;
  const stoffa = `${c.materiale ?? ""} ${c.modello ?? ""}`;
  if (c.slot === "shoes" && (/mesh|camoscio|suede/i.test(stoffa) || (neve && !/stival|boot/i.test(c.categoria)))) return 1;
  return bagnato && c.slot === "bottom" && c.lch.L >= 0.75 ? 1 : 0;
}
/** Sole e caldo: colori chiari e lino scaldano meno (il lino conta doppio). */
const fresco = (c) => (c.lch.L >= 0.7 ? 1 : 0) + (/lino/i.test(c.materiale ?? "") ? 1 : 0);

/** L'outfit del giorno: stesso giorno e stesso `giro` danno lo stesso outfit; `giro` + 1 ne propone un altro.
 * Parte da uno strato di sopra della stagione (d'estate dalla base), poi pesca tra i 3 migliori attorno a lui.
 * Con `meteo` la stagione la decide la temperatura di oggi e con la pioggia restano a casa le scarpe in tela. */
// recenti = id dei capi indossati nei giorni scorsi: maglie, strati e pantaloni non si ripetono di fila (scarpe e cinture sì)
export function delGiorno(pool, data = new Date(), giro = 0, approvati = [], meteo = null, occ = null, recenti = []) {
  const stagione = stagioneDi(data);
  const valide = meteo ? stagioniMeteo(meteo) : [stagione];
  const diStagione = (c) => stagioni(c).some((s) => valide.includes(s));
  // per ogni ruolo: il capo giusto; se non c'è, meglio uno adatto al tempo fuori stagione che niente
  const regge = (max) => (c) => rischioMeteo(c, meteo) <= max;
  const adatti = [...new Set(pool.map((c) => c.slot))].flatMap((slot) => {
    const qui = pool.filter((c) => c.slot === slot);
    // capospalla solo se di stagione e adatto al tempo: meglio nessuno che il piumino a maggio
    if (slot === "outer") return qui.filter((c) => regge(1)(c) && diStagione(c));
    for (const ok of [(c) => regge(0)(c) && diStagione(c), regge(0), (c) => regge(1)(c) && diStagione(c), regge(1), diStagione]) if (qui.some(ok)) return qui.filter(ok);
    return qui;
  });
  const r = caso(data.getFullYear() * 10000 + (data.getMonth() + 1) * 100 + data.getDate() + giro * 7919);
  // si parte da un capo che sta bene col viso (se ce n'è almeno uno)
  const ok = (c) => (viso(c)?.voto ?? 0.6) >= 0.6;
  const amici = (lista) => (lista.some(ok) ? lista.filter(ok) : lista);
  const media = meteo && (meteo.min + meteo.max) / 2;
  const estivo = meteo ? media >= 22 : stagione === "estate";
  // col freddo vero si parte da uno strato pesante, a mezza stagione da uno leggero
  const giusto = (c) => !meteo || (media < 10 ? pesoTessuto(c) >= 3 : media >= 15 ? pesoTessuto(c) <= 2 : true);
  const mid = adatti.filter((c) => c.slot === "mid");
  const sopra = amici(mid.some(giusto) ? mid.filter(giusto) : mid);
  const tutte = !estivo && sopra.length ? sopra : amici(adatti.filter((c) => c.slot === "base"));
  const perOcc = occ ? tutte.filter((c) => c.occasione.includes(occ)) : tutte;
  const sole = meteo?.cielo === "sereno" && media >= 22;
  const soleggiate = sole && perOcc.some(fresco) ? perOcc.filter(fresco) : perOcc;
  const nuovo = (c) => !recenti.includes(c.id);
  const partenze = soleggiate.some(nuovo) ? soleggiate.filter(nuovo) : soleggiate;
  if (!partenze.length) return { stagione, scelto: null, outfit: null };
  const scelto = partenze[Math.floor(r() * partenze.length)];
  const fresche = (o) => o.pezzi.reduce((n, p) => n + fresco(p), 0);
  const freddo = meteo ? media < 15 : stagione === "autunno" || stagione === "inverno";
  const tutti = outfit(scelto, adatti, { n: occ || sole || recenti.length ? 30 : 3, approvati, freddo }).outfit.filter((o) => !occ || vaPer(o.pezzi, occ));
  const fresco3 = (o) => o.pezzi.every((p) => !["base", "mid", "bottom"].includes(p.slot) || nuovo(p));
  const candidati = tutti.some(fresco3) ? tutti.filter(fresco3) : tutti;
  // col sole vince il più fresco (sort stabile: a pari freschezza resta l'ordine per punteggio)
  const migliori = (sole ? candidati.sort((a, b) => fresche(b) - fresche(a)) : candidati).slice(0, 3);
  return { stagione, scelto, adatti, outfit: migliori[Math.floor(r() * migliori.length)] ?? null };
}

/** Le alternative a un pezzo dell'outfit (ruolo `slot`), con gli altri pezzi fermi: dalla migliore. */
export function alternative(pezzi, slot, pool, approvati = []) {
  const altri = pezzi.filter((p) => p.slot !== slot);
  return pool.filter((c) => c.slot === slot && !pezzi.includes(c))
    .map((c) => [...altri, c])
    .filter((pz) => stagioneComune(pz) && !gusto(pz).vietato)
    .map((pz) => valuta(pz, pz.at(-1), approvati))
    .sort((a, b) => b.punteggio - a.punteggio);
}

/** Cosa cambia mettendo `nuovo` al posto di `attuale`, a parole: colore, luce, formalità, tipo. */
export function effetto(attuale, nuovo) {
  const colore = parolaColore(nuovo) === parolaColore(attuale) ? "Stesso colore" : `In ${parolaColore(nuovo)}`;
  const dL = nuovo.lch.L - attuale.lch.L;
  const media = (c) => (c.formalita[0] + c.formalita[1]) / 2;
  const dF = media(nuovo) - media(attuale);
  const nome = (c) => c.categoria.toLowerCase().split(" ")[0];
  const luce = dL >= 0.15 ? "più chiaro" : dL <= -0.15 ? "più scuro" : "";
  return [
    colore,
    colore.endsWith(luce.slice(4)) ? "" : luce, // "In denim scuro" dice già "più scuro"
    dF >= 0.5 ? "più elegante" : dF <= -0.5 ? "più sportivo" : "",
    nome(nuovo) !== nome(attuale) ? `${nome(nuovo)} invece di ${nome(attuale)}` : "",
  ].filter(Boolean).join(", ");
}

// ---------- ordine arcobaleno ----------
/** Capi sopra (base e strato), attivi e da casa, nell'ordine in cui appenderli:
 * bianchi → panna/beige → caldi (beige, giallo, senape, marrone, rosa) → blu dal chiaro allo scuro → verdi → neri. */
export function ordineArcobaleno(capi) {
  const gruppo = ({ L, C, h }) =>
    C < 0.008 ? 4 : L > 0.8 && (C < 0.014 || (h > 60 && h < 130 && C < 0.045)) ? 0 : h < 130 || h >= 290 ? 1 : h < 200 ? 3 : 2;
  // nei caldi la tinta scende da beige/giallo a rosa (viola = tinta negativa, dopo il rosa)
  const chiave = (c) => {
    const g = gruppo(c.lch);
    return [g, g === 0 ? c.lch.C : g === 1 ? -(c.lch.h >= 290 ? c.lch.h - 360 : c.lch.h) : -c.lch.L];
  };
  return capi
    .filter((c) => (c.slot === "base" || c.slot === "mid") && (c.stato === "attivo" || c.stato === "casa"))
    .map((c) => [chiave(c), c])
    .sort(([a], [b]) => a[0] - b[0] || a[1] - b[1])
    .map(([, c]) => c);
}

// ---------- il prossimo capo ----------
// L'armadio come spazio: tipo di capo × colore. Ogni posto vuoto è un capo "virtuale"; vale quanti
// outfit buoni nuovi sblocca con ciò che hai, purché stia bene alla tua pelle e non ce l'abbia già.
const TINTE = {
  bianco: "#f0f0ea", panna: "#e6e0cc", "grigio chiaro": "#b9bab6", antracite: "#4a4c4f", nero: "#1d1e1f",
  navy: "#1f2a44", "blu medio": "#3d5a80", azzurro: "#a9c3dc", sabbia: "#cbbd9e", cammello: "#b08a5a",
  cuoio: "#8b5a33", "marrone scuro": "#4a3426", oliva: "#5f6340", "verde bosco": "#2f4a3a", bordeaux: "#6b2632",
  ruggine: "#9a4a2a", senape: "#c99a2e", petrolio: "#24505a", salvia: "#9caf98", "denim scuro": "#2b3a4e", "denim medio": "#4f6a86",
};
const OGNI = Object.keys(TINTE).filter((k) => !k.startsWith("denim"));
const TUTTE = ["primavera", "estate", "autunno", "inverno"];
export const ARCHETIPI = [
  { chiave: "tshirt", nome: "T-shirt", categoria: "t-shirt", modello: "tinta unita", materiale: "cotone", occasione: ["casual"], stagione: ["primavera", "estate"], colori: OGNI },
  { chiave: "polo", nome: "Polo", categoria: "polo", modello: "piqué manica corta", materiale: "cotone", occasione: ["casual", "smart-casual"], stagione: ["primavera", "estate"], colori: OGNI },
  { chiave: "oxford", nome: "Camicia oxford", categoria: "camicia", modello: "oxford button-down", materiale: "cotone", occasione: ["casual", "smart-casual"], stagione: TUTTE, colori: ["bianco", "azzurro", "panna", "salvia", "navy", "sabbia", "grigio chiaro", "oliva"] },
  { chiave: "maglione", nome: "Maglione girocollo", categoria: "maglione", modello: "girocollo", materiale: "lana merino", occasione: ["casual", "smart-casual"], stagione: ["autunno", "inverno"], colori: OGNI },
  { chiave: "felpa", nome: "Felpa girocollo", categoria: "felpa", modello: "girocollo tinta unita", materiale: "cotone", occasione: ["casual"], stagione: ["primavera", "autunno", "inverno"], colori: OGNI },
  { chiave: "cappotto", nome: "Cappotto in lana", categoria: "cappotto", modello: "monopetto", materiale: "lana", occasione: ["casual", "smart-casual", "elegante"], stagione: ["autunno", "inverno"], colori: ["navy", "cammello", "antracite", "nero", "marrone scuro", "grigio chiaro", "oliva"] },
  { chiave: "giubbotto", nome: "Giubbotto", categoria: "giubbotto", modello: "field jacket", materiale: "cotone", occasione: ["casual"], stagione: ["primavera", "autunno"], colori: ["oliva", "navy", "sabbia", "nero", "cuoio", "marrone scuro"] },
  { chiave: "giacca", nome: "Giacca leggera", categoria: "giacca", modello: "overshirt", materiale: "cotone", occasione: ["casual", "smart-casual"], stagione: ["primavera", "autunno"], colori: OGNI },
  { chiave: "chino", nome: "Chino", categoria: "pantalone", modello: "chino", materiale: "cotone", occasione: ["casual", "smart-casual"], stagione: TUTTE, colori: ["navy", "sabbia", "oliva", "grigio chiaro", "antracite", "cammello", "nero", "marrone scuro", "panna", "verde bosco", "bordeaux", "ruggine"] },
  { chiave: "jeans", nome: "Jeans", categoria: "jeans", modello: "5 tasche", materiale: "denim", occasione: ["casual"], stagione: TUTTE, colori: ["denim scuro", "denim medio", "nero", "grigio chiaro", "antracite", "panna"] },
  { chiave: "sneaker", nome: "Sneaker minimal in pelle", categoria: "sneaker", modello: "minimal", materiale: "pelle", occasione: ["casual", "smart-casual"], stagione: TUTTE, colori: ["bianco", "nero", "panna", "grigio chiaro", "navy", "cuoio", "marrone scuro", "sabbia", "verde bosco", "bordeaux"] },
  { chiave: "tela", nome: "Sneaker in tela", categoria: "sneaker", modello: "in tela basse", materiale: "tela", occasione: ["casual"], stagione: ["primavera", "estate", "autunno"], colori: ["bianco", "panna", "navy", "nero", "verde bosco", "bordeaux"] },
  { chiave: "chelsea", nome: "Chelsea in camoscio", categoria: "stivaletto", modello: "chelsea", materiale: "camoscio", occasione: ["casual", "smart-casual"], stagione: ["primavera", "autunno", "inverno"], colori: ["marrone scuro", "cuoio", "sabbia", "nero", "antracite"] },
  { chiave: "derby", nome: "Derby in pelle", categoria: "scarpe", modello: "derby", materiale: "pelle", occasione: ["smart-casual", "elegante"], stagione: TUTTE, colori: ["marrone scuro", "cuoio", "nero", "bordeaux"] },
  { chiave: "mocassino", nome: "Mocassini in pelle", categoria: "mocassino", modello: "penny loafer", materiale: "pelle", occasione: ["smart-casual", "elegante"], stagione: TUTTE, colori: ["cuoio", "marrone scuro", "nero", "bordeaux", "sabbia"] },
];
// ponytail: niente cinture tra i suggerimenti, ne hai 15 e cambiano l'outfit appena; aggiungerle se ne mancano

// generatore deterministico (stessi dati, stessi suggerimenti)
const lcg = (seme) => () => (seme = (seme * 1664525 + 1013904223) >>> 0) / 2 ** 32;

/** Il prossimo capo da comprare: per ogni tipo i colori che sbloccano più outfit nuovi, dal migliore.
 * Stima: compagni compatibili per strato moltiplicati tra loro, poi `campioni` outfit a caso tra quelli
 * per vedere quanti reggono davvero (punteggio ≥ 0.8). Esclusi i colori che ti spengono e quelli che hai già. */
// freddo: gli esempi d'autunno e d'inverno hanno anche il capospalla, come gli outfit del resto del sito
export function prossimi(capi, { quanti = 4, campioni = 160, approvati = [], strato = null, freddo = false } = {}) {
  const pool = capi.filter((c) => c.stato === "attivo");
  const stime = [];
  for (const a of ARCHETIPI) {
    if (strato && slot(a.categoria) !== strato) continue;
    const { colori, chiave, nome, ...campi } = a;
    for (const colore of colori) {
      const [v] = prepara([{ ...campi, id: `nuovo-${chiave}-${colore.replace(/ /g, "-")}`, stato: "attivo", nuovo: true, colore, hex: TINTE[colore] }]);
      const pelle = viso(v);
      if (pelle && pelle.voto < 0.55) continue;
      const simili = pool.filter((c) => c.tipo === v.tipo);
      const vicino = Math.min(1, ...simili.map((c) => distanzaOk(c.lch, v.lch)));
      if (vicino < 0.06) continue; // ce l'hai già
      const compagni = {};
      // un capospalla va sopra uno strato (obbligatorio); gli altri capi non contano il capospalla
      const fuori = v.slot === "outer";
      for (const s of (fuori ? ["mid", "bottom", "shoes"] : ["base", "mid", "bottom", "shoes"]).filter((s) => s !== v.slot))
        compagni[s] = pool.filter((c) => c.slot === s && staBene([v], c) && coppia(v, c).punteggio >= 0.7);
      const liste = Object.entries(compagni).map(([s, l]) => (s === "mid" && !fuori ? [...l, null] : l));
      const stima = liste.reduce((p, l) => p * l.length, 1);
      if (!stima) continue;
      stime.push({ capo: v, archetipo: chiave, nome: `${nome} ${colore}`, pelle, vicino, compagni, liste, stima, valore: stima * Math.min(1, vicino / 0.15) });
    }
  }
  // la verifica a campione solo sui più promettenti
  stime.sort((a, b) => b.valore - a.valore);
  const verificati = stime.slice(0, 40).map((x) => {
    const r = lcg(x.capo.id.length * 7919 + Math.round(x.capo.lch.h));
    let buoni = 0;
    for (let i = 0; i < campioni; i++) {
      const pezzi = [x.capo, ...x.liste.map((l) => l[Math.floor(r() * l.length)]).filter(Boolean)];
      if (strutturaOk(pezzi) && stagioneComune(pezzi) && punteggioOutfit(pezzi, approvati) >= 0.8) buoni++;
    }
    const nuovi = Math.round((x.stima * buoni) / campioni);
    return { ...x, nuovi, valore: nuovi * Math.min(1, x.vicino / 0.15) };
  }).filter((x) => x.nuovi > 0).sort((a, b) => b.valore - a.valore);
  // tutto: un suggerimento per tipo, con gli altri colori buoni come alternative;
  // uno strato: la classifica dei singoli capi, al massimo 3 colori per tipo per non vedere solo sneaker
  const perTipo = new Map();
  for (const x of verificati) perTipo.has(x.archetipo) ? perTipo.get(x.archetipo).alternative.push(x) : perTipo.set(x.archetipo, { ...x, alternative: [] });
  // stesso tipo e colore in due materiali (sneaker in pelle o in tela) = una proposta sola
  const unisci = (lista) => lista.reduce((out, x) => {
    const y = out.find((y) => y.capo.categoria === x.capo.categoria && y.capo.colore === x.capo.colore);
    if (!y) return [...out, { ...x, materiali: [x.capo.materiale] }];
    y.materiali.push(x.capo.materiale);
    y.nome = `${x.capo.categoria[0].toUpperCase()}${x.capo.categoria.slice(1)} ${x.capo.colore}, ${y.materiali.map((m) => `in ${m}`).join(" o ")}`;
    return out;
  }, []);
  const conta = {};
  const scelti = strato
    ? unisci(verificati).filter((x) => (conta[x.archetipo] = (conta[x.archetipo] ?? 0) + 1) <= 3).map((x) => ({ ...x, alternative: [] }))
    : unisci([...perTipo.values()]);
  return scelti.slice(0, quanti).map(({ liste, materiali, ...x }) => {
    const esempi = outfitDa([x.capo], pool, { n: 2, approvati, freddo }).outfit;
    return { ...x, alternative: x.alternative.slice(0, 3).map(({ capo, nome, nuovi }) => ({ capo, nome, nuovi })), esempi,
      compagni: Object.fromEntries(Object.entries(x.compagni).map(([s, l]) => [s, l.length])) };
  });
}

/** Perché comprarlo, in una riga: il motivo più forte tra tipo mancante, colore che dona al viso, colore nuovo. */
export function motivo({ vicino, pelle, capo }) {
  if (vicino >= 1) return "Un tipo di capo che non hai";
  if (["base", "mid", "outer"].includes(capo.slot) && pelle?.voto >= 0.85) return "Un colore che ti dona vicino al viso";
  if (vicino >= 0.18) return "Un colore che ancora non hai";
  return "Un'alternativa a quelli che hai";
}

/** storico = [{ giorno: ms a mezzanotte, ids }]: gli id indossati negli ultimi `giorni` giorni, oggi escluso. */
export function recenti(storico, oggi = new Date(), giorni = 3) {
  const zero = new Date(oggi).setHours(0, 0, 0, 0);
  return storico.filter((v) => v.giorno < zero && v.giorno >= zero - giorni * 864e5).flatMap((v) => v.ids);
}
