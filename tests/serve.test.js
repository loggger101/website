/* tests/serve.test.js: the local preview server, scripts/serve.mjs.
   A malformed URL used to reject inside the request handler, which took the
   whole process down, so each check here ends by proving the server is still
   answering.

   Run with: `node --test tests/*.test.js` */

"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const net = require("node:net");
const os = require("node:os");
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

  // Pages answers a page's address with or without .html, but not with a slash.
  const cases = [
    ["/", 200, "text/html", "the homepage"],
    ["/spacecost.html", 200, "text/html", "a page"],
    ["/spacecost", 200, "text/html", "a page without its extension"],
    ["/spacecost/", 404, "text/html", "a page as if it were a folder"],
    ["/css/_base.css", 200, "text/css", "a stylesheet"],
    ["/assets/share/og.jpg?v=2", 200, "image/jpeg", "an image with a query"],
    ["/no/such/page", 404, "text/html", "an unknown path"],
    ["/%", 400, "text/plain", "a malformed escape"],
    ["/%E0%A4%A", 400, "text/plain", "a truncated UTF-8 escape"],
    ["/..%2f..%2fetc/passwd", 403, "text/plain", "a path outside the repo"],
  ];
  for (const [rawPath, status, type, what] of cases) {
    const res = await get(port, rawPath);
    assert.equal(res.status, status, `${what} (${rawPath})`);
    assert.ok(res.type.startsWith(type), `${what} (${rawPath}) came as ${res.type}`);
    if (status === 404)
      assert.match(res.body, /href="\/css\/_base\.css"/, "404 should serve 404.html");
  }

  assert.equal((await get(port, "/")).status, 200, "still answering after the bad requests");
});

test("serve.mjs says so when its port is taken", async (t) => {
  const { child, port } = await start();
  t.after(() => child.kill());

  const second = spawn(process.execPath, [SERVER, "--port", String(port)]);
  t.after(() => second.kill());
  let message = "";
  second.stderr.on("data", (chunk) => (message += chunk));
  const code = await new Promise((resolve) => second.on("close", resolve));
  assert.equal(code, 1);
  const free = new RegExp(`^Port ${port} is already in use\\. Try: .*--port (\\d+)\\s*$`).exec(
    message,
  );
  assert.ok(free, message);
  assert.equal(Number(free[1]), port + 1, "it should suggest the next port, not a fixed one");
});

// It serves the whole folder, .git included, so nobody else on the network may
// reach it.
test("serve.mjs answers this computer only", async (t) => {
  const { child, port } = await start();
  t.after(() => child.kill());

  const connects = (host) =>
    new Promise((resolve) => {
      const socket = net.connect({ host, port, timeout: 500 });
      const done = (answer) => () => (socket.destroy(), resolve(answer));
      socket.on("connect", done(true)).on("error", done(false)).on("timeout", done(false));
    });
  assert.ok(await connects("localhost"));
  const outside = Object.values(os.networkInterfaces())
    .flat()
    .filter((address) => address.family === "IPv4" && !address.internal);
  for (const { address } of outside) {
    assert.equal(await connects(address), false, "reachable from the network");
  }
});
