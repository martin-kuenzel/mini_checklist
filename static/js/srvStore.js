/**
    The storage DB-Manager: keeps the current checklist in memory and persists it with localforage.
    Changes are applied to `storage` immediately; the returned promises settle once the DB is written.
*/

if (typeof module !== 'undefined') Object.assign(globalThis, require('./glob.js'), require('./model.js'));

class srvStore {

    // db: localforage compatible, prefs: localStorage compatible
    constructor({ db = localforage, prefs = localStorage } = {}){
        this.db = db;
        this.prefs = prefs;
        this.storage = undefined;           // the current checklist, set once `ready` is resolved
        this.appKey = DEFAULT_APP_KEY;      // DB key of the current checklist
        this.loadError = null;              // Error, if the requested list was unreadable and DEFAULT was opened instead
        this._queue = Promise.resolve();    // all DB operations run one after another
        this._saves = 0;
        this._removed = new Set();          // keys of removed lists, late saves must not bring them back
        this._unreadableDefault = null;     // raw data of an unreadable DEFAULT list, backed up before it is overwritten

        this.ready = this._enqueue(async () => {
            await this._adoptInvalidKeys();
            const current = this.prefs.checklist_app_current;
            return this._load(isValidAppKey(current) ? current : DEFAULT_APP_KEY);
        });
    }

    // ---- internals ----

    // run a DB operation after all previous ones, no matter whether those failed
    _enqueue(task){
        const run = this._queue.then(task);
        this._queue = run.catch(() => {});
        return run;
    }

    // former versions imported lists under any key: give those a valid key, so that they stay reachable
    async _adoptInvalidKeys(){
        const current = this.prefs.checklist_app_current;
        for( const key of await this.db.keys() ){
            if( isValidAppKey(key) || !(key.startsWith('checklist_app_') || key === current) ) continue;
            try {
                const newKey = `checklist_app_${cKey()}`;
                await this.db.setItem(newKey, await this.db.getItem(key));
                if( key === current ) this.prefs.checklist_app_current = newKey;
                await this.db.removeItem(key);
            } catch(err) { console.error(`Could not migrate checklist ${key}`, err); }
        }
    }

    // make the given data the current checklist
    _activate(key, storage, loadError = null){
        this.appKey = key;
        this.storage = storage;
        this.loadError = loadError;
        this.prefs.checklist_app_current = key;
        return storage;
    }

    // read a list from the DB; falls back to DEFAULT if it is missing or unreadable, without touching the stored data
    async _load(key, loadError = null){
        const saves = this._saves;
        const raw = await this.db.getItem(key);
        const missing = raw === null || raw === undefined;
        let storage;
        try {
            if( !missing ) storage = normalizeStorage(JSON.parse(raw), key);
            else if( key === DEFAULT_APP_KEY ) storage = createDefaultStorage();
            else throw new Error('it does not exist');
        } catch(err) {
            const error = loadError || new Error(`Could not load checklist ${key}: ${err.message}`);
            if( key !== DEFAULT_APP_KEY ) return this._load(DEFAULT_APP_KEY, error);
            this._unreadableDefault = raw;
            return this._activate(key, createDefaultStorage(), error);
        }
        // the list was changed while reading it: what is in memory is newer
        if( key === this.appKey && this.storage && saves !== this._saves ) return this.storage;
        if( key === DEFAULT_APP_KEY ) this._unreadableDefault = null;
        return this._activate(key, storage, loadError);
    }

    // get a category, or throw if it does not exist
    _category(kat){
        const items = this.storage.checklist_items;
        if( !Object.prototype.hasOwnProperty.call(items, kat) ) throw new Error(`Category ${kat} does not exist`);
        return items[kat];
    }

    // get an item, or throw if it does not exist
    _item(kat, id){
        const item = this._category(kat).items.find( x => x.id == id );
        if( !item ) throw new Error(`Item ${id} does not exist`);
        return item;
    }

    // ---- whole checklists ----

    // (re)load the current checklist from the DB
    load(){ return this._enqueue(() => this._load(this.appKey)); }

    // open another checklist and remember it as the current one
    async select(appKey){
        if( !isValidAppKey(appKey) ) throw new Error('Invalid checklist key');
        return this._enqueue(() => this._load(appKey));
    }

    // get key and title of all saved checklists, DEFAULT first
    list(){
        return this._enqueue(async () => {
            const keys = (await this.db.keys()).filter( k => isValidAppKey(k) && k !== DEFAULT_APP_KEY );
            return Promise.all([DEFAULT_APP_KEY, ...keys].map( async key => {
                try {
                    const raw = await this.db.getItem(key);
                    if( key === DEFAULT_APP_KEY && (raw === null || raw === undefined) ) return { key, title: 'DEFAULT' };
                    return { key, title: normalizeStorage(JSON.parse(raw), key).title || key };
                } catch(err) {
                    console.error(`Checklist ${key} is unreadable`, err);
                    return { key, title: `${key} (unreadable)` };
                }
            }));
        });
    }

    // save the current storage to the DB
    async save(){
        if( !this.storage ) throw new Error('No checklist loaded');
        // key and data are captured now, so a later change of the current list can not mix them up
        const key = this.appKey, data = JSON.stringify(this.storage);
        this._saves++;
        return this._enqueue(async () => {
            if( this._removed.has(key) ) return;
            if( key === DEFAULT_APP_KEY && this._unreadableDefault !== null ){
                await this.db.setItem(`checklist_unreadable_${cKey()}`, this._unreadableDefault);
                this._unreadableDefault = null;
            }
            await this.db.setItem(key, data);
        });
    }

    // reset the current checklist to the default content, keeps its title
    async reset(){
        this.storage = { ...createDefaultStorage(), APP_KEY: this.appKey, title: this.storage.title };
        return this.save();
    }

    // import a checklist from parsed JSON data and open it, never overwrites an existing list; resolves to its key
    async import(data){
        const storage = normalizeStorage(data);
        return this._enqueue(async () => {
            if( storage.APP_KEY === DEFAULT_APP_KEY || (await this.db.keys()).includes(storage.APP_KEY) )
                storage.APP_KEY = `checklist_app_${cKey()}`;
            return this._create(storage);
        });
    }

    // copy the current checklist and open the copy; resolves to its key
    async duplicate(){
        const copy = normalizeStorage(this.storage, `checklist_app_${cKey()}`);
        copy.title += '_copy';
        return this._enqueue(() => this._create(copy));
    }

    async _create(storage){
        await this.db.setItem(storage.APP_KEY, JSON.stringify(storage));
        this._removed.delete(storage.APP_KEY);
        this._activate(storage.APP_KEY, storage);
        return storage.APP_KEY;
    }

    // delete the current checklist and open DEFAULT
    async remove(){
        const key = this.appKey;
        if( key === DEFAULT_APP_KEY ) throw new Error('Deletion of the default list is not possible');
        return this._enqueue(async () => {
            await this.db.removeItem(key);
            this._removed.add(key);
            return this._load(DEFAULT_APP_KEY);
        });
    }

    async setTitle(title){
        this.storage.title = String(title);
        return this.save();
    }

    // set whether checked items are hidden
    async setToggleState(state){
        this.storage.toggle_state = Boolean(state);
        return this.save();
    }

    // ---- categories ----

    // add a new category after the given one (at the end if that is unknown); resolves to its key
    async addCategory(addAfter){
        const newKey = cKey();
        const entries = Object.entries(this.storage.checklist_items);
        const index = entries.findIndex( ([kat]) => kat === String(addAfter) );
        entries.splice(index < 0 ? entries.length : index + 1, 0, [newKey, { title: newKey, items: [] }]);
        this.storage.checklist_items = Object.fromEntries(entries);
        await this.save();
        return newKey;
    }

    async renameCategory(kat, title){
        this._category(kat).title = String(title);
        return this.setRegister(kat);
    }

    async delCategory(kat){
        this._category(kat);
        if( Object.keys(this.storage.checklist_items).length === 1 ) throw new Error('Cannot remove all categories!');
        delete this.storage.checklist_items[kat];
        if( this.storage.id_showRegister === `collapse${kat}` ) delete this.storage.id_showRegister;
        return this.save();
    }

    // set the currently opened category
    async setRegister(kat){
        this._category(kat);
        this.storage.id_showRegister = `collapse${kat}`;
        return this.save();
    }

    // ---- items ----

    // get a checklist item, undefined if it does not exist
    getItem(kat, id){
        try { return this._item(kat, id); } catch(err) { return undefined; }
    }

    // add a new item at the end of a category; resolves to its id
    async addItem(kat){
        const id = cKey();
        this._category(kat).items.push({ id, title: `new item created @${Date.now()}`, checked: false });
        await this.save();
        return id;
    }

    // update title and content of an item; the content is only left as it is if undefined
    async renameItem(kat, id, title, content){
        const item = this._item(kat, id);
        item.title = String(title);
        if( content !== undefined ) item.content = String(content);
        return this.save();
    }

    async delItem(kat, id){
        const items = this._category(kat).items;
        items.splice(items.indexOf(this._item(kat, id)), 1);
        return this.save();
    }

    async toggleCheck(kat, id){
        const item = this._item(kat, id);
        item.checked = !item.checked;
        return this.save();
    }

    // move an item behind another one of the target category, or to its end if afterId is null or unknown
    async moveItem(from, to, id, afterId = null){
        const item = this._item(from, id), source = this._category(from).items, target = this._category(to).items;
        if( from === to && afterId == id ) return;
        source.splice(source.indexOf(item), 1);
        const index = afterId === null ? -1 : target.findIndex( x => x.id == afterId );
        target.splice(index < 0 ? target.length : index + 1, 0, item);
        return this.save();
    }
}

if (typeof module !== 'undefined') module.exports = { srvStore };
