/**
    The checklist data model: default data and validation (no DOM, no DB access)
*/

if (typeof module !== 'undefined') Object.assign(globalThis, require('./glob.js'));

const DEFAULT_APP_KEY = 'checklist_app_DEFAULT';

// the default data (used on reset, or if no checklists exist); a fresh object on every call
const createDefaultStorage = () => ({
    toggle_state: false,
    APP_KEY: DEFAULT_APP_KEY,
    title: "DEFAULT",
    checklist_items: {
        Kat_0: { title: "Mainstuff", items: [ { id:"0",title:"yep",checked:false }, { id:"1",title:"this stuff",checked:false }, { id:"2",title:"is important",checked:false } ] },
        Kat_1: { title: "secondary Stuff", items: [ { id:"3",title:"Little",checked:false }, { id:"4",title:"side",checked:false }, { id:"5",title:"Stories",checked:false } ] }
    }
});

// checklist_app_current is reserved: it is the localStorage entry naming the current list
const isValidAppKey = (k) =>
    typeof k === 'string' && /^checklist_app_[A-Za-z0-9_-]+$/.test(k) && k !== 'checklist_app_current';

// turn untrusted data (DB content, uploads) into a clean new storage object, or throw a readable Error.
// Invalid or duplicate keys/ids are regenerated, their content is kept.
// HTML in an item's content is NOT sanitized here, that has to happen when rendering.
const normalizeStorage = (data, appKey) => {
    const isObject = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
    const toText = (x) => x === undefined || x === null ? '' : typeof x === 'object' ? JSON.stringify(x) : String(x);
    const isSafeKey = (k) => /^[A-Za-z0-9_-]+$/.test(k) && !['__proto__', 'constructor', 'prototype'].includes(k);

    if (!isObject(data)) throw new Error('Not a checklist: expected a JSON object');
    if (!isObject(data.checklist_items)) throw new Error('Not a checklist: checklist_items is missing or malformed');

    const key = appKey !== undefined ? appKey : isValidAppKey(data.APP_KEY) ? data.APP_KEY : DEFAULT_APP_KEY;
    if (!isValidAppKey(key)) throw new Error('Invalid checklist key');

    const categories = Object.entries(data.checklist_items);
    if (categories.length === 0) throw new Error('Not a checklist: it has no categories');

    // keys and ids share one namespace, as both end up as element ids in the page
    const used = new Set(categories.map(([kat]) => kat));
    const newKey = () => {
        let k;
        do k = cKey(); while (used.has(k));
        used.add(k);
        return k;
    };

    const result = { toggle_state: Boolean(data.toggle_state), APP_KEY: key, title: toText(data.title), checklist_items: {} };

    categories.forEach(([kat, category], n) => {
        if (!isObject(category)) throw new Error(`Malformed checklist: category ${n + 1} is not an object`);
        const items = category.items === undefined || category.items === null ? [] : category.items;
        if (!Array.isArray(items)) throw new Error(`Malformed checklist: the items of category ${n + 1} are not a list`);

        const cleanKat = isSafeKey(kat) ? kat : newKey();
        if (data.id_showRegister === `collapse${kat}`) result.id_showRegister = `collapse${cleanKat}`;

        result.checklist_items[cleanKat] = {
            title: toText(category.title),
            items: items.map((item, i) => {
                if (!isObject(item)) throw new Error(`Malformed checklist: item ${i + 1} of category ${n + 1} is not an object`);
                let id = toText(item.id);
                if (!isSafeKey(id) || used.has(id)) id = newKey();
                used.add(id);
                const clean = { id, title: toText(item.title), checked: Boolean(item.checked) };
                if (item.content !== undefined && item.content !== null) clean.content = toText(item.content);
                return clean;
            })
        };
    });

    return result;
};

if (typeof module !== 'undefined') module.exports = { DEFAULT_APP_KEY, createDefaultStorage, isValidAppKey, normalizeStorage };
