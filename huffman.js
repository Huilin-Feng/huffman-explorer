// Huffman coding core: build, encode, decode, statistics.
// Used by index.html in the browser and by test.js in Node.
(function (root) {
  'use strict';

  // Min-heap with a custom "less" comparison: O(log n) push and pop.
  class Heap {
    constructor(less) { this.a = []; this.less = less; }
    get size() { return this.a.length; }
    push(x) {
      const a = this.a; a.push(x);
      let i = a.length - 1;
      while (i > 0) {
        const p = (i - 1) >> 1;
        if (!this.less(a[i], a[p])) break;
        [a[i], a[p]] = [a[p], a[i]]; i = p;
      }
    }
    pop() {
      const a = this.a, top = a[0], last = a.pop();
      if (a.length) {
        a[0] = last;
        let i = 0;
        for (;;) {
          const l = 2 * i + 1, r = l + 1;
          let m = i;
          if (l < a.length && this.less(a[l], a[m])) m = l;
          if (r < a.length && this.less(a[r], a[m])) m = r;
          if (m === i) break;
          [a[i], a[m]] = [a[m], a[i]]; i = m;
        }
      }
      return top;
    }
  }

  function frequencies(text) {
    const f = new Map();
    for (const ch of text) f.set(ch, (f.get(ch) || 0) + 1); // iterates code points, so 中 is one symbol
    return f;
  }

  // Greedy construction (CLRS 16.3): repeatedly merge the two lightest trees.
  // Ties break by creation order; tieReverse flips that, to check the cost does not depend on ties.
  function build(text, tieReverse) {
    const freq = frequencies(text);
    const syms = [...freq.keys()].sort((a, b) => a.codePointAt(0) - b.codePointAt(0));
    if (!syms.length) return null;
    let id = 0;
    const less = (x, y) => x.w !== y.w ? x.w < y.w : (tieReverse ? x.id > y.id : x.id < y.id);
    const heap = new Heap(less);
    for (const s of syms) heap.push({ sym: s, w: freq.get(s), id: id++ });
    while (heap.size > 1) {
      const x = heap.pop(), y = heap.pop();
      heap.push({ w: x.w + y.w, left: x, right: y, id: id++ });
    }
    const tree = heap.pop();
    const codes = new Map();
    if (tree.sym !== undefined) {
      codes.set(tree.sym, '0'); // one symbol: a 1-bit code by convention (a 0-bit code could not be counted)
    } else {
      const walk = (n, p) => {
        if (n.sym !== undefined) { codes.set(n.sym, p); return; }
        walk(n.left, p + '0'); walk(n.right, p + '1');
      };
      walk(tree, '');
    }
    return { tree, codes, freq, syms };
  }

  function encode(text, codes) {
    const out = [];
    for (const ch of text) out.push(codes.get(ch));
    return out.join('');
  }

  function decode(bits, tree) {
    if (tree.sym !== undefined) {
      const bad = bits.search(/[^0]/);
      if (bad >= 0) throw new Error(`Bit ${bad + 1} is "${bits[bad]}", but the only code is 0`);
      return tree.sym.repeat(bits.length);
    }
    let out = '', n = tree;
    for (let i = 0; i < bits.length; i++) {
      const b = bits[i];
      if (b !== '0' && b !== '1') throw new Error(`Character ${i + 1} is "${b}", not 0 or 1`);
      n = b === '0' ? n.left : n.right;
      if (n.sym !== undefined) { out += n.sym; n = tree; }
    }
    if (n !== tree) { const e = new Error('The last bits stop in the middle of a code word'); e.partial = out; throw e; }
    return out;
  }

  function stats(text, model) {
    const n = [...text].length, k = model.syms.length;
    let huff = 0, H = 0, kraft = 0, maxLen = 0;
    for (const s of model.syms) {
      const c = model.freq.get(s), len = model.codes.get(s).length, p = c / n;
      huff += c * len; H -= p * Math.log2(p); kraft += 2 ** -len; maxLen = Math.max(maxLen, len);
    }
    const enc = new TextEncoder();
    const utf8 = enc.encode(text).length * 8;
    let symBits = 0;
    for (const s of model.syms) symBits += enc.encode(s).length * 8;
    const fixedLen = Math.max(1, Math.ceil(Math.log2(k)));
    return {
      n, k, huff, utf8, H, kraft, maxLen, fixedLen,
      fixed: n * fixedLen,
      L: huff / n,
      // Tree sent ahead of the message, in pre-order: 1 bit per node (2k-1 nodes) + each leaf's UTF-8 bytes.
      header: (2 * k - 1) + symBits,
    };
  }

  function seeded(seed) { let s = seed; return () => (s = s * 16807 % 2147483647) / 2147483647; }
  const rep = (pairs) => pairs.map(([ch, c]) => ch.repeat(c)).join('');
  const alphabet64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const rnd = seeded(5800);
  const randomText = Array.from({ length: 256 }, () => alphabet64[Math.floor(rnd() * 64)]).join('');

  // Test inputs. Each one is chosen to show a different behaviour.
  const presets = [
    { id: 'english', name: 'English sentence', text: 'Huffman coding gives frequent letters short codes and rare letters long codes, so ordinary English text shrinks well below eight bits per letter.',
      predict: 'About 40% smaller than ASCII, since letters like e, t and space dominate.' },
    { id: 'banana', name: 'banana', text: 'banana',
      predict: 'a is half the letters, so it gets a 1-bit code: about 25% fewer bits than a fixed 2-bit code.' },
    { id: 'miss', name: 'mississippi', text: 'mississippi',
      predict: 's and i are common, but 4 letters already fit in 2 bits, so the gain over fixed codes is small.' },
    { id: 'hello', name: 'hello world', text: 'hello world',
      predict: '8 different symbols in 11 characters: little skew, so close to fixed 3-bit codes, and the tree costs more than it saves.' },
    { id: 'clrs', name: 'CLRS 16.3 example', text: rep([['a', 45], ['b', 13], ['c', 12], ['d', 16], ['e', 9], ['f', 5]]),
      predict: 'Exactly 224 bits, the textbook answer; fixed 3-bit codes need 300.' },
    { id: 'uniform', name: 'Uniform, 8 symbols', text: 'abcdefgh'.repeat(8),
      predict: 'Every code is 3 bits: Huffman ties a plain fixed-length code.' },
    { id: 'fib', name: 'Fibonacci counts', text: rep([['a', 1], ['b', 1], ['c', 2], ['d', 3], ['e', 5], ['f', 8], ['g', 13], ['h', 21]]),
      predict: 'The tree becomes a chain: the rarest codes are 7 bits long, the most k-1.' },
    { id: 'single', name: 'One symbol only', text: 'a'.repeat(24),
      predict: 'Edge case: the tree is one leaf, so we must give it a 1-bit code by hand.' },
    { id: 'random', name: 'Random, 64 symbols', text: randomText,
      predict: 'About 6 bits per symbol: no symbol is common, so the saving comes only from the small alphabet.' },
    { id: 'tiny', name: 'Very short text', text: 'hi!',
      predict: 'Message shrinks, but sending the tree costs more than it saves.' },
    { id: 'chinese', name: 'Chinese, UTF-8', text: '哈夫曼编码让常见的字用短码，少见的字用长码。常见的字越多，码越短，压缩越明显。',
      predict: 'Large saving: UTF-8 spends 24 bits per character, Huffman about 4 to 5.' },
  ];

  const api = { Heap, frequencies, build, encode, decode, stats, presets, seeded };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Huff = api;
})(this);
