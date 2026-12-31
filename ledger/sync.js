// Two-way sync between this device and one private Google Sheet.
// S.base remembers each row as it was at the last sync, so a change on either side can be told apart.
const Sync = (() => {
  const COLS = ['ID','Date','Type','Source or category','Description','App','App split','Earned in','Paid out or original price','Currency','Bank fee','Market rate','Bank amount','Repeats','Receipt','Note','Deleted'];
  const LCOLS = ['ID','Kind','Name','Hidden','Deleted'];
  const KIND = {src:'Income source', cat:'Expense category', app:'App'};
  const SET = {home:'Bank currency', fy:'Year starts in month'};
  const ALL = 'Whole studio', SPLIT = 'Split by app';
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const txt = v => v == null ? '' : String(v).trim();
  const same = (a, b) => a.toLowerCase() === b.toLowerCase();
  const n = v => { if (v === '' || v == null) return ''; const x = typeof v === 'number' ? v : Number(String(v).replace(/[,\s]/g, '')); return Number.isFinite(x) ? x : NaN; };
  const nameOf = (S, k, id) => S[k].find(x => x.id === id)?.name || '';

  // ---- one entry <-> one row
  function row(e, S) {
    const inn = e.t === 'in', orig = n(e.orig);
    return {
      'ID': e.id, 'Date': e.date, 'Type': inn ? 'Income' : 'Expense',
      'Source or category': inn ? nameOf(S, 'src', e.src) : nameOf(S, 'cat', e.cat),
      'Description': inn ? '' : txt(e.name),
      'App': e.app === 'split' ? SPLIT : e.app === 'all' ? ALL : nameOf(S, 'app', e.app),
      'App split': e.app === 'split' ? Object.keys(e.split).filter(k => n(e.split[k])).sort().map(k => nameOf(S, 'app', k) + ': ' + n(e.split[k])).join('; ') : '',
      'Earned in': inn ? e.period : '', 'Paid out or original price': inn ? n(e.paid) : orig,
      'Currency': inn || orig ? e.cur : '', 'Bank fee': inn ? n(e.fee) : '', 'Market rate': inn ? n(e.mkt) : '',
      'Bank amount': n(inn ? e.got : e.amt), 'Repeats': inn ? '' : ({month:'Monthly', year:'Yearly'}[e.rep] || ''),
      'Receipt': inn ? '' : txt(e.link), 'Note': txt(e.note), 'Deleted': ''
    };
  }
  const str = (e, S) => JSON.stringify(COLS.map(c => row(e, S)[c]));
  const date = v => {
    if (typeof v === 'number' && v > 20000 && v < 80000) return new Date(Math.round((Math.floor(v) - 25569) * 864e5)).toISOString().slice(0, 10);
    const m = /^(\d{4})-(\d\d)(?:-(\d\d))?$/.exec(txt(v)); if (!m) return '';
    const d = new Date(Date.UTC(+m[1], m[2] - 1, +(m[3] || 1)));
    return d.getUTCMonth() === m[2] - 1 && d.getUTCDate() === +(m[3] || 1) ? d.toISOString().slice(0, 10) : '';
  };
  // Returns an entry, or null when a person typed something that can't be read safely.
  function parse(o, S, alias = {}) {
    const type = txt(o['Type']), t = /^inc/i.test(type) ? 'in' : /^exp/i.test(type) ? 'out' : '';
    const d = date(o['Date']), amount = n(o['Bank amount']), who = txt(o['Source or category']);
    const paid = n(o['Paid out or original price']), fee = n(o['Bank fee']), mkt = n(o['Market rate']);
    const cur = txt(o['Currency']).toUpperCase() || S.home, app = txt(o['App']) || ALL, rep = txt(o['Repeats']);
    if (!t || !d || !who || !(amount > 0) || [paid, fee, mkt].some(x => Number.isNaN(x) || x < 0) || !/^[A-Z]{3}$/.test(cur)) return null;
    if (t === 'in' && !(paid > 0) && cur !== S.home) return null;
    if (t === 'out' && !txt(o['Description'])) return null;
    if (rep && !/^(month|year)/i.test(rep)) return null;
    const parts = [];
    if (same(app, SPLIT)) {
      for (const p of txt(o['App split']).split(';')) { const i = p.lastIndexOf(':'), v = n(p.slice(i + 1).trim()); if (i < 1 || !(v > 0)) return null; parts.push([p.slice(0, i).trim(), v]); }
    }
    const find = (k, name) => {
      const id = alias[k + name.toLowerCase()]; if (id) return id;
      let x = S[k].find(x => same(x.name, name)); if (!x) S[k].push(x = {id: k[0] + uid(), name}); return x.id;
    };
    const e = {id: txt(o['ID']), t, date: d, app: same(app, ALL) ? 'all' : same(app, SPLIT) ? 'split' : find('app', app), split: {}, note: txt(o['Note']), src: '', cat: '', name: '', period: d.slice(0, 7), paid: '', cur, got: '', fee: '', mkt: '', amt: '', orig: '', rep: '', link: ''};
    parts.forEach(([a, v]) => { const id = find('app', a); e.split[id] = (e.split[id] || 0) + v; });
    if (t === 'in') Object.assign(e, {src: find('src', who), paid: paid || amount, got: amount, fee, mkt, period: (date(o['Earned in']) || d).slice(0, 7)});
    else Object.assign(e, {cat: find('cat', who), name: txt(o['Description']), amt: amount, orig: paid, rep: /^m/i.test(rep) ? 'month' : /^y/i.test(rep) ? 'year' : '', link: txt(o['Receipt'])});
    return e;
  }

  // ---- lists and settings
  const items = S => [...['src','cat','app'].flatMap(k => S[k].map(x => ({id: x.id, k, name: x.name, off: !!x.off}))), {id: 'home', k: 'set', name: S.home}, {id: 'fy', k: 'set', name: String(S.fy + 1)}];
  const lrow = x => ({'ID': x.id, 'Kind': KIND[x.k] || SET[x.id], 'Name': x.name, 'Hidden': x.off ? 'Yes' : '', 'Deleted': ''});
  const lstr = x => JSON.stringify(LCOLS.map(c => lrow(x)[c]));
  function lparse(o) {
    const id = txt(o['ID']), name = txt(o['Name']), kind = txt(o['Kind']);
    if (id === 'home') return /^[A-Z]{3}$/.test(name) ? {id, k: 'set', name} : null;
    if (id === 'fy') return +name >= 1 && +name <= 12 ? {id, k: 'set', name: String(+name)} : null;
    const k = Object.keys(KIND).find(k => same(KIND[k], kind));
    return k && name ? {id, k, name, off: !!txt(o['Hidden'])} : null;
  }
  function setItem(S, x) {
    if (x.k === 'set') { if (x.id === 'home') S.home = x.name; else S.fy = x.name - 1; return; }
    const v = {id: x.id, name: x.name, ...(x.off ? {off: true} : {})}, i = S[x.k].findIndex(y => y.id === x.id);
    if (i < 0) S[x.k].push(v); else S[x.k][i] = v;
  }

  function table(values, cols, tab) {
    const head = (values[0] || []).map(txt), missing = cols.filter(c => !head.includes(c));
    if (missing.length) throw Object.assign(new Error(`The "${tab}" tab is missing the column "${missing[0]}". Put that heading back in row 1, then sync again.`), {code: 'columns'});
    const rows = [];
    values.slice(1).forEach((r, i) => { const o = {}; cols.forEach(c => o[c] = r[head.indexOf(c)] ?? ''); if (cols.some(c => txt(o[c]) !== '')) rows.push({at: i + 2, o}); });
    return {head, rows};
  }
  // Unknown columns stay null, which the Sheets API leaves untouched.
  const cells = (head, o) => head.map(h => h in o ? o[h] : null);

  // Rows marked as deleted in the sheet, newest first. Works on a copy, so looking changes nothing.
  function listDeleted(S, values) {
    const copy = structuredClone({home: S.home, src: S.src, cat: S.cat, app: S.app}), rows = table(values, COLS, 'Entries').rows;
    const seen = new Set([...S.E.map(e => e.id), ...rows.filter(r => !txt(r.o['Deleted'])).map(r => txt(r.o['ID']))]), out = [];
    for (const r of rows) {
      const id = txt(r.o['ID']); if (!txt(r.o['Deleted']) || !id || seen.has(id)) continue;
      const e = parse(r.o, copy); if (!e) continue;
      seen.add(id); out.push({o: r.o, e, who: e.t === 'in' ? nameOf(copy, 'src', e.src) : e.name, when: date(r.o['Deleted'])});
    }
    return out.sort((a, b) => a.when === b.when ? (a.e.date < b.e.date ? 1 : -1) : a.when < b.when ? 1 : -1);
  }

  // How many changes this device still has to send.
  function pending(S) {
    const seen = new Set(S.E.map(e => e.id)), L = items(S), ids = new Set(L.map(x => x.id));
    return S.E.filter(e => S.base.E[e.id] !== str(e, S)).length + Object.keys(S.base.E).filter(id => !seen.has(id)).length
      + (S.sheet ? L.filter(x => S.base.L[x.id] !== lstr(x)).length + Object.keys(S.base.L).filter(id => !ids.has(id)).length : 0);
  }

  // Merges the sheet into S, in one go, and returns what has to be written back.
  function merge(S, entryValues, listValues, missing = 'stop') {
    const T = table(entryValues, COLS, 'Entries'), LT = table(listValues, LCOLS, 'Lists');
    const inSheet = new Set(T.rows.map(r => txt(r.o['ID'])).filter(Boolean));
    const mine = new Map(S.E.map(e => [e.id, e])), mineStr = new Map(S.E.map(e => [e.id, str(e, S)]));
    const gone = S.E.filter(e => S.base.E[e.id] !== undefined && !inSheet.has(e.id));
    if (missing === 'stop' && gone.length >= 3 && gone.length > S.E.length * .2) throw Object.assign(new Error(`${gone.length} entries on this device are no longer in the sheet.`), {code: 'missing', count: gone.length});
    const put = {E: [], L: []}, add = {E: [], L: []}, alias = {};

    // Lists first, because entries refer to them by name.
    const usedIds = new Set(S.E.flatMap(e => [e.src, e.cat, e.app, ...Object.keys(e.split || {})]));
    const L = new Map(items(S).map(x => [x.id, x])), LS = new Map([...L].map(([id, x]) => [id, lstr(x)])), seenL = new Set();
    for (const r of LT.rows) {
      let id = txt(r.o['ID']); const del = txt(r.o['Deleted']), fresh = !id || seenL.has(id);
      if (fresh) { if (del) continue; r.o['ID'] = id = 'l' + uid(); }
      const x = lparse(r.o); seenL.add(id);
      if (!x && !del) { continue; }
      const l = L.get(id), b = S.base.L[id];
      if (l && b !== undefined && LS.get(id) !== b) { put.L.push({at: r.at, x: l}); if (x && l.k !== 'set') alias[l.k + x.name.toLowerCase()] = id; }
      else if (!l && b !== undefined) { if (!del) put.L.push({at: r.at, id, del: true}); else delete S.base.L[id]; }
      else if (del) { if (l && usedIds.has(id)) put.L.push({at: r.at, x: l}); else { if (l && l.k !== 'set') S[l.k] = S[l.k].filter(y => y.id !== id); delete S.base.L[id]; } }
      else { setItem(S, x); S.base.L[id] = lstr(x); if (fresh) { put.L.push({at: r.at, x}); } }
    }
    for (const [id, l] of L) if (!seenL.has(id) && S.base.L[id] !== undefined && LS.get(id) === S.base.L[id] && l.k !== 'set' && !usedIds.has(id)) { S[l.k] = S[l.k].filter(y => y.id !== id); delete S.base.L[id]; }
    for (const id of Object.keys(S.base.L)) if (!seenL.has(id) && !L.has(id)) delete S.base.L[id];

    const seen = new Map(); let bad = 0;
    for (const r of T.rows) {
      let id = txt(r.o['ID']); const del = txt(r.o['Deleted']), same2 = JSON.stringify(COLS.map(c => txt(r.o[c]))), fresh = !id || seen.has(id);
      // An exact repeat with the same ID is the same entry sent twice. A changed one is a row someone copied to make a new entry.
      if (id && seen.get(id) === same2) { if (!del) put.E.push({at: r.at, id, del: true, twin: true}); continue; }
      if (fresh) { if (del) continue; id = 'h' + uid(); }
      seen.set(id, same2);
      const l = mine.get(id), b = S.base.E[id], changed = l && mineStr.get(id) !== b;
      if (del) { if (changed) put.E.push({at: r.at, e: l}); else { mine.delete(id); delete S.base.E[id]; } continue; }
      if (!l && b !== undefined) { put.E.push({at: r.at, id, del: true}); continue; }
      const e = changed ? null : parse({...r.o, 'ID': id}, S, alias);
      if (changed) { put.E.push({at: r.at, e: l}); continue; }
      if (!e) { bad++; continue; }
      mine.set(id, e); S.base.E[id] = str(e, S);
      const now = row(e, S);
      if (fresh || ['Source or category', 'App', 'App split'].some(c => txt(r.o[c]) !== now[c])) put.E.push({at: r.at, e});
    }
    for (const [id, l] of [...mine]) if (!seen.has(id)) {
      if (S.base.E[id] !== undefined && mineStr.get(id) === S.base.E[id] && missing !== 'restore') { mine.delete(id); delete S.base.E[id]; }
      else add.E.push({e: l});
    }
    for (const id of Object.keys(S.base.E)) if (!seen.has(id) && !mine.has(id)) delete S.base.E[id];
    S.E = [...mine.values()];
    const queued = new Set(put.L.map(p => p.x?.id));
    for (const x of items(S)) if (!seenL.has(x.id) && !queued.has(x.id)) add.L.push({x});

    const freeze = p => p.del ? {at: p.at, id: p.id, del: true, twin: p.twin} : p.e ? {at: p.at, id: p.e.id, o: row(p.e, S), s: str(p.e, S)} : (x => ({at: p.at, id: x.id, o: lrow(x), s: lstr(x)}))(items(S).find(y => y.id === p.x.id) || p.x);
    return {bad, head: {E: T.head, L: LT.head}, put: {E: put.E.map(freeze), L: put.L.map(freeze)}, add: {E: add.E.map(freeze), L: add.L.map(freeze)}};
  }

  // ---- Google
  let token = null, client = null;
  const signedIn = () => !!token && token.until > Date.now();
  function signIn() {
    return new Promise((ok, no) => {
      if (!self.google?.accounts?.oauth2) return no(new Error("Google sign-in hasn't loaded. Check your connection and try again."));
      client = google.accounts.oauth2.initTokenClient({
        client_id: CLIENT_ID, scope: 'https://www.googleapis.com/auth/drive.file', prompt: '',
        callback: r => { if (r.error || !google.accounts.oauth2.hasGrantedAllScopes(r, 'https://www.googleapis.com/auth/drive.file')) return no(new Error("Google didn't give access to the ledger file.")); token = {value: r.access_token, until: Date.now() + (r.expires_in - 60) * 1000}; ok(); },
        error_callback: e => no(new Error(e.type === 'popup_closed' ? 'Sign-in was closed.' : e.type === 'popup_failed_to_open' ? 'The browser blocked the sign-in window. Allow pop-ups for this site.' : 'Google sign-in failed.'))
      });
      client.requestAccessToken();
    });
  }
  function signOut() { token = null; }
  async function api(url, method = 'GET', body) {
    let r;
    try { r = await fetch(url, {method, headers: {Authorization: 'Bearer ' + token?.value, ...(body ? {'Content-Type': 'application/json'} : {})}, body: body && JSON.stringify(body)}); }
    catch { throw Object.assign(new Error("Can't reach Google. Your changes are safe on this device."), {code: 'offline'}); }
    if (r.status === 401) { token = null; throw Object.assign(new Error('Sign in again to sync.'), {code: 'auth'}); }
    if (!r.ok) {
      const j = await r.json().catch(() => ({})), m = j.error?.message || '';
      throw Object.assign(new Error(r.status === 429 ? 'Google is busy. Try again in a minute.' : /has not been used|is disabled/i.test(m) ? 'Turn on the Google Sheets API and Google Drive API in your Google Cloud project.' : `Google returned an error (${r.status}). Nothing on this device was lost.`), {status: r.status});
    }
    return r.json();
  }
  const DRIVE = 'https://www.googleapis.com/drive/v3/files', SHEETS = 'https://sheets.googleapis.com/v4/spreadsheets/';

  async function locate(S) {
    if (S.sheet) {
      let f; try { f = await api(`${DRIVE}/${S.sheet}?fields=id,trashed`); }
      catch (e) { if (e.status === 404 || e.status === 403) throw new Error("Can't open your ledger sheet. You may have signed in to a different Google account, or the sheet was deleted."); throw e; }
      if (f.trashed) throw new Error('Your ledger sheet is in the Google Drive bin. Restore it, then sync again.');
      return S.sheet;
    }
    const q = encodeURIComponent("appProperties has { key='studioLedger' and value='1' } and trashed=false");
    const found = await api(`${DRIVE}?q=${q}&orderBy=createdTime&fields=files(id)`);
    if (found.files.length) return found.files[0].id;
    return (await api(`${DRIVE}?fields=id`, 'POST', {name: 'Studio ledger', mimeType: 'application/vnd.google-apps.spreadsheet', appProperties: {studioLedger: '1'}})).id;
  }
  async function tabs(id, S) {
    const info = await api(`${SHEETS}${id}?fields=sheets.properties(sheetId,title)`), have = info.sheets.map(s => s.properties), lost = ['Entries', 'Lists'].filter(t => !have.some(s => s.title === t));
    if (!lost.length) return;
    if (Object.keys(S.base.E).length || Object.keys(S.base.L).length) throw new Error(`The "${lost[0]}" tab is missing from your sheet. Restore it or rename it back, then sync again.`);
    const requests = [], frozen = {gridProperties: {frozenRowCount: 1}};
    lost.forEach((title, i) => requests.push(i === 0 && lost.length === 2 && have.length === 1 ? {updateSheetProperties: {properties: {sheetId: have[0].sheetId, title, ...frozen}, fields: 'title,gridProperties.frozenRowCount'}} : {addSheet: {properties: {title, ...frozen}}}));
    await api(`${SHEETS}${id}:batchUpdate`, 'POST', {requests});
  }
  const push = (id, data) => api(`${SHEETS}${id}/values:batchUpdate`, 'POST', {valueInputOption: 'RAW', data});

  const deleted = async S => listDeleted(S, (await api(`${SHEETS}${S.sheet}/values:batchGet?ranges='Entries'&valueRenderOption=UNFORMATTED_VALUE`)).valueRanges[0].values || []);
  // S is the live state: everything after the last read and before the first write happens without waiting.
  async function run(getS, onMerge, missing) {
    let S = getS(); const id = await locate(S); await tabs(id, S);
    const read = async () => (await api(`${SHEETS}${id}/values:batchGet?ranges='Entries'&ranges='Lists'&valueRenderOption=UNFORMATTED_VALUE`)).valueRanges.map(v => v.values || []);
    let [ev, lv] = await read();
    const heads = [];
    if (!ev.length) { heads.push({range: "'Entries'!A1", values: [COLS]}); ev = [COLS]; }
    if (!lv.length) { heads.push({range: "'Lists'!A1", values: [LCOLS]}); lv = [LCOLS]; }
    if (heads.length) await push(id, heads);
    S = getS();
    // Merge a copy, so an error halfway can't leave this device half updated.
    const copy = structuredClone({home: S.home, fy: S.fy, E: S.E, src: S.src, cat: S.cat, app: S.app, base: S.base}), plan = merge(copy, ev, lv, missing);
    Object.assign(S, copy, {sheet: id}); onMerge();
    const settle = (k, list) => { if (getS().sheet !== id) return; const base = getS().base[k]; list.forEach(p => p.twin ? 0 : p.del ? delete base[p.id] : base[p.id] = p.s); };
    const now = new Date(), stamp = [now.getFullYear(), now.getMonth() + 1, now.getDate()].map(x => String(x).padStart(2, '0')).join('-'), data = [];
    for (const [k, tab, cols] of [['L', 'Lists', LCOLS], ['E', 'Entries', COLS]]) for (const p of plan.put[k]) data.push({range: `'${tab}'!A${p.at}`, values: [p.del ? plan.head[k].map(h => h === 'Deleted' ? (k === 'E' && !p.twin ? stamp : 'Yes') : null) : cells(plan.head[k], p.o)]});
    if (data.length) { await push(id, data); settle('L', plan.put.L); settle('E', plan.put.E); }
    for (const [k, tab] of [['L', 'Lists'], ['E', 'Entries']]) if (plan.add[k].length) {
      await api(`${SHEETS}${id}/values/${encodeURIComponent(`'${tab}'!A1`)}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`, 'POST', {values: plan.add[k].map(p => cells(plan.head[k], p.o))});
      settle(k, plan.add[k]);
    }
    if (getS().sheet === id) { getS().last = Date.now(); getS().bad = plan.bad; } onMerge();
  }
  return {COLS, LCOLS, ALL, SPLIT, row, str, parse, merge, pending, deleted, run, signIn, signOut, signedIn, _token: t => token = t};
})();
if (typeof module !== 'undefined') module.exports = Sync;
