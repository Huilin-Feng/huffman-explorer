# Huffman Compression Explorer

CS5800 Algorithms, final project, Part 4.

An interactive page that builds a Huffman code for any text, encodes and decodes it, and compares the result with fixed-length codes, the entropy limit, and the cost of sending the tree. It contains a four-step seminar demo, an experiment on 11 test inputs, and checks that run in the browser.

- `index.html`: the page
- `huffman.js`: Huffman core (min-heap, greedy build, encode, decode, statistics)
- `test.js`: correctness tests, run with `node test.js`

Reference: Cormen, Leiserson, Rivest, Stein, *Introduction to Algorithms*, 3rd ed., Section 16.3.
