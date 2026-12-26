const test = require('node:test');
const assert = require('node:assert');
const { createHash } = require('node:crypto');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

const { window } = new JSDOM('');
Object.assign(globalThis, { window, DOMParser: window.DOMParser, DOMPurify: require('dompurify') });
const { sanitizeHtml, sanitizeImport, hasContent, contentToText } = require('../static/js/sanitize.js');

test('active content is removed', () => {
    for( const html of [
        '<img src="x" onerror="alert(1)">',
        '<script>alert(1)</script>',
        '<a href="javascript:alert(1)">x</a>',
        '<svg onload="alert(1)"></svg>',
        '<iframe src="https://example.com"></iframe>',
        '<iframe class="ql-video" src="javascript:alert(1)"></iframe>',
        '<iframe class="ql-video" src="https://example.com" srcdoc="<script>alert(1)</script>"></iframe>',
        '<p data-action="list-delete" id="checklist">x</p>'
    ] ) {
        const clean = sanitizeHtml(html);
        assert.doesNotMatch(clean, /alert|javascript:|srcdoc|data-action|id=/, html);
    }
    assert.strictEqual(sanitizeHtml('<iframe src="https://example.com"></iframe>'), '');
});

test('editor output is kept', () => {
    for( const html of [
        '<p class="ql-align-center"><strong>a</strong><span style="color: red;">b</span></p>',
        '<p><img src="data:image/png;base64,iVBORw0KGgo="></p>',
        '<pre class="ql-syntax" spellcheck="false">let a;</pre>',
        '<span class="ql-formula" data-value="x^2">x</span>'
    ] ) {
        const clean = sanitizeHtml(html);
        for( const part of html.match(/class="[^"]*"|style="[^"]*"|src="[^"]*"|data-value="[^"]*"/g) )
            assert.ok(clean.includes(part), `${part} missing in ${clean}`);
    }
    assert.match(sanitizeHtml('<iframe class="ql-video" src="http://example.com/v"></iframe>'), /src="https:\/\/example.com\/v"/);
    assert.match(sanitizeHtml('<a href="https://example.com" target="_blank">x</a>'), /rel="noopener/);
});

test('imports are sanitized, malformed ones are left to the store', () => {
    const data = { checklist_items: { a: { items: [{ content: '<img src=x onerror=alert(1)>' }, null] }, b: null } };
    assert.doesNotMatch(sanitizeImport(data).checklist_items.a.items[0].content, /onerror/);
    assert.strictEqual(sanitizeImport(null), null);
});

test('text version of contents', () => {
    assert.strictEqual(contentToText('<p>a<br>b</p><p>c</p>'), 'a\nb\nc');
    assert.strictEqual(contentToText('<span class="ql-formula" data-value="x^2">junk</span>'), 'x^2');
    assert.strictEqual(hasContent('<p><br></p>'), false);
    assert.strictEqual(hasContent('<p><img src="data:image/png;base64,AA=="></p>'), true);
});

// the page loads DOMPurify from a CDN, the tests above use the npm package: both have to be the same
test('the page uses the tested DOMPurify version', () => {
    const root = path.join(__dirname, '..');
    const read = (file) => readFileSync(path.join(root, file));

    const { version } = JSON.parse(read('node_modules/dompurify/package.json'));
    const hash = createHash('sha384').update(read('node_modules/dompurify/dist/purify.min.js')).digest('base64');
    const [, pageVersion, pageHash] = read('static/checklist.html').toString()
        .match(/npm\/dompurify@([^/"]+)\/dist\/purify\.min\.js"\s+integrity="([^"]*)"/) ?? [];

    assert.deepStrictEqual(
        { version: pageVersion, integrity: pageHash },
        { version, integrity: `sha384-${hash}` },
        `static/checklist.html must load dompurify@${version} with integrity="sha384-${hash}" ` +
        `(found: dompurify@${pageVersion}, integrity="${pageHash}"). Update the page together with package.json.`
    );
});
