'use strict';
(async function () {
  const $ = s => document.querySelector(s), app = $('#app'), dlg = $('#dialog');
  const neuId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

  /* Element-Baukasten: Texte kommen immer als Text hinein, nie als HTML. */
  function h(tag, attr, ...kinder) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attr || {})) {
      if (v == null || v === false) continue;
      if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
      else if (k === 'value' || k === 'checked' || k === 'disabled') e[k] = v;
      else e.setAttribute(k, v === true ? '' : v);
    }
    e.append(...kinder.flat(9).filter(k => k != null && k !== false));
    return e;
  }
  const knopf = (t, on, kl, a) => h('button', { type: 'button', class: 'k ' + (kl || ''), onclick: on, ...a }, t);

  /* ---------- Speicher (IndexedDB, nur auf diesem Gerät) ---------- */
  const db = await new Promise((ok, nein) => {
    const q = indexedDB.open('rezeptbuch', 1);
    q.onupgradeneeded = () => q.result.createObjectStore('kv');
    q.onsuccess = () => ok(q.result); q.onerror = () => nein(q.error);
  }).catch(() => null);
  if (!db) { app.append(h('h1', {}, 'Speicher nicht verfügbar'), h('p', {}, 'Der Browser erlaubt dieser Seite kein Speichern. Öffne die App in einem normalen Fenster, nicht im privaten Modus.')); return; }
  const leer = () => ({ recipes: [], categories: [], shopping: [], nurLesen: false, sicherung: 0, geaendert: 0 });
  const lade = () => new Promise((ok, nein) => { const q = db.transaction('kv').objectStore('kv').get('daten'); q.onsuccess = () => ok(q.result); q.onerror = () => nein(q.error); });
  let D = Object.assign(leer(), await lade());
  function speichere(inhalt) {
    if (inhalt !== false) D.geaendert = Date.now();
    return new Promise((ok, nein) => {
      const t = db.transaction('kv', 'readwrite'); t.objectStore('kv').put(D, 'daten');
      t.oncomplete = () => { if (kanal) kanal.postMessage(1); ok(); }; t.onerror = t.onabort = () => { melde('Speichern fehlgeschlagen. Ist der Gerätespeicher voll?'); nein(t.error); };
    });
  }
  const kanal = 'BroadcastChannel' in window ? new BroadcastChannel('rezeptbuch') : null;
  if (kanal) kanal.onmessage = async () => { D = Object.assign(leer(), await lade()); if (!location.hash.startsWith('#/bearbeiten')) zeichne(true); };

  let mt; function melde(t) { const m = $('#meldung'); m.textContent = t; m.classList.add('da'); clearTimeout(mt); mt = setTimeout(() => m.classList.remove('da'), 3800); }
  function frage(titel, inhalt, ja, gefahr) {
    return new Promise(ok => {
      let r = false;
      dlg.replaceChildren(h('h2', {}, titel), typeof inhalt === 'string' ? h('p', {}, inhalt) : inhalt,
        h('div', { class: 'reihe' }, knopf('Abbrechen', () => dlg.close()), knopf(ja, () => { r = true; dlg.close(); }, gefahr ? 'weg' : 'haupt')));
      dlg.onclose = () => ok(r); dlg.showModal();
    });
  }
  function lade_herunter(name, daten, typ) {
    const u = URL.createObjectURL(new Blob([daten], { type: typ })), a = h('a', { href: u, download: name });
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000);
  }
  const heute = () => { const d = new Date(); return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(n => String(n).padStart(2, '0')).join('-'); };
  const sortiert = a => [...a].sort((x, y) => x.localeCompare(y, 'de'));
  const nr = (n, e, m) => n + ' ' + (n === 1 ? e : m);

  /* ---------- Navigation ---------- */
  const NAV = [['#/', 'Rezepte', 'M4 5h7a2 2 0 0 1 1 2v13a2 2 0 0 0-2-1H4zM20 5h-7a2 2 0 0 0-1 2v13a2 2 0 0 1 2-1h6z'], ['#/zutaten', 'Zutaten', 'M10.5 4a6.5 6.5 0 1 0 0 13a6.5 6.5 0 1 0 0-13M15.5 15.5L21 21'], ['#/einkauf', 'Einkauf', 'M4 9h16l-2 11H6zM8 9l3-5M16 9l-3-5'], ['#/mehr', 'Mehr', 'M4 7h16M4 12h16M4 17h16']];
  function zeichneNav() {
    const jetzt = '#/' + (location.hash.split('/')[1] || ''), offen = L.fasseZusammen(D.shopping.filter(p => !p.checked)).length;
    $('#nav').replaceChildren(...NAV.map(([z, t, d]) => {
      const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true');
      const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', d); s.append(p);
      const an = z === jetzt || (z === '#/' && /^#\/(rezept|bearbeiten)/.test(jetzt));
      return h('a', { href: z, 'aria-current': an ? 'page' : null }, s, h('span', {}, t + (z === '#/einkauf' && offen ? ` (${offen})` : '')));
    }));
  }
  const S = { text: '', kat: null, wahl: null, chips: [], portionen: {} };
  let schmutzig = false, letzter = location.hash;
  const wege = { '': liste, rezept: detail, bearbeiten: editor, zutaten: suche, einkauf: einkauf, mehr: mehr };
  function zeichne(bleib) {
    const [, w = '', id] = location.hash.split('/'), y = scrollY;
    app.replaceChildren(); zeichneNav(); (wege[w] || liste)(id && decodeURIComponent(id));
    if (bleib === true) scrollTo(0, y); else { scrollTo(0, 0); app.focus({ preventScroll: true }); }
  }
  addEventListener('hashchange', async () => {
    if (location.hash === letzter) return;
    if (schmutzig) {
      const ziel = location.hash; history.replaceState(null, '', letzter);
      if (!await frage('Änderungen verwerfen?', 'Deine Eingaben in diesem Rezept sind noch nicht gespeichert.', 'Verwerfen', true)) return;
      schmutzig = false; history.replaceState(null, '', ziel);
    }
    letzter = location.hash; if (!letzter.startsWith('#/rezept') && letzter !== '#/') S.wahl = null; zeichne();
  });
  addEventListener('beforeunload', e => { if (schmutzig) e.preventDefault(); });
  const geh = z => { if (location.hash === z) zeichne(); else location.hash = z; };

  /* ---------- Rezeptliste ---------- */
  function liste() {
    const feld = h('input', { type: 'search', placeholder: 'Rezeptname suchen', 'aria-label': 'Rezeptname suchen', value: S.text, oninput: e => { S.text = e.target.value; fuelle(); } });
    const ul = h('ul', { class: 'liste rezeptliste' }), leiste = h('div'), fuss = h('div');
    app.append(h('div', { class: 'kopf' }, h('h1', {}, 'Rezepte'), !D.nurLesen && h('a', { class: 'k haupt', href: '#/bearbeiten/neu' }, 'Neues Rezept')));
    if (!D.recipes.length) {
      app.append(h('div', { class: 'leer' }, h('h2', {}, 'Noch keine Rezepte'), h('p', {}, D.nurLesen ? 'Dieses Gerät zeigt eine Kopie. Lade unter „Mehr“ die Sicherung deines Smartphones.' : 'Lies deine Chefkoch-Rezepte am Laptop aus und lade die Datei hier. Oder lege ein Rezept von Hand an.'), knopf('Datei laden', importiere, 'haupt')));
      return;
    }
    if (S.kat && S.kat !== '-' && !D.categories.includes(S.kat)) S.kat = null;
    app.append(feld, leiste, ul, fuss);
    function treffer() {
      const t = L.falte(S.text).split(/\s+/).filter(Boolean);
      return D.recipes.filter(r => (!S.kat || (S.kat === '-' ? !r.categories.length : r.categories.includes(S.kat))) && t.every(w => L.falte(r.title).includes(w))).sort((a, b) => a.title.localeCompare(b.title, 'de'));
    }
    function fuelle() {
      const T = treffer(), ohne = D.recipes.some(r => !r.categories.length);
      const c = (t, k) => h('button', { type: 'button', class: 'chip', 'aria-pressed': String(S.kat === k), onclick: () => { S.kat = k; fuelle(); } }, t);
      leiste.replaceChildren(D.categories.length ? h('div', { class: 'chips' }, c('Alle', null), sortiert(D.categories).map(k => c(k, k)), ohne && c('Ohne Kategorie', '-')) : h('div', { style: 'height:12px' }),
        h('div', { class: 'kopf', style: 'margin:0 0 8px' }, h('span', { class: 'leise klein' }, S.wahl ? `${S.wahl.size} ausgewählt` : nr(T.length, 'Rezept', 'Rezepte')),
          S.wahl ? h('div', { class: 'reihe' }, knopf('Alle', () => { T.forEach(r => S.wahl.add(r.id)); fuelle(); }), knopf('Fertig', () => { S.wahl = null; fuelle(); })) : knopf('Auswählen', () => { S.wahl = new Set(); fuelle(); })));
      ul.replaceChildren(...T.map(r => {
        const inh = h('span', {}, h('b', {}, r.title), h('small', {}, r.categories.length ? sortiert(r.categories).join(', ') : nr(r.ingredients.length, 'Zutat', 'Zutaten')));
        return h('li', {}, S.wahl ? h('label', { class: 'zeile' }, h('input', { type: 'checkbox', checked: S.wahl.has(r.id), onchange: e => { S.wahl[e.target.checked ? 'add' : 'delete'](r.id); const y = scrollY; fuelle(); scrollTo(0, y); } }), inh) : h('a', { class: 'zeile', href: '#/rezept/' + encodeURIComponent(r.id) }, inh));
      }));
      if (!T.length) ul.append(h('li', { class: 'leer leise' }, 'Kein Rezept passt dazu.'));
      const n = S.wahl && S.wahl.size;
      fuss.className = S.wahl ? 'fuss' : ''; fuss.style.flexWrap = 'wrap';
      const gew = () => D.recipes.filter(r => S.wahl.has(r.id));
      fuss.replaceChildren(...(S.wahl ? [!D.nurLesen && knopf('Kategorien', () => katDialog(gew()), 'haupt', { disabled: !n }), knopf('Einkaufsliste', async () => { for (const r of gew()) aufListe(r, S.portionen[r.id] || r.servings); await speichere(false); melde(nr(n, 'Rezept', 'Rezepte') + ' auf der Einkaufsliste'); S.wahl = null; zeichne(true); }, '', { disabled: !n }), knopf('Export', () => exportDialog(gew()), '', { disabled: !n })].filter(Boolean) : []));
    }
    fuelle();
  }

  /* Kategorien für ein oder mehrere Rezepte setzen */
  async function katDialog(rs) {
    const neu = h('input', { type: 'text', placeholder: 'z. B. Vegetarisch', maxlength: 60 }), box = h('div');
    const st = new Map(D.categories.map(k => { const n = rs.filter(r => r.categories.includes(k)).length; return [k, n === rs.length ? 1 : n ? .5 : 0]; }));
    const male = () => box.replaceChildren(...sortiert([...st.keys()]).map(k => { const c = h('input', { type: 'checkbox', checked: st.get(k) === 1, onchange: e => st.set(k, e.target.checked ? 1 : 0) }); c.indeterminate = st.get(k) === .5; return h('label', { class: 'wahl' }, c, k); }));
    const dazu = () => { const k = L.sauber(neu.value); if (k) { st.set([...st.keys()].find(x => x.toLowerCase() === k.toLowerCase()) || k, 1); neu.value = ''; male(); } };
    neu.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); dazu(); } }); male();
    if (!await frage(rs.length > 1 ? `Kategorien für ${rs.length} Rezepte` : 'Kategorien', h('div', {}, box, h('label', { class: 'feld' }, h('span', {}, 'Neue Kategorie'), neu), knopf('Hinzufügen', dazu)), 'Speichern')) return;
    dazu();
    for (const [k, v] of st) { if (!D.categories.includes(k)) D.categories.push(k); for (const r of rs) { if (v === 1 && !r.categories.includes(k)) r.categories.push(k); if (v === 0) r.categories = r.categories.filter(c => c !== k); } }
    await speichere(); S.wahl = null; zeichne(true); melde('Kategorien gespeichert');
  }

  /* ---------- Rezept ansehen ---------- */
  const absaetze = t => String(t || '').split(/\n+/).filter(s => s.trim()).map(s => h('p', {}, s));
  function detail(id) {
    const r = D.recipes.find(x => x.id === id);
    if (!r) { app.append(h('div', { class: 'leer' }, h('h1', {}, 'Rezept nicht gefunden'), h('p', {}, h('a', { class: 'k', href: '#/' }, 'Zur Rezeptliste')))); return; }
    const tab = h('tbody'), hin = h('p');
    let ziel = S.portionen[id] || r.servings;
    const feld = h('input', { type: 'text', inputmode: 'decimal', id: 'port', autocomplete: 'off', value: L.formatZahl(ziel, true), oninput: () => { const z = L.zahl(feld.value); if (z > 0) { ziel = z; S.portionen[id] = z; male(); } }, onblur: () => { feld.value = L.formatZahl(ziel, true); } });
    const setz = z => { ziel = z; S.portionen[id] = z; feld.value = L.formatZahl(z, true); male(); };
    function male() {
      const f = r.servings ? ziel / r.servings : 1;
      tab.replaceChildren(...r.ingredients.map(z => { const s = L.zeige(z, f); return h('tr', {}, h('td', {}, L.sauber(s.menge + ' ' + s.einheit)), h('td', {}, s.name)); }));
      hin.replaceChildren(f === 1 ? '' : `Umgerechnet von ${L.formatZahl(r.servings, true)} auf ${L.formatZahl(ziel, true)} Portionen.`); hin.hidden = f === 1;
    }
    male();
    app.append(h('article', {},
      h('div', { class: 'reihe nichtdruck', style: 'margin-bottom:14px' }, h('a', { class: 'k', href: '#/' }, 'Zurück'), !D.nurLesen && h('a', { class: 'k', href: '#/bearbeiten/' + encodeURIComponent(id) }, 'Bearbeiten')),
      h('h1', {}, r.title),
      h('div', { class: 'chips um' }, sortiert(r.categories).map(k => h('button', { type: 'button', class: 'chip', onclick: () => { S.kat = k; S.text = ''; geh('#/'); } }, k)), !D.nurLesen && h('button', { type: 'button', class: 'chip leise', onclick: () => katDialog([r]) }, r.categories.length ? 'Ändern' : 'Kategorie zuordnen')),
      h('div', { class: 'detail' },
        h('section', { class: 'block' },
          r.servings ? h('div', { class: 'portion' }, h('label', { for: 'port' }, 'Portionen'), knopf('−', () => setz(ziel > 1 ? Math.ceil(ziel) - 1 : ziel), 'rund', { 'aria-label': 'Eine Portion weniger' }), feld, knopf('+', () => setz(Math.floor(ziel) + 1), 'rund', { 'aria-label': 'Eine Portion mehr' }), hin)
            : h('p', { class: 'karte' }, 'Die Portionszahl fehlt. Trage sie über „Bearbeiten“ nach, dann rechnet die App Mengen um.'),
          h('h2', {}, 'Zutaten'), h('table', { class: 'zutaten' }, tab),
          h('div', { class: 'nichtdruck' }, knopf('Auf die Einkaufsliste', async () => { aufListe(r, ziel); await speichere(false); zeichneNav(); melde('Zutaten auf der Einkaufsliste'); }, 'haupt'))),
        h('div', {}, h('section', { class: 'block schritte' }, h('h2', {}, 'Zubereitung'), r.steps ? absaetze(r.steps) : h('p', { class: 'leise' }, 'Keine Beschreibung vorhanden.')),
          r.notes && h('section', { class: 'block notiz' }, h('h2', {}, 'Notizen'), absaetze(r.notes))))));
  }

  /* ---------- Rezept bearbeiten ---------- */
  function editor(id) {
    if (D.nurLesen) return geh('#/');
    const alt = D.recipes.find(x => x.id === id);
    if (!alt && id !== 'neu') return detail(id);
    const r = alt || { title: '', servings: 4, ingredients: [], steps: '', notes: '', categories: S.kat && S.kat !== '-' ? [S.kat] : [], srcId: '' };
    const t = h('input', { type: 'text', value: r.title, maxlength: 200 }), p = h('input', { type: 'text', inputmode: 'decimal', value: r.servings ? L.formatZahl(r.servings, true) : '' }), st = h('textarea', { value: r.steps, rows: 12 }), n = h('textarea', { value: r.notes, rows: 4 }), box = h('div');
    const kats = new Set(r.categories), kb = h('div', { class: 'chips um' }), kn = h('input', { type: 'text', placeholder: 'Neue Kategorie', 'aria-label': 'Neue Kategorie', maxlength: 60 });
    const zeile = z => { const i = (v, l, a) => h('input', { type: 'text', value: v, 'aria-label': l, ...a }); const e = h('div', { class: 'zz' }, i(L.formatMenge(z || {}), 'Menge', { inputmode: 'text' }), i(z ? z.unit : '', 'Einheit'), i(z ? z.name : '', 'Zutat'), knopf('×', () => { e.remove(); schmutzig = true; }, 'rund weg', { 'aria-label': 'Zutat entfernen' })); e._z = z; e._m = L.formatMenge(z || {}); return e; };
    const malK = () => kb.replaceChildren(...sortiert([...new Set([...D.categories, ...kats])]).map(k => h('button', { type: 'button', class: 'chip', 'aria-pressed': String(kats.has(k)), onclick: () => { kats.has(k) ? kats.delete(k) : kats.add(k); schmutzig = true; malK(); } }, k)));
    const katDazu = () => { const k = L.sauber(kn.value); if (k) { kats.add(D.categories.find(x => x.toLowerCase() === k.toLowerCase()) || k); kn.value = ''; malK(); } };
    malK(); box.append(...(r.ingredients.length ? r.ingredients : [null, null, null]).map(zeile));
    kn.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); katDazu(); } });
    async function fertig() {
      if (!L.sauber(t.value)) { melde('Bitte gib einen Rezeptnamen ein.'); t.focus(); return; }
      const port = p.value.trim() ? L.zahl(p.value) : null;
      if (p.value.trim() && !(port > 0)) { melde('Die Portionszahl muss eine Zahl über 0 sein.'); p.focus(); return; }
      const ing = [];
      for (const e of box.children) {
        const [m, u, z] = e.querySelectorAll('input');
        if (!z.value.trim() && !m.value.trim()) continue;
        if (!z.value.trim()) { melde('Bei einer Menge fehlt die Zutat.'); z.focus(); return; }
        let w;
        if (e._z && m.value === e._m) w = { amount: e._z.amount, amountMax: e._z.amountMax };
        else { w = L.menge(m.value); if (w.rest) { melde(`„${m.value}“ ist keine Menge. Beispiele: 250, 1,5, 1/2, 2-3`); m.focus(); return; } }
        ing.push({ amount: w.amount, amountMax: w.amountMax, unit: u.value === (e._z ? e._z.unit : null) ? u.value : L.einheit(u.value), name: L.sauber(z.value) });
      }
      katDazu();
      Object.assign(r, { title: L.sauber(t.value), servings: port, ingredients: ing, steps: st.value.trim(), notes: n.value.trim(), categories: [...kats] });
      for (const k of kats) if (!D.categories.includes(k)) D.categories.push(k);
      if (!alt) { r.id = neuId(); D.recipes.push(r); }
      delete S.portionen[r.id]; await speichere(); schmutzig = false; melde('Rezept gespeichert');
      letzter = '#/rezept/' + encodeURIComponent(r.id); history.replaceState(null, '', letzter); zeichne();
    }
    app.append(h('form', { oninput: () => { schmutzig = true; }, onsubmit: e => { e.preventDefault(); fertig(); } },
      h('div', { class: 'kopf' }, h('h1', {}, alt ? 'Rezept bearbeiten' : 'Neues Rezept')),
      h('label', { class: 'feld' }, h('span', {}, 'Rezeptname'), t), h('label', { class: 'feld', style: 'max-width:160px' }, h('span', {}, 'Portionen'), p),
      h('div', { class: 'block' }, h('span', { class: 'beschr' }, 'Zutaten'), h('div', { class: 'zz zzk', 'aria-hidden': 'true' }, h('span', {}, 'Menge'), h('span', {}, 'Einheit'), h('span', {}, 'Zutat')), box, knopf('Zutat hinzufügen', () => { const z = zeile(); box.append(z); z.querySelector('input').focus(); })),
      h('label', { class: 'feld' }, h('span', {}, 'Zubereitung'), st),
      h('div', { class: 'block' }, h('span', { class: 'beschr' }, 'Kategorien'), kb, h('div', { class: 'reihe', style: 'flex-wrap:nowrap' }, kn, knopf('Hinzufügen', katDazu))),
      h('label', { class: 'feld' }, h('span', {}, 'Notizen'), n),
      alt && knopf('Rezept löschen', async () => { if (!await frage('Rezept löschen?', `„${alt.title}“ wird von diesem Gerät gelöscht. Das lässt sich nur über eine Sicherung rückgängig machen.`, 'Löschen', true)) return; D.recipes = D.recipes.filter(x => x !== alt); await speichere(); schmutzig = false; geh('#/'); melde('Rezept gelöscht'); }, 'weg'),
      h('div', { class: 'fuss' }, h('a', { class: 'k', href: alt ? '#/rezept/' + encodeURIComponent(id) : '#/' }, 'Abbrechen'), h('button', { class: 'k haupt' }, 'Speichern'))));
  }

  /* ---------- Suche nach Zutaten ---------- */
  function suche() {
    const alle = L.index(D.recipes), aus = h('div'), chips = h('div', { class: 'chips um' }), vor = h('div', { class: 'chips um' });
    const feld = h('input', { type: 'text', placeholder: 'z. B. Kartoffeln, Lauch', 'aria-label': 'Zutat eingeben', autocomplete: 'off', enterkeyhint: 'done', oninput: () => { if (/[,;]/.test(feld.value)) dazu(); else male(); }, onkeydown: e => { if (e.key === 'Enter') { e.preventDefault(); dazu(); } } });
    const rein = t => { for (const s of t.split(/[,;]/)) { const k = L.sauber(s); if (k && !S.chips.some(c => c.toLowerCase() === k.toLowerCase())) S.chips.push(k); } feld.value = ''; male(); };
    const dazu = () => rein(feld.value);
    function male() {
      chips.replaceChildren(...S.chips.map(c => h('button', { type: 'button', class: 'chip an', 'aria-label': c + ' entfernen', onclick: () => { S.chips = S.chips.filter(x => x !== c); male(); } }, c + '  ×'))); chips.hidden = !S.chips.length;
      const q = L.falte(feld.value.trim());
      vor.replaceChildren(...(q ? alle.filter(z => L.falte(z.name).includes(q)).sort((a, b) => L.falte(b.name).startsWith(q) - L.falte(a.name).startsWith(q) || b.anzahl - a.anzahl) : S.chips.length ? [] : [...alle].sort((a, b) => b.anzahl - a.anzahl)).slice(0, q ? 8 : 14).map(z => h('button', { type: 'button', class: 'chip', onclick: () => { rein(z.name); feld.focus(); } }, `${z.name} (${z.anzahl})`))); vor.hidden = !vor.childElementCount;
      if (!S.chips.length) { aus.replaceChildren(h('p', { class: 'leise' }, alle.length ? `Gib ein, was du da hast. ${alle.length} verschiedene Zutaten sind erfasst.` : 'Sobald Rezepte vorhanden sind, findest du sie hier über ihre Zutaten.')); return; }
      const T = L.sucheZutaten(D.recipes, S.chips);
      aus.replaceChildren(h('p', { class: 'leise klein' }, T.length ? nr(T.length, 'Rezept', 'Rezepte') + ', beste Treffer zuerst' : 'Kein Rezept enthält diese Zutaten.'),
        T.length ? h('ul', { class: 'liste' }, T.map(e => h('li', {}, h('a', { class: 'zeile', href: '#/rezept/' + encodeURIComponent(e.r.id) }, h('span', {}, h('b', {}, e.r.title), h('small', {}, `${e.da.length} von ${S.chips.length} enthalten` + (e.fehlt.length ? ` · nicht im Rezept: ${e.fehlt.join(', ')}` : ''))))))) : '');
    }
    app.append(h('h1', { style: 'margin-bottom:16px' }, 'Nach Zutaten suchen'), h('div', { class: 'reihe', style: 'flex-wrap:nowrap' }, feld, knopf('Hinzufügen', dazu)), chips, vor, aus); male();
  }

  /* ---------- Einkaufsliste ---------- */
  function aufListe(r, portionen) {
    const f = r.servings && portionen ? portionen / r.servings : 1;
    for (const z of r.ingredients) D.shopping.push({ id: neuId(), name: z.name, unit: z.unit, amount: z.amount == null ? null : z.amount * f, amountMax: z.amountMax == null ? null : z.amountMax * f, src: r.title, checked: false });
  }
  function einkauf() {
    const feld = h('input', { type: 'text', placeholder: 'Artikel, z. B. 2 l Milch', 'aria-label': 'Eigenen Artikel eingeben', autocomplete: 'off' });
    app.append(h('h1', { style: 'margin-bottom:16px' }, 'Einkaufsliste'),
      h('form', { class: 'reihe', style: 'flex-wrap:nowrap;margin-bottom:16px', onsubmit: async e => { e.preventDefault(); if (!feld.value.trim()) return; const z = L.zerlege(feld.value); D.shopping.push({ id: neuId(), ...z, src: '', checked: false }); await speichere(false); zeichne(true); app.querySelector('input').focus(); } }, feld, h('button', { class: 'k haupt' }, 'Hinzufügen')));
    const G = L.fasseZusammen(D.shopping), offen = G.filter(g => !g.checked), weg = G.filter(g => g.checked);
    if (!G.length) { app.append(h('p', { class: 'leise' }, 'Die Liste ist leer. Öffne ein Rezept und tippe auf „Auf die Einkaufsliste“, oder trage oben eigene Artikel ein.')); return; }
    const ul = (g, kl) => h('ul', { class: 'liste ' + kl }, g.map(e => h('li', { class: 'eink' }, h('label', { class: 'zeile' },
      h('input', { type: 'checkbox', checked: e.checked, onchange: async v => { for (const p of D.shopping) if (e.ids.includes(p.id)) p.checked = v.target.checked; await speichere(false); zeichne(true); } }),
      h('span', {}, h('b', {}, (e.menge ? e.menge + ' ' : '') + e.name), e.quellen.length ? h('small', {}, e.quellen.join(', ')) : null)),
      knopf('×', async () => { D.shopping = D.shopping.filter(p => !e.ids.includes(p.id)); await speichere(false); zeichne(true); }, 'rund', { 'aria-label': e.name + ' entfernen', style: 'border:0;background:none' }))));
    if (offen.length) app.append(ul(offen, '')); else app.append(h('p', {}, 'Alles eingekauft.'));
    if (weg.length) app.append(h('h2', { style: 'margin:28px 0 8px' }, 'Erledigt'), ul(weg, 'erledigt'));
    app.append(h('div', { class: 'reihe', style: 'margin-top:20px' }, weg.length ? knopf('Erledigte entfernen', async () => { D.shopping = D.shopping.filter(p => !p.checked); await speichere(false); zeichne(); }) : null,
      knopf('Liste leeren', async () => { if (await frage('Einkaufsliste leeren?', 'Alle Einträge werden entfernt. Deine Rezepte bleiben erhalten.', 'Leeren', true)) { D.shopping = []; await speichere(false); zeichne(); } }, 'weg')));
  }

  /* ---------- Import, Sicherung, Export ---------- */
  function importiere() {
    const i = h('input', { type: 'file', accept: '.json,application/json' });
    i.onchange = async () => {
      let q; try { q = JSON.parse(await i.files[0].text()); } catch { return melde('Diese Datei ist keine lesbare Rezeptdatei.'); }
      if (q && q.art === 'chefkoch-auslese' && Array.isArray(q.rezepte)) {
        if (D.nurLesen) return melde('Lade die Chefkoch-Datei auf deinem Smartphone. Dieses Gerät zeigt nur eine Kopie.');
        const da = new Set(D.recipes.map(r => r.srcId).filter(Boolean)); let neu = 0, alt = 0;
        for (const e of q.rezepte) { const r = L.ausAuslese(e || {}); if (!r.title) continue; if (r.srcId && da.has(r.srcId)) { alt++; continue; } da.add(r.srcId); r.id = neuId(); D.recipes.push(r); neu++; }
        await speichere(); geh('#/'); melde(`${nr(neu, 'Rezept', 'Rezepte')} übernommen` + (alt ? `, ${alt} waren schon da` : ''));
      } else if (q && q.art === 'rezeptbuch-sicherung' && Array.isArray(q.recipes)) {
        if (D.recipes.length && !await frage('Bestand ersetzen?', `Die ${nr(D.recipes.length, 'Rezept', 'Rezepte')} auf diesem Gerät werden durch die Sicherung vom ${new Date(q.zeit).toLocaleDateString('de-DE')} mit ${nr(q.recipes.length, 'Rezept', 'Rezepten')} ersetzt.`, 'Ersetzen', true)) return;
        const s = v => v == null ? '' : String(v), z = v => typeof v === 'number' && isFinite(v) ? v : null, a = v => Array.isArray(v) ? v : [];
        D.recipes = q.recipes.map(r => ({ id: s(r.id) || neuId(), title: s(r.title), servings: z(r.servings), ingredients: a(r.ingredients).map(i => ({ amount: z(i.amount), amountMax: z(i.amountMax), unit: s(i.unit), name: s(i.name) })), steps: s(r.steps), notes: s(r.notes), srcId: s(r.srcId), categories: a(r.categories).map(s) }));
        D.categories = [...new Set([...a(q.categories).map(s), ...D.recipes.flatMap(r => r.categories)])];
        D.shopping = a(q.shopping).map(p => ({ id: s(p.id) || neuId(), name: s(p.name), unit: s(p.unit), amount: z(p.amount), amountMax: z(p.amountMax), src: s(p.src), checked: !!p.checked }));
        S.portionen = {}; await speichere(); D.sicherung = D.geaendert; await speichere(false); geh('#/'); melde(nr(D.recipes.length, 'Rezept', 'Rezepte') + ' geladen');
      } else melde('Diese Datei stammt nicht aus dem Rezeptbuch.');
    };
    i.click();
  }
  async function sichere() {
    lade_herunter(`Rezeptbuch_Sicherung_${heute()}.json`, JSON.stringify({ art: 'rezeptbuch-sicherung', version: 1, zeit: Date.now(), recipes: D.recipes, categories: D.categories, shopping: D.shopping }, null, 1), 'application/json');
    D.sicherung = Date.now(); await speichere(false); zeichne(true); melde('Sicherung im Ordner „Downloads“ gespeichert');
  }
  async function exportDialog(rs) {
    const fest = !!rs, titel = h('input', { type: 'text', value: 'Mein Rezeptbuch', maxlength: 100 }), seite = h('input', { type: 'checkbox', checked: true });
    const ks = fest ? [] : sortiert(D.categories).map(k => h('input', { type: 'checkbox', checked: true, value: k })), oh = !fest && h('input', { type: 'checkbox', checked: true });
    if (!await frage('Kochbuch für LibreOffice', h('div', {}, h('label', { class: 'feld' }, h('span', {}, 'Titel'), titel), fest ? h('p', {}, nr(rs.length, 'Rezept', 'Rezepte') + ' ausgewählt') : ks.length ? h('div', {}, h('span', { class: 'beschr' }, 'Kategorien'), ks.map(c => h('label', { class: 'wahl' }, c, c.value)), h('label', { class: 'wahl' }, oh, 'Rezepte ohne Kategorie')) : null, h('label', { class: 'wahl', style: 'border-top:1px solid var(--linie)' }, seite, 'Jedes Rezept auf neuer Seite')), 'Exportieren')) return;
    const K = fest ? null : ks.filter(c => c.checked).map(c => c.value);
    const A = fest ? rs : D.recipes.filter(r => r.categories.length ? r.categories.some(k => K.includes(k)) : oh.checked);
    if (!A.length) return melde('In dieser Auswahl sind keine Rezepte.');
    lade_herunter(`${(titel.value.replace(/[^\p{L}\p{N} ._-]/gu, '').trim() || 'Rezeptbuch')}.odt`, L.odt(A, { titel: titel.value.trim(), neueSeite: seite.checked, kategorien: K }), 'application/vnd.oasis.opendocument.text');
    if (S.wahl) { S.wahl = null; zeichne(true); } melde('Kochbuch im Ordner „Downloads“ gespeichert');
  }

  function mehr() {
    const veraltet = D.geaendert > D.sicherung && D.recipes.length;
    app.append(h('h1', { style: 'margin-bottom:20px' }, 'Mehr'),
      h('section', { class: 'karte' }, h('h2', {}, 'Sicherung und Abgleich'), h('p', {}, 'Die Rezepte liegen nur auf diesem Gerät. Die Sicherungsdatei schützt vor Verlust und bringt den Stand auf den Laptop.'),
        h('p', { class: 'klein leise' }, D.sicherung ? 'Letzte Sicherung: ' + new Date(D.sicherung).toLocaleDateString('de-DE') + (veraltet ? '. Seitdem gab es Änderungen.' : '.') : 'Noch keine Sicherung erstellt.'),
        h('div', { class: 'reihe' }, knopf('Sicherung speichern', sichere, 'haupt', { disabled: !D.recipes.length }), knopf('Datei laden', importiere))),
      h('section', { class: 'karte' }, h('h2', {}, 'Kochbuch für LibreOffice'), h('p', {}, 'Erstellt ein Writer-Dokument mit Inhaltsverzeichnis, nach Kategorien geordnet.'), knopf('Kochbuch exportieren', () => exportDialog(), 'haupt', { disabled: !D.recipes.length })),
      !D.nurLesen && h('section', { class: 'karte' }, h('h2', {}, 'Kategorien'), D.categories.length ? h('ul', { class: 'liste', style: 'margin-bottom:14px' }, sortiert(D.categories).map(k => h('li', { class: 'eink' }, h('span', { class: 'zeile' }, h('span', { class: 'fuell' }, h('b', {}, k), h('small', {}, nr(D.recipes.filter(r => r.categories.includes(k)).length, 'Rezept', 'Rezepte')))), knopf('Ändern', () => katAendern(k))))) : h('p', { class: 'leise' }, 'Noch keine Kategorien angelegt.'),
        h('form', { class: 'reihe', style: 'flex-wrap:nowrap', onsubmit: async e => { e.preventDefault(); const k = L.sauber(e.target.elements[0].value); if (!k) return; if (D.categories.some(x => x.toLowerCase() === k.toLowerCase())) return melde('Diese Kategorie gibt es schon.'); D.categories.push(k); await speichere(); zeichne(true); } }, h('input', { type: 'text', placeholder: 'Neue Kategorie', 'aria-label': 'Neue Kategorie', maxlength: 60 }), h('button', { class: 'k' }, 'Anlegen'))),
      h('section', { class: 'karte' }, h('h2', {}, 'Dieses Gerät'), h('label', { class: 'wahl' }, h('input', { type: 'checkbox', checked: D.nurLesen, onchange: async e => { D.nurLesen = e.target.checked; await speichere(false); zeichne(true); } }), 'Nur Kopie anzeigen, Bearbeiten sperren'), h('p', { class: 'klein leise', style: 'margin:6px 0 0' }, 'Für den Laptop gedacht, damit Änderungen nur am Smartphone entstehen.')));
  }
  async function katAendern(k) {
    const f = h('input', { type: 'text', value: k, maxlength: 60 }), w = h('input', { type: 'checkbox' });
    if (!await frage('Kategorie ändern', h('div', {}, h('label', { class: 'feld' }, h('span', {}, 'Name'), f), h('label', { class: 'wahl' }, w, 'Kategorie löschen (Rezepte bleiben erhalten)')), 'Speichern')) return;
    const n = L.sauber(f.value); if (!w.checked && !n) return;
    const ziel = w.checked ? null : D.categories.find(x => x !== k && x.toLowerCase() === n.toLowerCase()) || n;
    D.categories = [...new Set(D.categories.map(x => x === k ? ziel : x).filter(Boolean))];
    for (const r of D.recipes) if (r.categories.includes(k)) r.categories = [...new Set(r.categories.map(x => x === k ? ziel : x).filter(Boolean))];
    if (S.kat === k) S.kat = null; await speichere(); zeichne(true);
  }

  zeichne();
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist();
  if ('serviceWorker' in navigator && /^http/.test(location.protocol)) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
