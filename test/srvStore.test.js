'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createDefaultStorage, DEFAULT_APP_KEY } = require('../static/js/model.js');
const { srvStore } = require('../static/js/srvStore.js');

const DEF = DEFAULT_APP_KEY, A = 'checklist_app_A', B = 'checklist_app_B';

// in-memory localforage; setItem gets faster with every call, to provoke reordering
const fakeDb = (init = {}) => {
    const data = new Map(Object.entries(init));
    let delay = 10;
    const later = async (fn, ms = 1) => { await new Promise( r => setTimeout(r, ms) ); return fn(); };
    return {
        data, fail: null,
        getItem: (k) => later(() => data.has(k) ? data.get(k) : null),
        setItem(k, v){ return later(() => { if( this.fail ) throw this.fail; data.set(k, v); return v; }, delay = Math.max(1, delay - 3)); },
        removeItem: (k) => later(() => { data.delete(k); }),
        keys: () => later(() => [...data.keys()]),
        json: (k) => JSON.parse(data.get(k))
    };
};
const listOf = (key, title = 'T') => JSON.stringify({ ...createDefaultStorage(), APP_KEY: key, title });
const open = async (init, current) => {
    const db = fakeDb(init), prefs = current ? { checklist_app_current: current } : {};
    const store = new srvStore({ db, prefs });
    await store.ready;
    return { db, prefs, store };
};
const ids = (store, kat) => store.storage.checklist_items[kat].items.map( x => x.id );

test('starts with DEFAULT, without writing to the DB', async () => {
    const { db, prefs, store } = await open();
    assert.deepEqual(store.storage, createDefaultStorage());
    assert.equal(prefs.checklist_app_current, DEF);
    assert.equal(store.loadError, null);
    assert.equal(db.data.size, 0);
});

test('reset keeps title and key and never changes the default', async () => {
    const { db, store } = await open({ [A]: listOf(DEF, 'mine') }, A); // APP_KEY as damaged by the old reset
    assert.equal(store.storage.APP_KEY, A);
    await store.reset();
    await store.addItem('Kat_0');
    await store.reset();
    assert.deepEqual(db.json(A), { ...createDefaultStorage(), APP_KEY: A, title: 'mine' });
    assert.equal(db.data.has(DEF), false);
});

test('import never overwrites and gives DEFAULT or existing lists a new key', async () => {
    const { db, prefs, store } = await open({ [A]: listOf(A, 'old'), [DEF]: listOf(DEF, 'def') });
    for( const key of [A, DEF, 'checklist_app_current', '"><script>'] ){
        const res = await store.import({ ...createDefaultStorage(), APP_KEY: key, title: 'new' });
        assert.notEqual(res, key);
        assert.equal(store.appKey, res);
        assert.equal(prefs.checklist_app_current, res);
        assert.equal(db.json(res).APP_KEY, res);
        assert.equal(db.json(res).title, 'new');
    }
    assert.equal(db.json(A).title, 'old');
    assert.equal(db.json(DEF).title, 'def');
    assert.equal(await store.import({ ...createDefaultStorage(), APP_KEY: B }), B);
});

test('import rejects malformed data and leaves everything as it was', async () => {
    const { db, store } = await open();
    await assert.rejects(store.import({ APP_KEY: A, toggle_state: false, title: 'x', checklist_items: [1] }), /checklist/);
    assert.equal(store.appKey, DEF);
    assert.equal(db.data.size, 0);
});

test('duplicate, setTitle, list and remove', async () => {
    const { db, store } = await open({ [A]: listOf(A, 'mine'), [B]: '{broken', other: 'x' }, A);
    const copy = await store.duplicate();
    assert.equal(store.storage.title, 'mine_copy');
    await store.setTitle('renamed');
    const list = await store.list();
    assert.equal(list.length, 4);
    assert.deepEqual(list.filter( x => x.key !== B ), [{ key: DEF, title: 'DEFAULT' }, { key: A, title: 'mine' }, { key: copy, title: 'renamed' }]);

    await Promise.all([store.remove(), store.setToggleState(true)]); // the late save must not bring the list back
    assert.equal(db.data.has(copy), false);
    assert.equal(store.appKey, DEF);
    await assert.rejects(store.remove(), /default/);

    // a downloaded backup of a removed list can be imported and edited again
    await store.import({ ...createDefaultStorage(), APP_KEY: copy });
    await store.setTitle('back');
    assert.equal(db.json(copy).title, 'back');
});

test('unreadable list: opens DEFAULT, sets loadError and keeps the data', async () => {
    const { db, prefs, store } = await open({ [A]: '{broken' }, A);
    assert.equal(store.appKey, DEF);
    assert.equal(prefs.checklist_app_current, DEF);
    assert.match(store.loadError.message, /checklist_app_A/);
    await store.addItem('Kat_0');
    assert.equal(db.data.get(A), '{broken');
    await store.select(DEF);
    assert.equal(store.loadError, null);
});

test('unreadable DEFAULT is backed up before the first save', async () => {
    const { db, store } = await open({ [DEF]: '{broken' });
    assert.ok(store.loadError);
    assert.equal(db.data.get(DEF), '{broken');
    await store.addItem('Kat_0');
    await store.addItem('Kat_0');
    assert.equal(db.json(DEF).checklist_items.Kat_0.items.length, 5);
    assert.deepEqual([...db.data].filter( ([k]) => k.startsWith('checklist_unreadable_') ).map( ([, v]) => v ), ['{broken']);
});

test('lists saved under an invalid key by former versions stay reachable', async () => {
    const { db, prefs, store } = await open({ 'my list': listOf('my list', 'one'), 'checklist_app_a b': listOf('x', 'two') }, 'my list');
    assert.equal(store.storage.title, 'one');
    assert.equal(prefs.checklist_app_current, store.appKey);
    assert.deepEqual((await store.list()).map( x => x.title ), ['DEFAULT', 'one', 'two']);
    assert.equal(db.data.size, 2);
});

test('concurrent saves: the last state wins', async () => {
    const { db, store } = await open();
    await Promise.all(['1', '2', '3', '4'].map( t => store.setTitle(t) ));
    assert.equal(db.json(DEF).title, '4');
});

test('changes made while switching or reloading are not lost or mixed up', async () => {
    const { db, store } = await open({ [A]: listOf(A, 'a'), [B]: listOf(B, 'b') }, A);
    await Promise.all([store.select(B), store.setTitle('a2')]);
    assert.equal(store.storage.title, 'b');
    assert.equal(db.json(A).title, 'a2');
    const reload = store.load();
    await Promise.resolve(); // let the reload start before the change
    await Promise.all([reload, store.setTitle('b2')]);
    assert.equal(store.storage.title, 'b2');
    assert.equal(db.json(B).title, 'b2');
});

test('DB errors reject and do not block later saves', async () => {
    const { db, store } = await open();
    db.fail = new Error('quota');
    await assert.rejects(store.setTitle('x'), /quota/);
    await assert.rejects(store.duplicate(), /quota/);
    assert.equal(store.appKey, DEF);
    db.fail = null;
    await store.save();
    assert.equal(db.json(DEF).title, 'x');

    const other = new srvStore({ db: { ...fakeDb(), getItem: async () => { throw new Error('no db'); } }, prefs: {} });
    await assert.rejects(other.ready, /no db/);
    await assert.rejects(other.save(), /No checklist loaded/);
});

test('categories', async () => {
    const { store } = await open();
    const key = await store.addCategory('Kat_0');
    assert.deepEqual(Object.keys(store.storage.checklist_items), ['Kat_0', key, 'Kat_1']);
    const last = await store.addCategory('unknown');
    assert.equal(Object.keys(store.storage.checklist_items).pop(), last);
    await store.renameCategory(key, 'new');
    assert.equal(store.storage.checklist_items[key].title, 'new');
    assert.equal(store.storage.id_showRegister, `collapse${key}`);
    await store.delCategory(key);
    assert.equal(store.storage.id_showRegister, undefined);
    await assert.rejects(store.setRegister('nope'));
    await store.delCategory(last);
    await store.delCategory('Kat_1');
    await assert.rejects(store.delCategory('Kat_0'), /all categories/);
});

test('items', async () => {
    const { db, store } = await open();
    const id = await store.addItem('Kat_0');
    await store.renameItem('Kat_0', id, 'title', '<p>x</p>');
    await store.renameItem('Kat_0', id, 'title2');
    assert.equal(store.getItem('Kat_0', id).content, '<p>x</p>');
    await store.renameItem('Kat_0', id, 'title2', '');
    await store.toggleCheck('Kat_0', id);
    assert.deepEqual(db.json(DEF).checklist_items.Kat_0.items[3], { id, title: 'title2', checked: true, content: '' });
    await store.delItem('Kat_0', id);
    assert.equal(store.getItem('Kat_0', id), undefined);
    assert.equal(store.getItem('toString', id), undefined);
    await assert.rejects(store.toggleCheck('Kat_0', id), /does not exist/);
});

test('moveItem never loses an item', async () => {
    const { store } = await open();
    await store.moveItem('Kat_0', 'Kat_0', '0', '1');
    assert.deepEqual(ids(store, 'Kat_0'), ['1', '0', '2']);
    await store.moveItem('Kat_0', 'Kat_0', '1', '1');
    assert.deepEqual(ids(store, 'Kat_0'), ['1', '0', '2']);
    await store.moveItem('Kat_0', 'Kat_1', '0', '3');
    assert.deepEqual(ids(store, 'Kat_1'), ['3', '0', '4', '5']);
    await store.moveItem('Kat_0', 'Kat_1', '1', '2'); // '2' is not in the target category
    assert.deepEqual(ids(store, 'Kat_1'), ['3', '0', '4', '5', '1']);
    await assert.rejects(store.moveItem('Kat_0', 'nope', '2', null));
    assert.deepEqual(ids(store, 'Kat_0'), ['2']);
});
