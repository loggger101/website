/* tests/serve.test.js — the local preview server, scripts/serve.mjs.
   A malformed URL used to reject inside the request handler, which took the
   whole process down, so each check here ends by proving the server is still
   answering.

   Run with: `node --test tests/*.test.js` */

"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const path = require("node:path");
const { spawn } = require("node:child_process");

const SERVER = path.join(__dirname, "..", "scripts", "serve.mjs");

// Port 0 lets the OS pick, so the suite never collides with a running preview.
function start() {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [SERVER, "--port", "0"]);
    let out = "";
    child.stdout.on("data", (chunk) => {
      out += chunk;
      const m = out.match(/http:\/\/localhost:(\d+)\//);
      if (m) resolve({ child, port: Number(m[1]) });
    });
    child.on("error", reject);
    child.on("exit", (code) => reject(new Error(`server exited with ${code} before listening`)));
  });
}

// http.get with a raw path: fetch() and new URL() would normalise "/../" away.
function get(port, rawPath) {
  return new Promise((resolve, reject) => {
    http
      .get({ host: "localhost", port, path: rawPath, agent: false }, (res) => {
        let body = "";
        res.on("data", (chunk) => (body += chunk));
        res.on("end", () =>
          resolve({ status: res.statusCode, type: res.headers["content-type"], body }),
        );
      })
      .on("error", reject);
  });
}

test("serve.mjs mirrors Pages and survives bad requests", async (t) => {
  const { child, port } = await start();
  t.after(() => child.kill());

  const cases = [
    ["/", 200, "the homepage"],
    ["/css/_base.css", 200, "a stylesheet"],
    ["/no/such/page", 404, "an unknown path"],
    ["/%", 400, "a malformed escape"],
    ["/%E0%A4%A", 400, "a truncated UTF-8 escape"],
    ["/..%2f..%2fetc/passwd", 403, "a path outside the repo"],
  ];
  for (const [rawPath, status, what] of cases) {
    const res = await get(port, rawPath);
    assert.equal(res.status, status, `${what} (${rawPath})`);
    if (status === 404)
      assert.match(res.body, /href="\/css\/_base\.css"/, "404 should serve 404.html");
  }

  assert.equal((await get(port, "/")).status, 200, "still answering after the bad requests");
});
