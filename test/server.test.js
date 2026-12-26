const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { once } = require("node:events");
const { createApp } = require("../app");

const INDEX = path.join(__dirname, "..", "index.js");
const HTML = { Accept: "text/html,application/xhtml+xml,*/*;q=0.8" };

let server;
let base;

before(async () => {
    server = http.createServer(createApp()).listen(0, "127.0.0.1");
    await once(server, "listening");
    base = `http://127.0.0.1:${server.address().port}`;
});

after(() => {
    server.close();
    server.closeAllConnections();
});

const get = (url, headers = {}) => fetch(base + url, { headers, redirect: "manual" });

// Runs index.js from a foreign cwd, so cwd-relative paths would break.
function start(t, env) {
    const child = spawn(process.execPath, [INDEX], {
        cwd: os.tmpdir(),
        env: { ...process.env, HOST: "127.0.0.1", ...env },
    });
    t.after(() => child.kill("SIGKILL"));
    child.out = "";
    child.err = "";
    child.stdout.on("data", (d) => { child.out += d; });
    child.stderr.on("data", (d) => { child.err += d; });
    return child;
}

test("/ redirects to the start page, whatever the Accept header", async () => {
    for (const headers of [{}, HTML]) {
        const res = await get("/", headers);
        assert.equal(res.status, 302);
        assert.equal(res.headers.get("location"), "/checklist.html");
    }
});

test("serves static files", async () => {
    const page = await get("/checklist.html", HTML);
    assert.equal(page.status, 200);
    assert.match(page.headers.get("content-type"), /text\/html/);
    const css = await get("/css/checklist.css");
    assert.equal(css.status, 200);
    assert.match(css.headers.get("content-type"), /text\/css/);
    const js = await get("/js/checklist.js");
    assert.equal(js.status, 200);
    assert.match(js.headers.get("content-type"), /^(text|application)\/javascript/);
});

test("unknown pages redirect absolutely, without a loop", async () => {
    const res = await get("/foo/bar", HTML);
    assert.equal(res.status, 302);
    assert.equal(res.headers.get("location"), "/checklist.html");
    const followed = await fetch(`${base}/foo/bar`, { headers: HTML });
    assert.equal(followed.status, 200);
    assert.equal(followed.url, `${base}/checklist.html`);
});

test("missing assets give 404", async () => {
    assert.equal((await get("/js/missing.js")).status, 404);
    assert.equal((await get("/js/missing.js", HTML)).status, 404);
    assert.equal((await get("/foo/checklist.html", HTML)).status, 404);
    assert.equal((await get("/api/foo", { Accept: "application/json" })).status, 404);
});

test("malformed URLs give 400 without a stack trace", async () => {
    for (const url of ["/%zz", "/%ff"]) {
        const res = await get(url);
        assert.equal(res.status, 400, url);
        assert.equal(await res.text(), "Bad request", url);
    }
});

test("security headers are set on every kind of response", async () => {
    const csp = "default-src 'self'; script-src 'self' https://cdn.jsdelivr.net; "
        + "style-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net; "
        + "font-src 'self' data: https://cdn.jsdelivr.net; img-src 'self' data: blob: https:; "
        + "frame-src https:; connect-src 'self'; object-src 'none'; base-uri 'none'; "
        + "form-action 'none'; frame-ancestors 'none'";
    for (const url of ["/", "/checklist.html", "/missing.js", "/%zz"]) {
        const { headers } = await get(url);
        assert.equal(headers.get("content-security-policy"), csp, url);
        assert.equal(headers.get("x-content-type-options"), "nosniff", url);
        assert.equal(headers.get("referrer-policy"), "strict-origin-when-cross-origin", url);
        assert.equal(headers.get("x-powered-by"), null, url);
    }
});

test("index.js serves from any cwd and stops cleanly on signals", { timeout: 20000 }, async (t) => {
    for (const signal of ["SIGINT", "SIGTERM"]) {
        const child = start(t, { PORT: "0" });
        while (!/port \d+/.test(child.out)) await once(child.stdout, "data");
        const port = child.out.match(/port (\d+)/)[1];
        const res = await fetch(`http://127.0.0.1:${port}/checklist.html`);
        assert.equal(res.status, 200);
        await res.text();
        child.kill(signal);
        const [code] = await once(child, "close");
        assert.equal(code, 0, signal);
    }
});

test("index.js rejects an invalid PORT", { timeout: 20000 }, async (t) => {
    for (const PORT of ["abc", "-1", "70000", "80x"]) {
        const child = start(t, { PORT });
        const [code] = await once(child, "close");
        assert.equal(code, 1, PORT);
        assert.match(child.err, /^Invalid PORT/);
    }
});

test("index.js reports a port in use without a stack trace", { timeout: 20000 }, async (t) => {
    const child = start(t, { PORT: String(server.address().port) });
    const [code] = await once(child, "close");
    assert.equal(code, 1);
    assert.match(child.err, /^Port \d+ is already in use\n$/);
});
