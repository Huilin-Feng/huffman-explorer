// Run with: node test.js   — checks the Huffman core against hand-worked facts and random inputs.
const H = require('./huffman.js');
let fails = 0;
const ok = (cond, msg) => { if (!cond) { fails++; console.log('FAIL', msg); } };

// 1. Textbook example (CLRS Figure 16.5): total cost 224 bits, code lengths 1,3,3,3,4,4.
const clrs = H.presets.find(p => p.id === 'clrs').text;
const m = H.build(clrs), s = H.stats(clrs, m);
ok(s.huff === 224, `CLRS cost ${s.huff} != 224`);
const lens = { a: 1, b: 3, c: 3, d: 3, e: 4, f: 4 };
for (const [c, l] of Object.entries(lens)) ok(m.codes.get(c).length === l, `CLRS len ${c}`);

// 2. Every preset and 500 random strings: round trip, prefix-free, Kraft = 1, entropy bound, tie-break invariance.
const rnd = H.seeded(42);
const inputs = H.presets.map(p => p.text);
for (let t = 0; t < 500; t++) {
  const k = 1 + Math.floor(rnd() * 30), n = 1 + Math.floor(rnd() * 300);
  const skew = rnd() * 3;
  inputs.push(Array.from({ length: n }, () => String.fromCharCode(33 + Math.floor(k * rnd() ** (1 + skew)))).join(''));
}
for (const text of inputs) {
  const mod = H.build(text), st = H.stats(text, mod);
  const bits = H.encode(text, mod.codes);
  ok(H.decode(bits, mod.tree) === text, 'round trip ' + JSON.stringify(text.slice(0, 20)));
  ok(bits.length === st.huff, 'bit count');
  const cw = [...mod.codes.values()];
  ok(cw.every(a => cw.every(b => a === b || !b.startsWith(a))), 'prefix-free');
  if (st.k > 1) {
    ok(Math.abs(st.kraft - 1) < 1e-9, 'kraft');
    ok(st.H <= st.L + 1e-9 && st.L < st.H + 1, `entropy bound H=${st.H} L=${st.L}`);
  }
  ok(st.huff <= st.fixed, 'never worse than fixed-length');
  ok(H.stats(text, H.build(text, true)).huff === st.huff, 'cost independent of tie-break');
}

// 3. Brute-force optimality on small alphabets: no prefix code beats Huffman.
// Enumerate all full binary trees over k<=6 leaves via all merge orders.
function bestCost(ws) {
  if (ws.length === 1) return 0;
  let best = Infinity;
  for (let i = 0; i < ws.length; i++) for (let j = i + 1; j < ws.length; j++) {
    const rest = ws.filter((_, x) => x !== i && x !== j);
    best = Math.min(best, ws[i] + ws[j] + bestCost([...rest, ws[i] + ws[j]]));
  }
  return best;
}
for (let t = 0; t < 60; t++) {
  const k = 2 + Math.floor(rnd() * 5);
  const text = Array.from({ length: k }, (_, i) => String.fromCharCode(97 + i).repeat(1 + Math.floor(rnd() * 20))).join('');
  const mod = H.build(text);
  const ws = mod.syms.map(x => mod.freq.get(x));
  ok(H.stats(text, mod).huff === bestCost(ws), 'brute-force optimal ' + ws);
}

// 4. Decoder rejects bad input.
const eng = H.build('abc');
let threw = false; try { H.decode('012', eng.tree); } catch (e) { threw = true; } ok(threw, 'rejects non-bits');
threw = false; try { H.decode('1', eng.tree); } catch (e) { threw = true; } ok(threw, 'rejects cut-off code');

// Print the experiment table used on the page.
for (const p of H.presets) {
  const mm = H.build(p.text), ss = H.stats(p.text, mm);
  console.log(p.id.padEnd(8), 'n', ss.n, 'k', ss.k, 'huff', ss.huff, 'utf8', ss.utf8, 'fixed', ss.fixed,
    'hdr', ss.header, 'L', ss.L.toFixed(3), 'H', ss.H.toFixed(3), 'max', ss.maxLen,
    'save', (100 * (1 - ss.huff / ss.utf8)).toFixed(1) + '%', 'w/hdr', (100 * (1 - (ss.huff + ss.header) / ss.utf8)).toFixed(1) + '%');
}
console.log(fails ? `${fails} FAILED` : `all checks passed (${inputs.length} inputs)`);
process.exit(fails ? 1 : 0);
