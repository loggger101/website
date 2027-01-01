/* tests/ortega.test.js — tests for the Python→JS port in js/ortega-exposure.js.
   The default inputs must give the time the Python prints; every table value
   must match ortega-exposure.py; every filter and lunar age must satisfy the
   signal-to-noise equation; and the page must show the result, or say why not.

   Run with: `node --test tests/*.test.js`
   No npm install needed — this uses Node's built-in test runner. */

"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const { calculate, formatDuration, formatSeconds } = require("../js/ortega-exposure.js");

test("ortega: default inputs reproduce the Python output (2044 s, rounded)", () => {
  // Same parameter set the page ships with by default, producing the same
  // exposure time the Python source prints at its final line (~78): 2044 s.
  const r = calculate({
    seeing: 1.25,
    lunarAge: "7",
    filter: "I",
    snr: 125,
    mag: 19.7,
  });
  assert.ok(r, "calculate() should return a result");
  assert.equal(Math.round(r.expTime), 2044);
});

test("ortega: result fields are finite and physically plausible", () => {
  const r = calculate({
    seeing: 1.25,
    lunarAge: "7",
    filter: "I",
    snr: 125,
    mag: 19.7,
  });
  for (const k of ["expTime", "seeingPix", "skyCount", "starCount", "magObs", "skyMag"]) {
    assert.ok(Number.isFinite(r[k]), `${k} should be finite`);
  }
  assert.ok(r.seeingPix > 0, "seeingPix > 0");
  assert.ok(r.skyCount > 0, "skyCount > 0");
  assert.ok(r.starCount > 0, "starCount > 0");
  // I-band lookup at lunar age 7 is 19.7 mag/arcsec^2.
  assert.equal(r.skyMag, 19.7);
  // magObs = mag + k_lam[I] = 19.7 + 0.08 = 19.78.
  assert.ok(Math.abs(r.magObs - 19.78) < 1e-9);
});

test("ortega: bogus filter returns null", () => {
  const r = calculate({ seeing: 1.25, lunarAge: "7", filter: "Z", snr: 125, mag: 19.7 });
  assert.equal(r, null);
});

test("ortega: bogus lunar age returns null", () => {
  const r = calculate({ seeing: 1.25, lunarAge: "99", filter: "I", snr: 125, mag: 19.7 });
  assert.equal(r, null);
});

test("ortega: brighter star ⇒ shorter exposure", () => {
  const base = { seeing: 1.25, lunarAge: "7", filter: "I", snr: 125, mag: 19.7 };
  const dim = calculate(base);
  const bright = calculate(Object.assign({}, base, { mag: 15.0 }));
  assert.ok(bright.expTime < dim.expTime, "mag 15 should expose faster than mag 19.7");
});

test("ortega: higher target SNR ⇒ longer exposure", () => {
  const base = { seeing: 1.25, lunarAge: "7", filter: "I", snr: 125, mag: 19.7 };
  const lo = calculate(base);
  const hi = calculate(Object.assign({}, base, { snr: 250 }));
  assert.ok(hi.expTime > lo.expTime, "higher SNR should require longer exposure");
});

test("ortega: formatDuration formats sub-minute, minutes, and hours", () => {
  assert.equal(formatDuration(45), "45 sec");
  assert.equal(formatDuration(2044), "34 min 4 sec");
  assert.equal(formatDuration(7261), "2 h 1 min 1 sec");
});

test("ortega: formatDuration rounds its input to the nearest second", () => {
  assert.equal(formatDuration(45.4), "45 sec");
  assert.equal(formatDuration(45.6), "46 sec");
});

test("ortega: short exposures keep two significant figures instead of showing 0 s", () => {
  assert.equal(formatSeconds(0.0002), "< 0.001 s");
  assert.equal(formatSeconds(0.07829), "0.078 s");
  assert.equal(formatSeconds(3.1229), "3.1 s");
  assert.equal(formatSeconds(9.97), "10 s");
  assert.equal(formatSeconds(810.51), "811 s");
});

// A German browser wrote 2,044 seconds as "2.044 s", which on an English page,
// beside "0.45 s", reads as two seconds.
test("ortega: numbers are written the English way in every country", () => {
  const original = Number.prototype.toLocaleString;
  Number.prototype.toLocaleString = function (locale = "de-DE", options) {
    return original.call(this, locale, options);
  };
  try {
    assert.equal((2044).toLocaleString(), "2.044", "the stand-in is not German");
    assert.equal(formatSeconds(2044.4), "2,044 s");
  } finally {
    Number.prototype.toLocaleString = original;
  }
});

test("ortega: durations and short times change unit at the right second", () => {
  assert.equal(formatDuration(59), "59 sec");
  assert.equal(formatDuration(60), "1 min 0 sec");
  assert.equal(formatDuration(3599), "59 min 59 sec");
  assert.equal(formatDuration(3600), "1 h 0 min 0 sec");
  assert.equal(formatDuration(36060), "10 h 1 min 0 sec");
  assert.equal(formatSeconds(0.001), "0.001 s");
  assert.equal(formatSeconds(10.4), "10 s");
  assert.equal(formatSeconds(2044.4), "2,044 s");
});

// ---------------------------------------------------------------
// Every filter and lunar age, against the constants in the .py
// ---------------------------------------------------------------
const python = fs.readFileSync(path.join(__dirname, "..", "python", "ortega-exposure.py"), "utf8");
const numbers = (text) => text.split(",").map(Number);
const array = (name) =>
  numbers(new RegExp(`^${name} = np\\.array\\(\\[([^\\]]+)\\]\\)`, "m").exec(python)[1]);
const scalar = (name) => Number(new RegExp(`^${name} = ([\\d.]+)`, "m").exec(python)[1]);

const FILTERS = ["U", "B", "V", "R", "I"];
const SKY = Object.fromEntries(
  [...python.matchAll(/^ {4}'(\d+)': np\.array\(\[([^\]]+)\]\)/gm)].map((m) => [
    m[1],
    numbers(m[2]),
  ]),
);

const near = (actual, expected, what) =>
  assert.ok(Math.abs(actual / expected - 1) < 1e-9, `${what}: ${actual} should be ${expected}`);

test("ortega: every table value matches ortega-exposure.py", () => {
  assert.deepEqual(Object.keys(SKY), ["0", "3", "7", "10", "14"]);
  const counts = array("N15_count");
  const extinction = array("k_lam");
  const pixel = scalar("Plate_scale") * scalar("Pixel_diamter");

  for (const [lunarAge, sky] of Object.entries(SKY)) {
    FILTERS.forEach((filter, i) => {
      const where = `${filter} at ${lunarAge} days`;
      const r = calculate({ seeing: 2, lunarAge, filter, snr: 50, mag: 15 - extinction[i] });
      assert.equal(r.skyMag, sky[i], where);
      near(r.magObs, 15, `${where}, observed magnitude`);
      near(r.starCount, counts[i], `${where}, counts from a magnitude 15 star`);
      near(r.skyCount, counts[i] * 10 ** ((15 - sky[i]) / 2.5), `${where}, sky counts`);
      near(r.seeingPix, 2 / 3600 / 57.3 / pixel, `${where}, seeing`);
    });
  }
});

// The exposure is the time at which signal / sqrt(noise) reaches the SNR asked
// for, with the noise terms the Python uses. Checking that, rather than the
// quadratic, tests the answer without repeating the way it was found.
test("ortega: the exposure reaches the requested SNR for every filter and lunar age", () => {
  const readNoise = scalar("readnoise");
  for (const lunarAge of Object.keys(SKY)) {
    for (const filter of FILTERS) {
      for (const [snr, mag] of [
        [10, 21],
        [125, 14],
      ]) {
        const r = calculate({ seeing: 1.25, lunarAge, filter, snr, mag });
        const star = r.starCount * r.expTime;
        const noise = star + r.seeingPix * (r.skyCount * r.expTime + readNoise);
        near(star / Math.sqrt(noise), snr, `${filter} at ${lunarAge} days, magnitude ${mag}`);
      }
    }
  }
});

// ---------------------------------------------------------------
// The page: ortega-exposure.js run against a stand-in form
// ---------------------------------------------------------------
function openCalculator(values) {
  const shown = {};
  const writes = [];
  const listeners = {};
  const defaults = { seeing: "1.25", lunarAge: "7", filter: "I", snr: "125", mag: "19.7" };
  const elements = Object.fromEntries(
    Object.entries({ ...defaults, ...values }).map(([name, value]) => [name, { value }]),
  );
  const form = { elements, addEventListener: (type, fn) => (listeners[type] = fn) };
  vm.runInNewContext(
    fs.readFileSync(path.join(__dirname, "..", "js", "ortega-exposure.js"), "utf8"),
    {
      window: { addEventListener: (type, fn) => (listeners[type] = fn) },
      document: {
        getElementById: (id) =>
          id === "etc-form"
            ? form
            : {
                get textContent() {
                  return shown[id.replace("etc-result-", "")];
                },
                set textContent(text) {
                  writes.push(id);
                  shown[id.replace("etc-result-", "")] = text;
                },
              },
      },
    },
  );
  const type = (name, value) => {
    elements[name].value = value;
    listeners.input();
  };
  // Back: the browser puts the old values in without an input event, after the
  // script has run, and only then shows the page.
  const comeBackWith = (restored) => {
    for (const [name, value] of Object.entries(restored)) elements[name].value = value;
    listeners.pageshow?.();
  };
  const pressEnter = (event) => listeners.submit(event);
  return { shown, writes, type, comeBackWith, pressEnter };
}

test("ortega page: the default result is filled in on load, and typing updates it", () => {
  const { shown, type } = openCalculator();
  assert.deepEqual(shown, {
    time: "2,044 s",
    friendly: "(34 min 4 sec)",
    sky: "21.09",
    star: "19.59",
    magobs: "19.78",
    skymag: "19.70",
    seeingpix: "1.45",
  });

  type("mag", "10");
  assert.match(shown.time, /^\d+(\.\d+)? s$/);
  assert.equal(shown.friendly, "", "under a minute there is nothing to spell out");
});

test("ortega page: coming back shows the answer for the values the browser kept", () => {
  const typed = openCalculator({ mag: "12", filter: "B" }).shown;
  const { shown, comeBackWith } = openCalculator();
  assert.notDeepEqual(shown, typed);
  comeBackWith({ mag: "12", filter: "B" });
  assert.deepEqual(shown, typed);
});

test("ortega page: Enter in a box does not load the page again and lose what was typed", () => {
  let stayed = false;
  openCalculator().pressEnter({ preventDefault: () => (stayed = true) });
  assert.ok(stayed);
});

// The answer is a live region: writing the same text again can be read out again.
test("ortega page: a figure that has not changed is not written again", () => {
  const { writes, type, comeBackWith } = openCalculator();
  writes.length = 0;
  comeBackWith({});
  assert.deepEqual(writes, []);
  type("snr", "250");
  assert.deepEqual(writes, ["etc-result-time", "etc-result-friendly"]);
});

// Magnitude 60 used to read "6.018927962227903e+31 h 0 min 0 sec", beside a
// number of seconds long enough to run out of its card on a phone.
test("ortega page: an exposure longer than a year is called one, not spelled out", () => {
  const { shown, type } = openCalculator();
  for (const [name, value] of [
    ["mag", "35"],
    ["mag", "60"],
    ["snr", "999999999"],
  ]) {
    type(name, value);
    assert.equal(shown.time, "Over a year", `${name} = ${value}`);
    assert.equal(shown.friendly, "The star is too faint for this SNR.", `${name} = ${value}`);
    assert.equal(shown.sky, "21.09", "the rest of the panel still answers");
  }
  assert.equal(formatSeconds(365 * 86400), "31,536,000 s");
  assert.equal(formatSeconds(365 * 86400 + 1), "Over a year");
});

test("ortega page: inputs it cannot use give a reason and no stale numbers", () => {
  for (const [name, value] of [
    ["mag", ""],
    ["seeing", "0"],
    ["seeing", "-1"],
    ["snr", "0"],
    ["snr", "abc"],
  ]) {
    const { shown, type } = openCalculator();
    type(name, value);
    assert.match(shown.friendly, /^Enter a magnitude/, `${name} = "${value}"`);
    const { friendly, ...results } = shown;
    assert.deepEqual([...new Set(Object.values(results))], ["—"], `${name} = "${value}"`);
  }

  const { shown, type } = openCalculator();
  type("mag", "5000"); // so faint that no light arrives
  assert.match(shown.friendly, /^No solution/);
});
