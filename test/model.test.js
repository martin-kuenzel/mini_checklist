'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { html_enc, cKey } = require('../static/js/glob.js');
const { DEFAULT_APP_KEY, createDefaultStorage, isValidAppKey, normalizeStorage } = require('../static/js/model.js');

test('html_enc escapes all special characters', () => {
    assert.equal(html_enc(`<a b="c" d='e'>&`), '&lt;a b=&quot;c&quot; d=&#39;e&#39;&gt;&amp;');
});

test('cKey is a unique digit string', () => {
    const keys = Array.from({ length: 20000 }, cKey);
    assert.equal(new Set(keys).size, keys.length);
    assert.ok(keys.every( k => /^\d+$/.test(k) ));
});

test('createDefaultStorage returns independent, already normalized objects', () => {
    createDefaultStorage().checklist_items.Kat_0.items.pop();
    assert.equal(createDefaultStorage().checklist_items.Kat_0.items.length, 3);
    assert.deepEqual(normalizeStorage(createDefaultStorage(), DEFAULT_APP_KEY), createDefaultStorage());
});

test('isValidAppKey', () => {
    for( const k of [DEFAULT_APP_KEY, 'checklist_app_123', 'checklist_app_a-b_C'] ) assert.ok(isValidAppKey(k), k);
    for( const k of ['checklist_app_current', 'checklist_app_', 'x', 'checklist_app_"><b>', 'checklist_app_1\n', undefined, 5] )
        assert.equal(isValidAppKey(k), false, String(k));
});

test('normalizeStorage rejects malformed data', () => {
    for( const checklist_items of [undefined, null, 'x', [], {}, { a: null }, { a: { items: 'x' } }, { a: { items: [null] } }, { a: { items: ['x'] } }] )
        assert.throws(() => normalizeStorage({ checklist_items }), /checklist/i, JSON.stringify(checklist_items));
    for( const data of [null, undefined, 'x', []] ) assert.throws(() => normalizeStorage(data), /checklist/);
    assert.throws(() => normalizeStorage(createDefaultStorage(), 'nope'), /key/);
});

test('normalizeStorage regenerates unsafe and duplicate keys, keeps order and content', () => {
    const data = JSON.parse(`{ "evil": 1, "title": 7, "toggle_state": 1, "id_showRegister": "collapsea'b", "checklist_items": {
        "Z": { "title": "first", "items": [ { "id": 1, "title": "n", "checked": 1, "onclick": "x" }, { "id": "1", "title": "dup" }, { "title": null } ] },
        "a'b": { "title": "second", "items": [ { "id": "x');alert(1)//", "title": {"toString": 1}, "content": "<b>hi</b>" } ] },
        "__proto__": { "title": "third", "items": [ { "id": "constructor", "title": "c" } ] },
        "A": { "title": "fourth" }
    } }`);
    const res = normalizeStorage(data, 'checklist_app_1');
    assert.deepEqual(Object.keys(res).sort(), ['APP_KEY', 'checklist_items', 'id_showRegister', 'title', 'toggle_state']);
    assert.equal(res.title, '7');
    assert.equal(res.toggle_state, true);
    assert.equal(Object.getPrototypeOf(res.checklist_items), Object.prototype);

    const cats = Object.entries(res.checklist_items);
    assert.deepEqual(cats.map( ([, c]) => c.title ), ['first', 'second', 'third', 'fourth']);
    assert.equal(res.id_showRegister, `collapse${cats[1][0]}`);
    const items = cats.flatMap( ([, c]) => c.items );
    assert.deepEqual(items.map( x => x.title ), ['n', 'dup', '', '{"toString":1}', 'c']);
    assert.deepEqual(items[0], { id: '1', title: 'n', checked: true });
    assert.equal(items[3].content, '<b>hi</b>');
    const ids = [...cats.map( ([k]) => k ), ...items.map( x => x.id )];
    assert.equal(new Set(ids).size, ids.length);
    assert.ok(ids.every( k => /^[A-Za-z0-9_-]+$/.test(k) && k !== 'constructor' && k !== '__proto__' ));
});
