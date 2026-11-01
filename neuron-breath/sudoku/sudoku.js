/*GEN*/
const LEVELS = [
  { id: "mini",  name: "Mini",  hint: "4×4",  n: 4, br: 2, bc: 2, givens: 8 },
  { id: "midi",  name: "Midi",  hint: "6×6",  n: 6, br: 2, bc: 3, givens: 16 },
  { id: "easy",  name: "Easy",  hint: "9×9",  n: 9, br: 3, bc: 3, givens: 38 },
  { id: "hard",  name: "Hard",  hint: "9×9",  n: 9, br: 3, bc: 3, givens: 28 }
];

function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const t = a[i]; a[i] = a[j]; a[j] = t;
  }
  return a;
}

function Solver(n, br, bc) {
  const peers = [];
  for (let i = 0; i < n * n; i++) {
    const r = Math.floor(i / n), c = i % n, set = new Set();
    for (let k = 0; k < n; k++) { set.add(r * n + k); set.add(k * n + c); }
    const r0 = r - (r % br), c0 = c - (c % bc);
    for (let y = 0; y < br; y++) for (let x = 0; x < bc; x++) set.add((r0 + y) * n + c0 + x);
    set.delete(i);
    peers.push(Array.from(set));
  }
  function cands(g, i) {
    const used = new Array(n + 1).fill(false);
    const p = peers[i];
    for (let k = 0; k < p.length; k++) used[g[p[k]]] = true;
    const out = [];
    for (let v = 1; v <= n; v++) if (!used[v]) out.push(v);
    return out;
  }
  function pick(g) {
    let best = -1, bestC = null;
    for (let i = 0; i < g.length; i++) {
      if (g[i]) continue;
      const c = cands(g, i);
      if (best < 0 || c.length < bestC.length) { best = i; bestC = c; if (c.length <= 1) break; }
    }
    return { i: best, c: bestC };
  }
  function count(g, limit) {
    const { i, c } = pick(g);
    if (i < 0) return 1;
    let total = 0;
    for (let k = 0; k < c.length; k++) {
      g[i] = c[k];
      total += count(g, limit - total);
      g[i] = 0;
      if (total >= limit) break;
    }
    return total;
  }
  function fill(g) {
    const { i, c } = pick(g);
    if (i < 0) return true;
    shuffle(c);
    for (let k = 0; k < c.length; k++) {
      g[i] = c[k];
      if (fill(g)) return true;
    }
    g[i] = 0;
    return false;
  }
  return { count, fill, peers };
}

function generate(L) {
  const S = Solver(L.n, L.br, L.bc);
  const sol = new Array(L.n * L.n).fill(0);
  S.fill(sol);
  const puz = sol.slice();
  const order = shuffle(puz.map((_, i) => i));
  let left = puz.length;
  for (let k = 0; k < order.length && left > L.givens; k++) {
    const i = order[k], keep = puz[i];
    puz[i] = 0;
    if (S.count(puz.slice(), 2) !== 1) puz[i] = keep; else left--;
  }
  return { puz, sol };
}
/*END*/

(function () {
  const $ = (id) => document.getElementById(id);
  const tabsEl = $("tabs"), boardEl = $("board"), padEl = $("pad"), msgEl = $("msg"), notesBtn = $("notes");

  let li = 2;
  let L, S, game;
  const T = {};

  function load(index) {
    li = index;
    L = LEVELS[li];
    S = Solver(L.n, L.br, L.bc);
    const g = generate(L);
    game = {
      given: g.puz.map((v) => v !== 0),
      vals: g.puz.slice(),
      sol: g.sol,
      notes: g.puz.map(() => new Set()),
      sel: g.puz.findIndex((v) => v === 0),
      notesMode: false,
      wrong: new Set(),
      solved: false,
      t0: 0,
      time: 0,
      msg: ""
    };
    notesBtn.setAttribute("aria-pressed", "false");
    render();
  }

  function fmtTime(ms) {
    const s = Math.max(1, Math.round(ms / 1000));
    return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
  }
  function conflicts(i) {
    const v = game.vals[i];
    if (!v) return false;
    return S.peers[i].some((p) => game.vals[p] === v);
  }
  function checkSolved() {
    if (game.vals.every((v, i) => v === game.sol[i])) {
      game.solved = true;
      game.wrong.clear();
      game.time = Date.now() - (game.t0 || Date.now());
    }
  }
  function startClock() { if (!game.t0) game.t0 = Date.now(); }

  function enter(v) {
    if (game.solved || game.sel < 0) return;
    const i = game.sel;
    if (game.given[i]) return;
    startClock();
    game.msg = "";
    game.wrong.delete(i);
    if (game.notesMode) {
      if (game.vals[i]) { render(); return; }
      const s = game.notes[i];
      if (s.has(v)) s.delete(v); else s.add(v);
    } else {
      game.vals[i] = game.vals[i] === v ? 0 : v;
      game.notes[i].clear();
      if (game.vals[i]) {
        S.peers[i].forEach((p) => game.notes[p].delete(v));
      }
      checkSolved();
    }
    render();
  }
  function erase() {
    if (game.solved || game.sel < 0 || game.given[game.sel]) return;
    game.vals[game.sel] = 0;
    game.notes[game.sel].clear();
    game.wrong.delete(game.sel);
    game.msg = "";
    render();
  }
  function hint() {
    if (game.solved) return;
    let i = game.sel;
    if (i < 0 || game.given[i] || game.vals[i] === game.sol[i]) {
      i = game.vals.findIndex((v, k) => v !== game.sol[k]);
    }
    if (i < 0) return;
    startClock();
    game.sel = i;
    game.vals[i] = game.sol[i];
    game.notes[i].clear();
    game.wrong.delete(i);
    S.peers[i].forEach((p) => game.notes[p].delete(game.sol[i]));
    game.msg = "";
    checkSolved();
    render();
  }
  function check() {
    game.wrong.clear();
    let filled = 0;
    game.vals.forEach((v, i) => {
      if (v && !game.given[i]) { filled++; if (v !== game.sol[i]) game.wrong.add(i); }
    });
    if (!filled) game.msg = "Nothing to check yet. Fill in a few squares first.";
    else if (!game.wrong.size) game.msg = "Everything you have placed so far is right.";
    else game.msg = game.wrong.size + (game.wrong.size === 1 ? " number is" : " numbers are") + " wrong. They are marked in red.";
    render();
  }
  function move(dr, dc) {
    if (game.sel < 0) { game.sel = 0; render(); return; }
    const r = Math.floor(game.sel / L.n), c = game.sel % L.n;
    const nr = Math.min(L.n - 1, Math.max(0, r + dr)), nc = Math.min(L.n - 1, Math.max(0, c + dc));
    game.sel = nr * L.n + nc;
    render();
  }

  function render() {
    tabsEl.innerHTML = LEVELS.map((x, i) =>
      '<button class="tab" type="button" data-l="' + i + '" aria-pressed="' + (i === li) + '">' + x.name + "<small>" + x.hint + "</small></button>").join("");

    const selVal = game.sel >= 0 ? game.vals[game.sel] : 0;
    const peerSet = new Set(game.sel >= 0 ? S.peers[game.sel] : []);
    let html = '<div class="grid ' + (L.n === 4 ? "mini " : L.n === 6 ? "midi " : "") + (game.solved ? "done" : "") +
      '" style="--n:' + L.n + ';--bc:' + L.bc + '" role="grid" aria-label="Sudoku grid">';
    for (let i = 0; i < L.n * L.n; i++) {
      const r = Math.floor(i / L.n), c = i % L.n;
      const cls = ["cell"];
      if ((c + 1) % L.bc === 0 && c < L.n - 1) cls.push("rb");
      if ((r + 1) % L.br === 0 && r < L.n - 1) cls.push("bb");
      if (c === L.n - 1) cls.push("edge-r");
      if (r === L.n - 1) cls.push("edge-b");
      if (game.given[i]) cls.push("given");
      if (i === game.sel) cls.push("sel");
      else if (selVal && game.vals[i] === selVal) cls.push("same");
      else if (peerSet.has(i)) cls.push("peer");
      if (!game.solved && conflicts(i) && !game.given[i]) cls.push("bad");
      if (game.wrong.has(i)) cls.push("wrongmark");
      let inner = "";
      if (game.vals[i]) inner = game.vals[i];
      else if (game.notes[i].size) {
        let nn = "";
        for (let v = 1; v <= L.n; v++) nn += "<span>" + (game.notes[i].has(v) ? v : "") + "</span>";
        inner = '<span class="notes">' + nn + "</span>";
      }
      const label = "Row " + (r + 1) + " column " + (c + 1) + (game.vals[i] ? ", " + game.vals[i] : ", empty");
      html += '<button class="' + cls.join(" ") + '" type="button" role="gridcell" data-i="' + i + '" aria-label="' + label + '">' + inner + "</button>";
    }
    boardEl.innerHTML = html + "</div>";

    const counts = new Array(L.n + 1).fill(0);
    game.vals.forEach((v) => { counts[v]++; });
    let pad = "";
    for (let v = 1; v <= L.n; v++) {
      pad += '<button class="key' + (counts[v] >= L.n ? " full" : "") + '" type="button" data-v="' + v + '">' + v + "</button>";
    }
    padEl.style.setProperty("--padcols", L.n === 9 ? 9 : L.n);
    padEl.innerHTML = pad;

    if (game.solved) {
      msgEl.innerHTML = "<strong>Solved in " + fmtTime(game.time) + ".</strong> Nice reset. Try another, or head back to what you were doing.";
    } else {
      msgEl.textContent = game.msg;
    }
  }

  tabsEl.addEventListener("click", (e) => {
    const b = e.target.closest(".tab");
    if (b) load(+b.dataset.l);
  });
  boardEl.addEventListener("click", (e) => {
    const b = e.target.closest(".cell");
    if (!b) return;
    game.sel = +b.dataset.i;
    render();
  });
  padEl.addEventListener("click", (e) => {
    const b = e.target.closest(".key");
    if (b) enter(+b.dataset.v);
  });
  notesBtn.addEventListener("click", () => {
    game.notesMode = !game.notesMode;
    notesBtn.setAttribute("aria-pressed", String(game.notesMode));
  });
  $("erase").addEventListener("click", erase);
  $("hint").addEventListener("click", hint);
  $("check").addEventListener("click", check);
  $("fresh").addEventListener("click", () => load(li));

  document.addEventListener("keydown", (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key;
    if (/^[1-9]$/.test(k) && +k <= L.n) { e.preventDefault(); enter(+k); return; }
    if (k === "Backspace" || k === "Delete" || k === "0") { e.preventDefault(); erase(); return; }
    if (k === "n" || k === "N") { notesBtn.click(); return; }
    if (k === "Escape" && window.parent !== window) { window.parent.postMessage({ nbr: "close" }, "*"); return; }
    if (k === "ArrowLeft") { e.preventDefault(); move(0, -1); }
    else if (k === "ArrowRight") { e.preventDefault(); move(0, 1); }
    else if (k === "ArrowUp") { e.preventDefault(); move(-1, 0); }
    else if (k === "ArrowDown") { e.preventDefault(); move(1, 0); }
  });

  load(li);
})();
