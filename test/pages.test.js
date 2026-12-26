const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { JSDOM } = require("jsdom");
const { CSP } = require("../app");
const { buildPages, addPolicies } = require("../scripts/build-pages");

let tmp;
let out;

before(() => {
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), "mini_checklist-pages-"));
    out = path.join(tmp, "dist");
    fs.mkdirSync(out);
    fs.writeFileSync(path.join(out, "stale.txt"), "left over from an older build");
    buildPages(out);
});

after(() => fs.rmSync(tmp, { recursive: true, force: true }));

const read = (file) => fs.readFileSync(path.join(out, file), "utf8");
const parse = (file) => new JSDOM(read(file)).window.document;

test("index.html has the CSP of the server without frame-ancestors, right after the charset", () => {
    const [charset, csp, referrer] = parse("index.html").head.children;
    assert.equal(charset.getAttribute("charset"), "UTF-8");
    assert.equal(csp.getAttribute("http-equiv"), "Content-Security-Policy");
    assert.equal(`${csp.content}; frame-ancestors 'none'`, CSP);
    assert.equal(referrer.name, "referrer");
    assert.equal(referrer.content, "strict-origin-when-cross-origin");
});

test("local files are referenced relatively and exist", () => {
    const urls = [...parse("index.html").querySelectorAll("[src], [href]")]
        .map((el) => el.getAttribute("src") ?? el.getAttribute("href"))
        .filter((url) => !url.startsWith("https://"));
    assert.ok(urls.includes("js/checklist.js") && urls.includes("css/checklist.css"));
    for (const url of urls) {
        assert.doesNotMatch(url, /^(\/|\.\.|[a-z]+:)/i);
        assert.ok(fs.existsSync(path.join(out, url)), `${url} is missing`);
    }
});

test("checklist.html redirects to the start page without a script", () => {
    const page = parse("checklist.html");
    assert.equal(page.querySelector('meta[http-equiv="refresh"]').content, "0; url=./");
    assert.equal(page.querySelector("script"), null);
});

test(".nojekyll exists and files of older builds are gone", () => {
    assert.equal(read(".nojekyll"), "");
    assert.equal(fs.existsSync(path.join(out, "stale.txt")), false);
});

test("the build fails without a unique place for the CSP", () => {
    assert.throws(() => addPolicies("<head><title>x</title></head>"), /charset/);
    assert.throws(() => addPolicies('<meta charset="UTF-8"><meta charset="UTF-8">'), /charset/);
});
