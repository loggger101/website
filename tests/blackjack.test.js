/* tests/blackjack.test.js — tests for the Python→JS port in js/blackjack.js.
   Covers the card model (deck, shuffle, and Aces switching from 11 to 1) and
   the game itself: each way a round can end, insurance, doubling down, and
   the bets the table refuses, played through the real buttons. Also that the
   game says what blackjack.py says.

   Run with: `node --test tests/*.test.js`
   No npm install needed — this uses Node's built-in test runner. */

"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const { makeDeck, shuffle, handTotal, fmtHand } = require("../js/blackjack.js");

// ---------------------------------------------------------------
// Test helpers
// ---------------------------------------------------------------
function card(rank, value, suit) {
  return { rank, value, name: rank + " of " + (suit || "Spades") };
}

// ---------------------------------------------------------------
// Deck composition
// ---------------------------------------------------------------
test("makeDeck: returns a 52-card shoe", () => {
  const deck = makeDeck();
  assert.equal(deck.length, 52);
});

test("makeDeck: every card name is unique", () => {
  const deck = makeDeck();
  const names = new Set(deck.map((c) => c.name));
  assert.equal(names.size, 52);
});

test("makeDeck: 4 of each rank, 13 of each suit", () => {
  const deck = makeDeck();
  const byRank = {};
  const bySuit = {};
  for (const c of deck) {
    byRank[c.rank] = (byRank[c.rank] || 0) + 1;
    const suit = c.name.split(" of ")[1];
    bySuit[suit] = (bySuit[suit] || 0) + 1;
  }
  for (const r of ["2", "3", "4", "5", "6", "7", "8", "9", "10", "Jack", "Queen", "King", "Ace"]) {
    assert.equal(byRank[r], 4, `rank ${r} should appear 4 times`);
  }
  for (const s of ["Spades", "Clubs", "Hearts", "Diamonds"]) {
    assert.equal(bySuit[s], 13, `suit ${s} should appear 13 times`);
  }
});

test("makeDeck: face cards are worth 10, Ace defaults to 11", () => {
  const deck = makeDeck();
  for (const c of deck) {
    if (["Jack", "Queen", "King"].includes(c.rank)) assert.equal(c.value, 10);
    if (c.rank === "Ace") assert.equal(c.value, 11);
  }
});

test("makeDeck: number cards are worth their number", () => {
  const numbered = makeDeck().filter((c) => /^\d+$/.test(c.rank));
  assert.equal(numbered.length, 36);
  for (const c of numbered) assert.equal(c.value, Number(c.rank), c.name);
});

// ---------------------------------------------------------------
// Shuffle invariants
// ---------------------------------------------------------------
test("shuffle: preserves length and exact card set", () => {
  const deck = makeDeck();
  const shuffled = shuffle(deck);
  assert.equal(shuffled.length, deck.length);

  const a = deck.map((c) => c.name).sort();
  const b = shuffled.map((c) => c.name).sort();
  assert.deepEqual(b, a);
});

test("shuffle: any card can land in any place", (t) => {
  // Asking for one exact order and getting it means no swap is out of reach.
  const wanted = makeDeck()
    .map((c) => c.name)
    .sort();
  const random = rigShuffle(wanted);
  t.mock.method(Math, "random", () => random.shift());
  const dealt = shuffle(makeDeck()).map((c) => c.name);
  assert.deepEqual(dealt.reverse(), wanted);
  assert.equal(random.length, 0, "51 swaps for 52 cards");
});

test("shuffle: does not mutate the input deck", () => {
  const deck = makeDeck();
  const beforeFirst = deck[0].name;
  shuffle(deck);
  assert.equal(deck[0].name, beforeFirst, "input deck should be untouched");
});

// ---------------------------------------------------------------
// Hand value — the bug-prone part
// ---------------------------------------------------------------
test("handTotal: empty hand is 0", () => {
  assert.equal(handTotal([]), 0);
});

test("handTotal: simple non-Ace hand sums normally", () => {
  assert.equal(handTotal([card("5", 5), card("9", 9)]), 14);
});

test("handTotal: Ace counts as 11 when it fits", () => {
  assert.equal(handTotal([card("Ace", 11), card("5", 5)]), 16);
});

test("handTotal: natural blackjack = Ace + ten-value card = 21", () => {
  assert.equal(handTotal([card("Ace", 11), card("King", 10)]), 21);
  assert.equal(handTotal([card("Ace", 11), card("Jack", 10)]), 21);
  assert.equal(handTotal([card("Ace", 11), card("10", 10)]), 21);
});

test("handTotal: Ace drops to 1 to avoid a bust", () => {
  // 11 + 5 + 10 = 26 → Ace softens to 1 → 16
  assert.equal(handTotal([card("Ace", 11), card("5", 5), card("10", 10)]), 16);
});

test("handTotal: two Aces = 12 (one soft, one hard)", () => {
  assert.equal(handTotal([card("Ace", 11), card("Ace", 11)]), 12);
});

test("handTotal: three Aces = 13", () => {
  assert.equal(handTotal([card("Ace", 11), card("Ace", 11), card("Ace", 11)]), 13);
});

test("handTotal: only enough Aces drop to soften the hand", () => {
  // A + A + 9 = 11+11+9=31 → drop one ace → 21 (final).
  assert.equal(handTotal([card("Ace", 11), card("Ace", 11), card("9", 9)]), 21);
});

test("handTotal: every Ace drops when that is what it takes", () => {
  const ace = card("Ace", 11);
  assert.equal(handTotal([ace, ace, ace, ace, card("10", 10)]), 14);
});

test("handTotal: unavoidable bust stays busted", () => {
  // 10 + 10 + 5 = 25, no Aces to soften.
  assert.equal(handTotal([card("10", 10), card("10", 10), card("5", 5)]), 25);
  // An Ace softens only once: 11 + 10 + 10 + 5 = 36 → 26.
  assert.equal(handTotal([card("Ace", 11), card("10", 10), card("10", 10), card("5", 5)]), 26);
});

// ---------------------------------------------------------------
// fmtHand — used in the on-page log strings
// ---------------------------------------------------------------
test("fmtHand: formats a hand as a Python-style list literal", () => {
  const h = [card("Ace", 11, "Spades"), card("King", 10, "Hearts")];
  assert.equal(fmtHand(h), "['Ace of Spades', 'King of Hearts']");
});

test("fmtHand: empty hand renders as []", () => {
  assert.equal(fmtHand([]), "[]");
});

// ---------------------------------------------------------------
// Whole rounds, played through the real buttons on a rigged deck
// ---------------------------------------------------------------

/* Just enough DOM for blackjack.js to run: it only ever creates elements,
   appends them, sets text, listens for clicks and moves focus. */
function fakeElement() {
  return {
    children: [],
    listeners: {},
    attributes: {},
    set innerHTML(_) {
      this.children = [];
    },
    appendChild(child) {
      this.children.push(child);
      return child;
    },
    setAttribute(name, value) {
      this.attributes[name] = value;
    },
    addEventListener(type, fn) {
      this.listeners[type] = fn;
    },
    focus() {
      fakeElement.focused = this;
    },
  };
}

/* Math.random values that make shuffle() leave `draws` on top of the deck, in
   the order they are dealt: two to the dealer, two to the player, then hits. */
function rigShuffle(draws) {
  const names = makeDeck().map((c) => c.name);
  const values = [];
  for (let i = names.length - 1; i > 0; i--) {
    const want = draws[names.length - 1 - i];
    const j = want ? names.indexOf(want) : i;
    values.push((j + 0.5) / (i + 1));
    [names[i], names[j]] = [names[j], names[i]];
  }
  return values;
}

/* A dealt hand in shorthand: "10 7 / Ace King / 5" is the dealer's two cards,
   the player's two, then the draws. Suits are filled in as cards repeat. */
function deal(hands) {
  const suits = ["Spades", "Clubs", "Hearts", "Diamonds"];
  const used = {};
  return hands
    .split(/[ /]+/)
    .map((rank) => `${rank} of ${suits[(used[rank] = (used[rank] ?? -1) + 1)]}`);
}

/* Opens the game with Math.random returning `random` in order. */
function openTable(random) {
  const [log, controls, status] = [fakeElement(), fakeElement(), fakeElement()];
  const parts = { ".bj-log": log, ".bj-controls": controls, ".bj-status": status };
  fakeElement.focused = null;
  const rigged = Object.create(Math);
  rigged.random = () => (random.length ? random.shift() : 0.5);
  const watching = [];
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, "..", "js", "blackjack.js"), "utf8"), {
    Math: rigged,
    MutationObserver: class {
      constructor(changed) {
        this.observe = (box, what) => watching.push({ changed, box, what });
      }
    },
    document: {
      getElementById: () => ({ querySelector: (sel) => parts[sel] }),
      createElement: fakeElement,
    },
  });
  // Whatever a test is about, no line may show a sum that went wrong.
  const checkLog = () => {
    const said = log.children.map((line) => line.textContent ?? "").join("\n"); // "": a divider
    assert.doesNotMatch(said, /NaN|undefined|null/);
  };
  return {
    press(label) {
      controls.children.find((b) => b.textContent === label).listeners.click();
      checkLog();
    },
    bet(amount) {
      const form = controls.children[0];
      form.children[0].value = String(amount);
      let stayed = false;
      form.listeners.submit({ preventDefault: () => (stayed = true) });
      assert.ok(stayed, "the browser would load the page again, and the game with it");
      checkLog();
    },
    log,
    controls,
    watching,
    get lines() {
      return log.children.map((c) => c.textContent);
    },
    // Every line a visitor reads, in order, with --- for the rule between parts.
    get transcript() {
      const show = { "bj-line": (el) => el.textContent, "bj-divider": () => "---" };
      return log.children.map((el) => show[el.className](el)).join("\n");
    },
    get buttons() {
      return controls.children.map((b) => b.textContent);
    },
    get status() {
      return status.textContent;
    },
    get balance() {
      return Number(/Balance: \$(-?[\d.]+)/.exec(status.textContent)[1]);
    },
  };
}

function playRound({ draws, bet = 100, moves }) {
  const table = openTable(rigShuffle(draws));
  table.press("Yes");
  table.bet(bet);
  moves.forEach(table.press);
  return table;
}

test("round: the dealer still draws after the player busts, and a double bust is a push", () => {
  // As blackjack.py plays it. Ending the round at the player's bust took the
  // bet in about 1 game in 20 where the original returns it.
  const { lines, balance } = playRound({
    draws: deal("10 6 / 10 6 / King Queen"), // 26 each
    moves: ["No", "Hit"],
  });
  assert.ok(lines.includes("Bust!") && lines.includes("Dealer Busts!"));
  assert.ok(lines.includes("Push!"), lines.join("\n"));
  assert.equal(balance, 1000);
});

// dealer's cards / player's cards / draws. "No" declines to double down.
const ROUNDS = [
  ["higher total wins the bet", "10 8 / 10 9", ["No", "Stand"], 1100, "Player Wins!"],
  ["lower total loses it", "10 9 / 10 8", ["No", "Stand"], 900, "Dealer Wins!"],
  ["equal totals return it", "10 9 / King 9", ["No", "Stand"], 1000, "Push!"],
  ["a natural pays 3 to 2", "10 9 / Ace King", ["No", "Stand"], 1150, "natural blackjack!"],
  [
    "21 from three cards pays evens",
    "10 9 / 5 6 / King",
    ["No", "Hit", "Stand"],
    1100,
    "Player Wins!",
  ],
  ["the dealer draws on 16", "10 6 / 10 King / 5", ["No", "Stand"], 900, "Dealer Wins!"],
  ["the dealer stands on 17", "10 7 / 10 8 / 4", ["No", "Stand"], 1100, "Dealer stands"],
  ["a dealer bust pays the player", "10 6 / 10 2 / King", ["No", "Stand"], 1100, "Dealer Busts!"],
  ["22 is a bust for the player", "10 9 / 10 6 / 6", ["No", "Hit"], 900, "Bust!"],
  ["22 is a bust for the dealer", "10 6 / 10 2 / 6", ["No", "Stand"], 1100, "Dealer Busts!"],
  [
    "22 is a bust for the dealer after a hit",
    "10 6 / 5 6 / 2 6",
    ["No", "Hit"],
    1100,
    "Dealer Busts!",
  ],
  ["a player bust loses", "10 9 / 10 6 / King", ["No", "Hit"], 900, "Bust!"],
  [
    "the dealer draws on 16 after a hit",
    "10 6 / 5 6 / 9 5",
    ["No", "Hit", "Stand"],
    900,
    "Dealer Hits",
  ],
  [
    "the dealer stands on 17 after a hit",
    "10 7 / 5 6 / 9 4",
    ["No", "Hit", "Stand"],
    1100,
    "Dealer stands",
  ],
  [
    "a dealer bust after a hit ends the round",
    "10 6 / 5 6 / 2 King",
    ["No", "Hit"],
    1100,
    "Dealer Busts!",
  ],
  ["doubling down wins double", "10 8 / 10 9", ["Yes", "Stand"], 1200, "Your new bet is $200"],
  ["doubling down loses double", "10 9 / 10 8", ["Yes", "Stand"], 800, "Your new bet is $200"],
  [
    "insurance costs half and covers the loss",
    "10 Ace / 10 9",
    ["Yes", "Stand"],
    950,
    "You have paid $50 for insurance.",
  ],
  [
    "insurance is spent when the player wins",
    "8 Ace / 10 King",
    ["Yes", "Stand"],
    1050,
    "Player Wins!",
  ],
  [
    "declining insurance risks the bet",
    "10 Ace / 10 9",
    ["No", "No", "Stand"],
    900,
    "Dealer Wins!",
  ],
];

for (const [name, hands, moves, balance, line] of ROUNDS) {
  test(`round: ${name}`, () => {
    const table = playRound({ draws: deal(hands), moves });
    assert.ok(table.lines.includes(line), table.lines.join("\n"));
    assert.equal(table.lines.includes("Dealer Busts!"), line === "Dealer Busts!");
    assert.equal(table.balance, balance);
    assert.ok(table.lines.includes(`Your current balance is: $${balance}`));
    assert.deepEqual(table.buttons, ["Yes", "No"], "the round should be over");
  });
}

test("round: the log gives both hands, both scores and the winnings", () => {
  const { lines } = playRound({ draws: deal("10 8 / 10 9"), moves: ["No", "Stand"] });
  for (const line of [
    "Dealer's hand: ['8 of Spades'] And Unknown",
    "Your cards: ['10 of Clubs', '9 of Spades']",
    "Dealer's cards: ['10 of Spades', '8 of Spades']",
    "Your Score: 19",
    "Dealer's Score: 18",
    "You Won $100!!",
    "Your current balance is: $1100",
  ]) {
    assert.ok(lines.includes(line), `missing "${line}" in\n${lines.join("\n")}`);
  }
});

test("round: the log says what a natural pays and what a loss costs", () => {
  const natural = playRound({ draws: deal("10 9 / Ace King"), moves: ["No", "Stand"] });
  assert.ok(natural.lines.includes("You Won $150!!"));
  const loss = playRound({ draws: deal("10 9 / 10 8"), moves: ["No", "Stand"] });
  assert.ok(loss.lines.includes("You Lost $100, Better Luck Next Time Bud"));
});

test("round: insurance is half the bet, however large the bet", () => {
  const table = playRound({ draws: deal("10 Ace / 10 9"), bet: 1000, moves: ["Yes"] });
  assert.ok(table.lines.includes("You have paid $500 for insurance."), table.lines.join("\n"));
  assert.equal(table.balance, 500);
  assert.match(table.status, /Bet: \$1000$/);
});

test("round: doubling down is offered only when the balance covers it", () => {
  const draws = deal("10 8 / 10 9");
  assert.deepEqual(playRound({ draws, bet: 500, moves: [] }).buttons, ["Yes", "No"]);
  assert.deepEqual(playRound({ draws, bet: 501, moves: [] }).buttons, ["Hit", "Stand"]);
});

test("game: the balance carries into the next round, and running out ends it", () => {
  const table = openTable([...rigShuffle(deal("10 9 / 10 8")), ...rigShuffle(deal("10 9 / 10 8"))]);
  table.press("Yes");
  table.bet(100);
  ["No", "Stand", "Yes"].forEach(table.press);
  assert.equal(table.balance, 900);
  table.bet(900);
  table.press("Stand");
  assert.equal(table.balance, 0);
  assert.ok(table.lines.includes("You are out of money!"));
  assert.deepEqual(table.buttons, ["Start over"]);
  table.press("Start over");
  assert.equal(table.balance, 1000);
});

const lines = (text) => text.trim().replace(/^ +/gm, "");

// Both games below were played in blackjack.py with the same cards and answers,
// and it printed these lines, apart from the spelling and the rules between parts.
test("game: three rounds read as the original prints them", () => {
  const table = openTable([
    ...rigShuffle(deal("10 5 / 2 3 / 4 3 King")),
    ...rigShuffle(deal("5 Ace / 10 9 / 4")),
    ...rigShuffle(deal("10 Ace / 10 9")),
  ]);
  table.press("Yes");
  table.bet(100);
  ["No", "Hit", "Hit", "Stand", "Yes"].forEach(table.press);
  assert.equal(table.status, "Balance: $1100", "the last bet is over");
  table.bet(100);
  ["Yes", "Stand", "Yes"].forEach(table.press);
  table.bet(100);
  ["No", "Yes"].forEach(table.press);
  assert.match(table.status, /^Balance: \$1050 .* Bet: \$200$/);
  ["Stand", "No"].forEach(table.press);
  assert.equal(
    table.transcript,
    lines(`
      Welcome to the Casino!
      Would you like to play a game?
      Good Choice
      ---
      Our game shall begin!
      Your current balance is: $1000
      How much would you like to bet?
      Dealer's hand: ['5 of Spades'] And Unknown
      Player's hand: ['2 of Spades', '3 of Spades']
      Player's total: 5
      Would you like to double down?
      Your call
      Would you like to hit or stand?
      Player's hand: ['2 of Spades', '3 of Spades', '4 of Spades']
      Player's total: 9
      Dealer Hits
      Dealer's hand: ['5 of Spades', '3 of Clubs'] and Unknown
      Would you like to hit or stand?
      Player's hand: ['2 of Spades', '3 of Spades', '4 of Spades', 'King of Spades']
      Player's total: 19
      Dealer stands
      Dealer's hand: ['5 of Spades', '3 of Clubs'] and Unknown
      Would you like to hit or stand?
      Your call
      Dealer stands
      Dealer's hand: ['5 of Spades', '3 of Clubs'] and Unknown
      Player's hand: ['2 of Spades', '3 of Spades', '4 of Spades', 'King of Spades']
      Player's total: 19
      ---
      Your cards: ['2 of Spades', '3 of Spades', '4 of Spades', 'King of Spades']
      Dealer's cards: ['10 of Spades', '5 of Spades', '3 of Clubs']
      Your Score: 19
      Dealer's Score: 18
      Player Wins!
      You Won $100!!
      Your current balance is: $1100
      Would you like to play again?
      Good Choice
      ---
      Our game shall begin!
      Your current balance is: $1100
      How much would you like to bet?
      Dealer's hand: ['Ace of Spades'] And Unknown
      Player's hand: ['10 of Spades', '9 of Spades']
      Player's total: 19
      Dealer has an Ace!
      Would you like Insurance?
      You have paid $50 for insurance.
      Would you like to hit or stand?
      Your call
      Dealer's hand: ['Ace of Spades', '4 of Spades'] and Unknown
      ---
      Your cards: ['10 of Spades', '9 of Spades']
      Dealer's cards: ['5 of Spades', 'Ace of Spades', '4 of Spades']
      Your Score: 19
      Dealer's Score: 20
      Dealer Wins!
      But you have insurance so you don't have to worry about it
      Your current balance is: $1050
      Would you like to play again?
      Good Choice
      ---
      Our game shall begin!
      Your current balance is: $1050
      How much would you like to bet?
      Dealer's hand: ['Ace of Spades'] And Unknown
      Player's hand: ['10 of Clubs', '9 of Spades']
      Player's total: 19
      Dealer has an Ace!
      Would you like Insurance?
      You have chosen not to take insurance.
      Would you like to double down?
      Your new bet is $200
      Would you like to hit or stand?
      Your call
      Dealer stands
      Dealer's hand: ['Ace of Spades'] and Unknown
      Player's hand: ['10 of Clubs', '9 of Spades']
      Player's total: 19
      ---
      Your cards: ['10 of Clubs', '9 of Spades']
      Dealer's cards: ['10 of Spades', 'Ace of Spades']
      Your Score: 19
      Dealer's Score: 21
      Dealer Wins!
      You Lost $200, Better Luck Next Time Bud
      Your current balance is: $850
      Would you like to play again?
      Well goodbye for now.`),
  );
});

test("game: a thief's visit reads as the original prints it, and starting over wipes it", () => {
  const table = openTable([...rigShuffle([]), 0.49, ...rigShuffle([]), 0.51]);
  table.press("Yes");
  table.bet(-100);
  table.press("Yes");
  table.bet(-1100);
  assert.equal(
    table.transcript,
    lines(`
      Welcome to the Casino!
      Would you like to play a game?
      Good Choice
      ---
      Our game shall begin!
      Your current balance is: $1000
      How much would you like to bet?
      We've got a Thief!!!
      You've Escaped with Your Life and 100 bucks in cash.
      Your current balance is: $1100
      would you like to try again?
      ---
      Our game shall begin!
      Your current balance is: $1100
      How much would you like to bet?
      We've got a Thief!!!
      you've been shot and forced to pay a fine...
      Your current balance is: $0
      You are out of money!`),
  );
  table.press("Start over");
  assert.equal(table.transcript, "Welcome to the Casino!\nWould you like to play a game?");
  assert.equal(table.status, "Balance: $1000");
});

// Were it to carry over, every later loss would be free.
test("round: insurance covers the round it was bought for, and no other", () => {
  const table = openTable([
    ...rigShuffle(deal("10 Ace / 10 9")),
    ...rigShuffle(deal("10 9 / 10 8")),
  ]);
  table.press("Yes");
  table.bet(100);
  ["Yes", "Stand", "Yes"].forEach(table.press);
  assert.equal(table.balance, 950);
  table.bet(100);
  ["No", "Stand"].forEach(table.press);
  assert.equal(table.balance, 850);
});

test("bets: the box has a name for screen readers, a number pad, and a button", () => {
  const table = openTable([]);
  table.press("Yes");
  const [form] = table.controls.children;
  const [box, button] = form.children;
  assert.equal(box.attributes["aria-label"], "Bet amount");
  assert.equal(box.inputMode, "numeric");
  assert.equal(button.textContent, "Place bet");
});

test("game: saying no at the door starts it anyway, as in the original", () => {
  const table = openTable(rigShuffle(deal("10 8 / 10 9")));
  table.press("No");
  assert.ok(table.lines.includes("We Don't Need Your Permission"));
  table.bet(100);
  assert.deepEqual(table.buttons, ["Yes", "No"], "the round should have started");
});

test("game: saying no to another round ends it", () => {
  const table = playRound({ draws: deal("10 8 / 10 9"), moves: ["No", "Stand", "No"] });
  assert.equal(table.lines.at(-1), "Well goodbye for now.");
  assert.deepEqual(table.buttons, ["Start over"]);
  assert.equal(table.balance, 1100);
});

test("bets: the table refuses what the original refuses", () => {
  for (const [bet, reply] of [
    ["", "We don't gamble in variables bud"],
    ["ten", "We don't gamble in variables bud"],
    ["1.5", "We don't gamble in variables bud"],
    ["0", "No Spectators Allowed"],
    ["1001", "Real funny man aren't cha"],
  ]) {
    const table = playRound({ draws: [], bet, moves: [] });
    assert.equal(table.lines.at(-1), reply, `bet "${bet}"`);
    assert.deepEqual(table.buttons, ["Start over"], `bet "${bet}"`);
    assert.equal(table.balance, 1000, `bet "${bet}"`);
  }
  assert.deepEqual(playRound({ draws: deal("10 8 / 10 9"), bet: 1000, moves: [] }).buttons, [
    "Hit",
    "Stand",
  ]);
});

test("bets: a negative bet is a coin toss between stealing it and being fined", () => {
  const rob = (toss, bet) => {
    const table = openTable([...rigShuffle([]), toss]);
    table.press("Yes");
    table.bet(bet);
    return table;
  };
  assert.equal(rob(0.49, -100).balance, 1100);
  assert.equal(rob(0.51, -100).balance, 900);
  assert.deepEqual(rob(0.51, -100).buttons, ["Yes", "No"]);
  assert.deepEqual(rob(0.51, -1000).buttons, ["Start over"], "a fine can take everything");

  const again = rob(0.49, -100);
  again.press("Yes");
  again.bet(1100);
  assert.match(again.status, /Bet: \$1100$/, "what was stolen can be bet");

  const leaving = rob(0.49, -100);
  leaving.press("No");
  assert.equal(leaving.lines.at(-1), "Then go leech off of someone else you freeloader!");
  assert.deepEqual(leaving.buttons, ["Start over"]);
});

// A browser that translates the page rewrites each line after the game has added
// it, usually longer. On a phone that pushed "Dealer Wins!" out of sight.
test("the log stays at its newest line when a translator makes the lines longer", () => {
  const { log, watching } = openTable([]);
  assert.equal(watching.length, 1);
  const [{ changed, box, what }] = watching;
  assert.equal(box, log);
  // Chrome swaps the text for elements of its own, Firefox edits it in place.
  assert.deepEqual({ ...what }, { childList: true, characterData: true, subtree: true });
  log.scrollHeight = 500;
  changed();
  assert.equal(log.scrollTop, 500);
});

// Each press moves focus to the next button, so Enter held a moment too long
// pressed that one as well, and played on until the game was over.
test("a key held down presses one button, not every button after it", () => {
  const { controls } = openTable([]);
  const isStopped = (event) => {
    let stopped = false;
    controls.listeners.keydown?.({ ...event, preventDefault: () => (stopped = true) });
    return stopped;
  };
  assert.ok(isStopped({ key: "Enter", repeat: true }));
  assert.ok(!isStopped({ key: "Enter", repeat: false }), "Enter still has to work");
  assert.ok(!isStopped({ key: "0", repeat: true }), "a bet can have a row of zeros");
});

// Taking focus on load scrolled phones past the introduction. Later on, the
// button just pressed is gone, so focus has to land on its replacement.
test("focus: the game leaves it alone on load and moves it after a press", () => {
  const table = openTable(rigShuffle(deal("10 8 / 10 9")));
  assert.equal(fakeElement.focused, null);
  table.press("Yes");
  assert.equal(fakeElement.focused.placeholder, "Bet amount");
  table.bet(100);
  assert.equal(fakeElement.focused.textContent, "Yes");
  table.press("No");
  assert.equal(fakeElement.focused.textContent, "Hit");
  ["Stand", "No"].forEach(table.press);
  assert.equal(fakeElement.focused.textContent, "Start over");
});

// Lines with a hand or a sum in them are put together differently in each, so
// only the ones written out whole are compared. The page promises the script as
// it was written, so its spelling stays, and only the game is corrected.
test("the game says what blackjack.py says, apart from its spelling", () => {
  const corrected = {
    "We Don't Need Your Permission": "We Dont Need Your Permission",
    "We've got a Thief!!!": "We've got a Theif!!!",
    "Then go leech off of someone else you freeloader!":
      "Then go leach off of someone else you freeloader!",
    "But you have insurance so you don't have to worry about it":
      "But you have insurace so you dont have to worry about it",
  };
  const read = (file) => fs.readFileSync(path.join(__dirname, "..", file), "utf8");
  const said = [...read("js/blackjack.js").matchAll(/appendLine\("([^"]+)"\)/g)].map((m) => m[1]);
  const script = [...read("python/blackjack.py").matchAll(/print\((["'])(.+?)\1\)/g)].map(
    (m) => m[2],
  );
  assert.ok(said.length > 25, `only ${said.length} lines found`);
  assert.deepEqual(
    said.filter((line) => !script.includes(corrected[line] ?? line)),
    [],
  );
});
