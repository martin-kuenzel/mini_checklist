'use strict';
/**
    Import and export of checklists and the start of the app
*/

// initialize the storage DB-Manager
const srvstore = new srvStore();

// creates a markdown compatible report version of the current storage
const createReport = (storage) => {
    let rep = `\n# checklist ${storage.title}\n\n---\n`;

    for( let kat of Object.values(storage.checklist_items) ) {
        // checked items are left out if they are set to be blended out
        let items = kat.items.filter( item => !(storage.toggle_state && item.checked) );
        if( items.length === 0 ) continue;

        rep += `\n\n## ${kat.title}\n`;
        for( let item of items ) {
            rep += `\n - ${item.title} ${item.checked ? '(checked)' : ''}`;

            let text = contentToText(item.content);
            if( text ) rep += `\n   - ${text.replace(/\n/g, '\n     ')}`;
        }
    }
    return rep;
};

// plots the report into a _blank window
const create_checklist_printable = () => {
    let win = window.open();
    if( !win ) throw new Error('The printable output could not be opened, please allow popups for this page.');

    let pre = win.document.createElement('pre');
    pre.style.whiteSpace = 'pre-wrap';
    pre.textContent = createReport(srvstore.storage);
    win.document.body.appendChild(pre);
};

// imports the selected files one after another, the last imported list is shown afterwards
const uploadChecklists = async (input) => {
    let files = Array.from(input.files);
    input.value = ''; // the same file can be selected again

    let loaded = [];
    let failed = [];
    for( let file of files ) {
        try {
            await srvstore.import( sanitizeImport( JSON.parse( await file.text() ) ) );
            loaded.push(file.name);
        } catch (err) {
            console.error(err);
            failed.push(`${file.name} (${errorText(err)})`);
        }
    }

    if( loaded.length ) await renderAll();

    let message = [];
    if( loaded.length ) message.push(`Successfully loaded ${loaded.join(', ')}.`);
    if( failed.length ) message.push(`Could not be loaded: ${failed.join(', ')}.`);
    if( message.length ) showMessage( message.join(' '), failed.length ? 'danger' : 'success' );
};

const downloadChecklist = (name, type, data) => {
    let url = URL.createObjectURL( new Blob([data], { type }) );

    let a = h('a', { href: url, download: name, hidden: true });
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
};

document.addEventListener('DOMContentLoaded', () => runAction( async () => {
    // register the img resizer module for Quill
    Quill.register('modules/imgcanvas', ImageToCanvas);

    await srvstore.ready;

    renderChecklist();
    initActions();
    initDragDrop();
    showLoadError();
    await renderSelector();
}));
