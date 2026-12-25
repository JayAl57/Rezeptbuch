/* Rechnen, Zerlegen, Suchen, Einkaufsliste und Export. Ohne Oberfläche, damit alles prüfbar bleibt. */
(function (root) {
  'use strict';
  const BRUCH = { '¼': .25, '½': .5, '¾': .75, '⅓': 1 / 3, '⅔': 2 / 3, '⅛': .125, '⅜': .375, '⅝': .625, '⅞': .875, '⅕': .2, '⅖': .4, '⅗': .6, '⅘': .8, '⅙': 1 / 6, '⅚': 5 / 6 };
  const BZ = Object.keys(BRUCH).join('');

  function zahl(s) {
    if (s == null) return null;
    s = String(s).trim().replace(/⁄/g, '/');
    if (!s) return null;
    let m;
    if ((m = s.match(new RegExp('^(\\d+)?\\s*([' + BZ + '])$')))) return (m[1] ? +m[1] : 0) + BRUCH[m[2]];
    if ((m = s.match(/^(?:(\d+)\s+)?(\d+)\s*\/\s*(\d+)$/))) return +m[3] ? (m[1] ? +m[1] : 0) + m[2] / m[3] : null;
    if (/^\d{1,3}(\.\d{3})+$/.test(s)) return +s.replace(/\./g, '');
    if (/^\d+([.,]\d+)?$/.test(s)) return +s.replace(',', '.');
    return null;
  }
  const Z = '(?:\\d+\\s+\\d+\\s*[/⁄]\\s*\\d+|\\d+\\s*[/⁄]\\s*\\d+|\\d+\\s*[' + BZ + ']|[' + BZ + ']|\\d{1,3}(?:\\.\\d{3})+|\\d+(?:[.,]\\d+)?)';
  const RE_MENGE = new RegExp('^(?:ca\\.?\\s*)?(' + Z + ')(?:\\s*(?:-|–|bis)\\s*(' + Z + '))?(?![\\d%])\\s*(.*)$', 'i');

  function menge(s) {
    s = String(s == null ? '' : s).trim();
    const m = s.match(RE_MENGE);
    if (!m || m[3]) return { amount: null, amountMax: null, rest: s };
    return { amount: zahl(m[1]), amountMax: m[2] ? zahl(m[2]) : null, rest: '' };
  }

  const PL = '(?:\\((?:n|en|e|er|s)\\)|/(?:n|en|e|er|s))?';
  const EINHEITEN = ['kg', 'mg', 'g', 'Gramm', 'Kilogramm', 'Kilo', 'ml', 'cl', 'dl', 'l', 'L', 'Liter', 'EL', 'TL', 'Esslöffel', 'Teelöffel', 'Msp\\.?', 'Messerspitzen?',
    'Prisen?', 'Pck\\.?', 'Pkt\\.?', 'Päckchen', 'Packung(?:en)?', 'Paket(?:e)?', 'Dosen?', 'Becher', 'Bund', 'Bünde', 'Tassen?', 'Stück(?:e)?', 'Stk\\.?', 'St\\.',
    'Scheiben?', 'Zehen?', 'Glas', 'Gläser', 'Tropfen', 'Stangen?', 'Zweige?', 'Blatt', 'Blätter', 'Würfel', 'Kugeln?', 'Flaschen?', 'Schuss', 'Spritzer', 'Handvoll', 'Hand voll',
    'cm', 'Köpfe', 'Kopf', 'Rollen?', 'Beutel', 'Tuben?', 'Portion(?:en)?', 'Stiele?', 'Knollen?', 'Ringe?', 'Tafeln?', 'Körner', 'Schälchen', 'Netze?', 'Platten?', 'Töpfe', 'Topf', 'Liter'].map(e => e + PL);
  const GROESSE = '(?:kl\\.|gr\\.|m\\.-gr\\.|m\\.-große?r?s?|mittelgroße?r?s?|große?r?s?|kleine?r?s?|gehäufte?r?|geh\\.|gestrichene?r?|gestr\\.|dicke?|dünne?|halbe?r?s?)';
  const RE_EINHEIT = new RegExp('^((?:' + GROESSE + '\\s+)?(?:' + EINHEITEN.join('|') + ')|' + GROESSE + ')(?=\\s)\\s+(.+)$');
  const RE_OHNE = /^(etwas|n\. ?B\.|nach Belieben|nach Bedarf|einige|wenig|evtl\.|viel)\s+(.+)$/i;

  function sauber(s) { return String(s || '').replace(/\s+/g, ' ').replace(/\s+,/g, ',').trim(); }

  /* "500 g Kartoffel(n) , festkochend" -> Menge, Einheit, Zutat */
  function zerlege(zeile) {
    const s = sauber(zeile);
    const m = s.match(RE_MENGE);
    if (m && m[3]) {
      const e = m[3].match(RE_EINHEIT);
      return { amount: zahl(m[1]), amountMax: m[2] ? zahl(m[2]) : null, unit: e ? einheit(e[1]) : '', name: e ? e[2] : m[3] };
    }
    const o = s.match(RE_OHNE);
    if (o) return { amount: null, amountMax: null, unit: o[1], name: o[2] };
    const p = s.match(new RegExp('^((?:Prise|Schuss|Spritzer|Bund|Handvoll|Msp\\.)' + PL + ')\\s+(.+)$'));
    if (p) return { amount: null, amountMax: null, unit: einheit(p[1]), name: p[2] };
    return { amount: null, amountMax: null, unit: '', name: s };
  }
  function einheit(u) {
    u = sauber(u);
    const k = { Gramm: 'g', Kilogramm: 'kg', Kilo: 'kg', Liter: 'l', L: 'l', 'Esslöffel': 'EL', 'Teelöffel': 'TL', Msp: 'Msp.', Pck: 'Pck.', 'Päckchen': 'Pck.', Pkt: 'Pck.', 'Pkt.': 'Pck.', Stk: 'Stück', 'Stk.': 'Stück', 'St.': 'Stück' };
    if (k[u]) return k[u];
    return u.replace(/\/(n|en|e|er|s)$/, '($1)');
  }

  function rund(x) { return x >= 100 ? Math.round(x) : x >= 10 ? Math.round(x * 10) / 10 : Math.round(x * 100) / 100; }
  function formatZahl(x, metrisch) {
    if (x == null) return '';
    if (!metrisch && x < 20) {
      const g = Math.floor(x + 1e-9), r = x - g;
      if (r < .02) return String(g || (x > 0 ? rund(x) : 0)).replace('.', ',');
      if (r > .98) return String(g + 1);
      for (const [z, w] of [['¼', .25], ['⅓', 1 / 3], ['½', .5], ['⅔', 2 / 3], ['¾', .75], ['⅛', .125]])
        if (Math.abs(r - w) < .02) return (g ? g + ' ' : '') + z;
    }
    const v = rund(x) || +x.toPrecision(1);
    return String(v).replace('.', ',');
  }
  const METRISCH = /^(g|kg|mg|ml|cl|dl|l|cm)$/;
  function formatMenge(z, f) {
    if (z.amount == null) return '';
    const mt = METRISCH.test(z.unit || ''); f = f || 1;
    return formatZahl(z.amount * f, mt) + (z.amountMax != null ? '–' + formatZahl(z.amountMax * f, mt) : '');
  }
  /* "Kartoffel(n)" -> Einzahl oder Mehrzahl passend zur Menge */
  function beuge(text, anzahl) {
    return String(text || '').replace(/([A-Za-zÄÖÜäöüß])\((n|en|e|er|s|nen)\)/g, (_, a, e) => a + (anzahl != null && anzahl <= 1 ? '' : e));
  }
  function zeige(z, f) {
    f = f || 1;
    const n = z.amount == null ? null : (z.amountMax != null ? z.amountMax : z.amount) * f;
    return { menge: formatMenge(z, f), einheit: beuge(z.unit, n == null ? 1 : n), name: beuge(z.name, z.unit && !/^(gr|kl|m\.|große|kleine|mittel)/.test(z.unit) ? null : n) };
  }

  /* ---------- Zutatenindex und Suche ---------- */
  const UNREGEL = { eier: 'ei', aepfel: 'apfel', nuesse: 'nuss', walnuesse: 'walnuss', haselnuesse: 'haselnuss' };
  const SYNONYM = { porree: 'lauch', karott: 'moehr', rahm: 'sahn', gehacktes: 'hackfleisch', topfen: 'quark', paradeis: 'tomat', erdaepfel: 'kartoffel', champignon: 'champignon', champignons: 'champignon' };
  const FALSCH = { lauch: /(knob|schnitt|baer)lauch$/, milch: /(butter|kokos|mandel|hafer|soja)milch$/, butt: /(erdnuss|mandel)butt$/, wein: /schwein$/, eis: /(reis|mais|speis)$/ };
  function falte(s) { return String(s || '').toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss'); }
  function stamm(w) {
    if (UNREGEL[w]) return UNREGEL[w];
    let s = w;
    if (SYNONYM[s]) return SYNONYM[s];
    const m = s.match(/^(.{4,}?)(en|er|e)$/);
    if (m) s = m[1]; else if (/^.{3,}[lr]n$/.test(s)) s = s.slice(0, -1);
    return SYNONYM[s] || s;
  }
  function worte(s) { return falte(String(s || '').replace(/\((n|en|e|er|s|nen)\)/g, '')).split(/[^a-z0-9]+/).filter(Boolean).map(stamm); }
  function grundname(name) {
    let s = beuge(name, null).split(',')[0];
    s = s.replace(/\([^)]*\)/g, ' ');
    return sauber(s);
  }
  function trifft(frage, name) {
    const f = worte(frage), n = worte(name);
    if (!f.length) return 0;
    let g = 1;
    for (const q of f) {
      if (n.includes(q)) continue;
      if (q.length >= 3 && n.some(w => w.length > q.length && w.endsWith(q) && !(FALSCH[q] && FALSCH[q].test(w)))) { g = Math.min(g, .9); continue; }
      return 0;
    }
    return g;
  }
  function index(rezepte) {
    const m = new Map();
    for (const r of rezepte) for (const z of r.ingredients) {
      const n = grundname(z.name), k = worte(n).join(' ');
      if (!k) continue;
      if (!m.has(k)) m.set(k, { name: n, ids: new Set() });
      m.get(k).ids.add(r.id);
    }
    return [...m.values()].map(e => ({ name: e.name, anzahl: e.ids.size })).sort((a, b) => a.name.localeCompare(b.name, 'de'));
  }
  function sucheZutaten(rezepte, fragen) {
    const out = [];
    for (const r of rezepte) {
      const da = [], fehlt = []; let p = 0;
      for (const q of fragen) {
        const t = Math.max(0, ...r.ingredients.map(z => trifft(q, z.name)));
        if (t) { da.push(q); p += t; } else fehlt.push(q);
      }
      if (da.length) out.push({ r, da, fehlt, p });
    }
    return out.sort((a, b) => b.da.length - a.da.length || b.p - a.p || a.r.ingredients.length - b.r.ingredients.length || a.r.title.localeCompare(b.r.title, 'de'));
  }

  /* ---------- Einkaufsliste ---------- */
  const BASIS = { mg: ['g', .001], g: ['g', 1], kg: ['g', 1000], ml: ['ml', 1], cl: ['ml', 10], dl: ['ml', 100], l: ['ml', 1000] };
  function schluessel(name) { return worte(name).join(' '); }
  function fasseZusammen(posten) {
    const m = new Map();
    for (const p of posten) {
      const k = (p.checked ? '1|' : '0|') + (schluessel(p.name) || falte(p.name));
      if (!m.has(k)) m.set(k, { key: k, name: p.name, checked: !!p.checked, ids: [], quellen: new Set(), mengen: new Map(), ohne: false });
      const g = m.get(k);
      g.ids.push(p.id); if (p.src) g.quellen.add(p.src);
      if (p.amount == null) { g.ohne = true; continue; }
      const b = BASIS[p.unit] || [p.unit || '', 1];
      const u = b[0], uk = falte(u).replace(/\((n|en|e|er|s)\)|n$/g, '');
      const e = g.mengen.get(uk) || { unit: u, a: 0, b: 0 };
      e.a += p.amount * b[1]; e.b += (p.amountMax != null ? p.amountMax : p.amount) * b[1];
      g.mengen.set(uk, e);
    }
    return [...m.values()].map(g => {
      const teile = [...g.mengen.values()].map(e => {
        let { unit, a, b } = e;
        if (b >= 1000 && (unit === 'g' || unit === 'ml')) { unit = unit === 'g' ? 'kg' : 'l'; a /= 1000; b /= 1000; }
        const z = { amount: a, amountMax: b - a > 1e-6 ? b : null, unit };
        return sauber(formatMenge(z) + ' ' + beuge(unit, b));
      });
      const stk = g.mengen.get('');
      return { key: g.key, ids: g.ids, checked: g.checked, quellen: [...g.quellen], menge: teile.join(' + '), name: beuge(g.name, stk && g.mengen.size === 1 ? stk.b : null) };
    }).sort((a, b) => a.name.localeCompare(b.name, 'de'));
  }

  /* ---------- Chefkoch-Auslese übernehmen ---------- */
  function ausAuslese(q) {
    const y = String(q.portionen == null ? '' : q.portionen).match(/\d+(?:[.,]\d+)?/);
    const n = y ? +y[0].replace(',', '.') : 0;
    return { title: sauber(q.name), servings: n > 0 ? n : null, ingredients: (q.zutaten || []).map(zerlege).filter(z => z.name), steps: String(q.zubereitung || '').trim(), srcId: q.id ? String(q.id) : '', notes: '', categories: [] };
  }

  /* ---------- LibreOffice Writer (.odt) ---------- */
  const T = new Int32Array(256).map((_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ (n >>> 1) : n >>> 1; return n; });
  function crc(b) { let c = -1; for (let i = 0; i < b.length; i++) c = T[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; }
  function zip(dateien) {
    const enc = new TextEncoder(), teile = [], dir = []; let pos = 0;
    const d = new Date(), zt = d.getHours() << 11 | d.getMinutes() << 5 | d.getSeconds() >> 1, dt = Math.max(0, d.getFullYear() - 1980) << 9 | d.getMonth() + 1 << 5 | d.getDate();
    for (const [name, text] of dateien) {
      const n = enc.encode(name), b = enc.encode(text), c = crc(b);
      const kopf = (sig, mitte) => {
        const v = new DataView(new ArrayBuffer(mitte ? 46 : 30)); let o = 0;
        const w = (x, l) => { l === 4 ? v.setUint32(o, x, true) : v.setUint16(o, x, true); o += l; };
        w(sig, 4); if (mitte) w(20, 2); w(20, 2); w(0x800, 2); w(0, 2); w(zt, 2); w(dt, 2); w(c, 4); w(b.length, 4); w(b.length, 4); w(n.length, 2); w(0, 2);
        if (mitte) { w(0, 2); w(0, 2); w(0, 2); w(0, 4); w(pos, 4); }
        return new Uint8Array(v.buffer);
      };
      dir.push(kopf(0x02014b50, true), n);
      const l = kopf(0x04034b50, false);
      teile.push(l, n, b); pos += l.length + n.length + b.length;
    }
    const dl = dir.reduce((s, x) => s + x.length, 0), e = new DataView(new ArrayBuffer(22));
    e.setUint32(0, 0x06054b50, true); e.setUint16(8, dateien.length, true); e.setUint16(10, dateien.length, true); e.setUint32(12, dl, true); e.setUint32(16, pos, true);
    const alle = [...teile, ...dir, new Uint8Array(e.buffer)], out = new Uint8Array(alle.reduce((s, x) => s + x.length, 0));
    let o = 0; for (const x of alle) { out.set(x, o); o += x.length; }
    return out;
  }
  const NS = ['office', 'style', 'text', 'table', 'meta'].map(n => `xmlns:${n}="urn:oasis:names:tc:opendocument:xmlns:${n}:1.0"`).join(' ') + ' xmlns:fo="urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0" xmlns:svg="urn:oasis:names:tc:opendocument:xmlns:svg-compatible:1.0" xmlns:xlink="http://www.w3.org/1999/xlink" office:version="1.2"';
  function x(s) { return String(s == null ? '' : s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }

  function odt(rezepte, opt) {
    opt = opt || {};
    const gruppen = new Map();
    for (const r of [...rezepte].sort((a, b) => a.title.localeCompare(b.title, 'de'))) {
      const k = [...r.categories].sort((a, b) => a.localeCompare(b, 'de')).find(c => !opt.kategorien || opt.kategorien.includes(c)) || 'Ohne Kategorie';
      if (!gruppen.has(k)) gruppen.set(k, []);
      gruppen.get(k).push(r);
    }
    const namen = [...gruppen.keys()].sort((a, b) => (a === 'Ohne Kategorie') - (b === 'Ohne Kategorie') || a.localeCompare(b, 'de'));
    const absatz = (t, st) => String(t || '').split(/\n+/).map(s => s.trim()).filter(Boolean).map(s => `<text:p text:style-name="${st}">${x(s)}</text:p>`).join('');
    let toc = '', body = '', nr = 0;
    for (const k of namen) {
      const a = 'k' + (++nr);
      toc += `<text:p text:style-name="Contents_20_1"><text:a xlink:type="simple" xlink:href="#${a}">${x(k)}</text:a></text:p>`;
      body += `<text:h text:style-name="Heading_20_1" text:outline-level="1"><text:bookmark text:name="${a}"/>${x(k)}</text:h>`;
      gruppen.get(k).forEach((r, i) => {
        const b = 'r' + (++nr);
        toc += `<text:p text:style-name="Contents_20_2"><text:a xlink:type="simple" xlink:href="#${b}">${x(r.title)}</text:a></text:p>`;
        body += `<text:h text:style-name="${opt.neueSeite && i ? 'RezeptNeu' : 'Heading_20_2'}" text:outline-level="2"><text:bookmark text:name="${b}"/>${x(r.title)}</text:h>`;
        if (r.servings) body += `<text:p text:style-name="Portionen">Für ${formatZahl(r.servings)} ${r.servings === 1 ? 'Portion' : 'Portionen'}</text:p>`;
        if (r.ingredients.length) {
          body += `<text:p text:style-name="Zwischentitel">Zutaten</text:p><table:table table:name="Zutaten${nr}" table:style-name="ZT"><table:table-column table:style-name="Z1"/><table:table-column table:style-name="Z2"/>`;
          for (const z of r.ingredients) { const s = zeige(z); body += `<table:table-row table:style-name="ZR"><table:table-cell table:style-name="ZC" office:value-type="string"><text:p text:style-name="Menge">${x(sauber(s.menge + ' ' + s.einheit))}</text:p></table:table-cell><table:table-cell table:style-name="ZC" office:value-type="string"><text:p text:style-name="Zutat">${x(s.name)}</text:p></table:table-cell></table:table-row>`; }
          body += '</table:table>';
        }
        if (r.steps) body += '<text:p text:style-name="Zwischentitel">Zubereitung</text:p>' + absatz(r.steps, 'Text_20_body');
        if (r.notes) body += '<text:p text:style-name="Zwischentitel">Notizen</text:p>' + absatz(r.notes, 'Text_20_body');
      });
    }
    const vorlage = l => `<text:table-of-content-entry-template text:outline-level="${l}" text:style-name="Contents_20_${l}"><text:index-entry-link-start/><text:index-entry-text/><text:index-entry-tab-stop style:type="right" style:leader-char="."/><text:index-entry-page-number/><text:index-entry-link-end/></text:table-of-content-entry-template>`;
    const auto = '<office:automatic-styles>'
      + '<style:style style:name="RezeptNeu" style:family="paragraph" style:parent-style-name="Heading_20_2"><style:paragraph-properties fo:break-before="page"/></style:style>'
      + '<style:style style:name="ZT" style:family="table"><style:table-properties style:width="16cm" table:align="left"/></style:style>'
      + '<style:style style:name="Z1" style:family="table-column"><style:table-column-properties style:column-width="3.6cm"/></style:style><style:style style:name="Z2" style:family="table-column"><style:table-column-properties style:column-width="12.4cm"/></style:style>'
      + '<style:style style:name="ZR" style:family="table-row"><style:table-row-properties fo:keep-together="always"/></style:style>'
      + '<style:style style:name="ZC" style:family="table-cell"><style:table-cell-properties fo:padding="0.06cm" fo:border-bottom="0.5pt solid #d5dbd7"/></style:style></office:automatic-styles>';
    const content = `<?xml version="1.0" encoding="UTF-8"?><office:document-content ${NS}>${auto}<office:body><office:text><text:p text:style-name="Title">${x(opt.titel || 'Mein Rezeptbuch')}</text:p><text:table-of-content text:name="Inhalt" text:protected="false"><text:table-of-content-source text:outline-level="2"><text:index-title-template text:style-name="Contents_20_Heading">Inhalt</text:index-title-template>${vorlage(1)}${vorlage(2)}</text:table-of-content-source><text:index-body><text:index-title text:name="Inhalt_Kopf"><text:p text:style-name="Contents_20_Heading">Inhalt</text:p></text:index-title>${toc}</text:index-body></text:table-of-content>${body}</office:text></office:body></office:document-content>`;
    const ps = (name, eltern, absatzE, textE, extra) => `<style:style style:name="${name}" style:display-name="${name.replace(/_20_/g, ' ')}" style:family="paragraph" style:class="text"${eltern ? ` style:parent-style-name="${eltern}"` : ''} ${extra || ''}><style:paragraph-properties ${absatzE}${/Contents_20_\d/.test(name) ? '><style:tab-stops><style:tab-stop style:position="16cm" style:type="right" style:leader-style="dotted" style:leader-text="."/></style:tab-stops></style:paragraph-properties>' : '/>'}<style:text-properties ${textE}/></style:style>`;
    const gruen = 'fo:color="#1f4d3a"';
    const styles = `<?xml version="1.0" encoding="UTF-8"?><office:document-styles ${NS}><office:styles><style:default-style style:family="paragraph"><style:paragraph-properties fo:line-height="125%"/><style:text-properties fo:font-family="'Liberation Sans', Arial, sans-serif" fo:font-size="11pt" fo:language="de" fo:country="DE"/></style:default-style>`
      + ps('Standard', '', '', '') + ps('Text_20_body', 'Standard', 'fo:margin-bottom="0.25cm" fo:orphans="2" fo:widows="2"', '')
      + ps('Title', 'Standard', 'fo:margin-top="1cm" fo:margin-bottom="1cm"', `fo:font-size="30pt" fo:font-weight="bold" ${gruen}`)
      + ps('Heading_20_1', 'Standard', 'fo:break-before="page" fo:margin-bottom="0.5cm" fo:keep-with-next="always"', `fo:font-size="22pt" fo:font-weight="bold" ${gruen}`, 'style:default-outline-level="1" style:next-style-name="Text_20_body"')
      + ps('Heading_20_2', 'Standard', 'fo:margin-top="0.8cm" fo:margin-bottom="0.15cm" fo:keep-with-next="always"', 'fo:font-size="16pt" fo:font-weight="bold"', 'style:default-outline-level="2" style:next-style-name="Text_20_body"')
      + ps('Portionen', 'Standard', 'fo:margin-bottom="0.2cm" fo:keep-with-next="always"', 'fo:color="#55635b"')
      + ps('Zwischentitel', 'Standard', 'fo:margin-top="0.4cm" fo:margin-bottom="0.15cm" fo:keep-with-next="always"', `fo:font-size="12pt" fo:font-weight="bold" ${gruen}`)
      + ps('Menge', 'Standard', 'fo:text-align="end" fo:padding-right="0.3cm" fo:margin-right="0.3cm"', '') + ps('Zutat', 'Standard', '', '')
      + ps('Contents_20_Heading', 'Standard', 'fo:margin-bottom="0.3cm"', 'fo:font-size="16pt" fo:font-weight="bold"') + ps('Contents_20_1', 'Standard', 'fo:margin-top="0.25cm"', 'fo:font-weight="bold"') + ps('Contents_20_2', 'Standard', 'fo:margin-left="0.6cm"', '')
      + `</office:styles><office:automatic-styles><style:page-layout style:name="A4"><style:page-layout-properties fo:page-width="21cm" fo:page-height="29.7cm" fo:margin-top="2cm" fo:margin-bottom="2cm" fo:margin-left="2.5cm" fo:margin-right="2.5cm"/><style:footer-style><style:header-footer-properties fo:min-height="0.8cm" fo:margin-top="0.4cm"/></style:footer-style></style:page-layout><style:style style:name="Fuss" style:family="paragraph" style:parent-style-name="Standard"><style:paragraph-properties fo:text-align="center"/><style:text-properties fo:font-size="9pt" fo:color="#55635b"/></style:style></office:automatic-styles><office:master-styles><style:master-page style:name="Standard" style:page-layout-name="A4"><style:footer><text:p text:style-name="Fuss"><text:page-number text:select-page="current">1</text:page-number></text:p></style:footer></style:master-page></office:master-styles></office:document-styles>`;
    const typ = 'application/vnd.oasis.opendocument.text';
    return zip([['mimetype', typ], ['content.xml', content], ['styles.xml', styles],
      ['meta.xml', `<?xml version="1.0" encoding="UTF-8"?><office:document-meta ${NS}><office:meta><meta:generator>Rezeptbuch</meta:generator></office:meta></office:document-meta>`],
      ['META-INF/manifest.xml', `<?xml version="1.0" encoding="UTF-8"?><manifest:manifest xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0" manifest:version="1.2"><manifest:file-entry manifest:full-path="/" manifest:version="1.2" manifest:media-type="${typ}"/>${['content', 'styles', 'meta'].map(f => `<manifest:file-entry manifest:full-path="${f}.xml" manifest:media-type="text/xml"/>`).join('')}</manifest:manifest>`]]);
  }

  const L = { zahl, menge, zerlege, einheit, formatZahl, formatMenge, beuge, zeige, grundname, trifft, index, sucheZutaten, fasseZusammen, ausAuslese, odt, falte, sauber };
  if (typeof module !== 'undefined' && module.exports) module.exports = L; else root.L = L;
})(this);
