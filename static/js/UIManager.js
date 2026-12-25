'use strict';
/**
    The UI Management functions: everything the user can do with the current checklist.
    Elements call them by their data-action attribute (see the end of this file).
*/

const errorText = (err) => err?.message || String(err);

// opens or closes one of the edit forms, all others get closed
const toggleForm = (form) => {
    document.querySelectorAll('.edit-form').forEach( x => { if( x !== form ) x.hidden = true; } );
    form.hidden = !form.hidden;
    if( !form.hidden ) form.querySelector('input').focus();
};

// value of a title input, which must not be empty
const readTitle = (input) => {
    let title = input.value.trim();
    if( title ) return title;
    input.focus();
    throw new Error('The title cannot be empty !');
};

// All actions get the element with the data-action attribute and, if it belongs to one, the category and item.
// Errors (also rejected promises) are shown to the user by runAction.
const actions = {
    'message-close': hideMessage,

    'title-edit': () => {
        byId('title_input').value = srvstore.storage.title;
        toggleForm( byId('title_ed') );
    },
    'title-save': async () => {
        await srvstore.setTitle( readTitle( byId('title_input') ) );
        await renderAll();
    },

    // resetting of the current checklist to the DEFAULT content
    'list-reset': async () => {
        if( !confirm(`Reset "${srvstore.storage.title}" to the default content? All of its items will be lost.`) ) return;
        await srvstore.reset();
        await renderAll();
    },
    'list-delete': async () => {
        if( !confirm(`Delete the list "${srvstore.storage.title}"?`) ) return;
        await srvstore.remove();
        await renderAll();
    },
    'list-duplicate': async () => {
        await srvstore.duplicate();
        await renderAll();
    },
    'list-select': async (el) => {
        await srvstore.select(el.value);
        await renderAll();
        showLoadError();
    },
    'list-printable': () => create_checklist_printable(),
    'list-download': () => downloadChecklist(
        `checklist_${srvstore.appKey}_${Date.now()}.json`, 'application/json', JSON.stringify(srvstore.storage)
    ),
    'list-upload': () => byId('file_upload').click(),
    'list-upload-files': (el) => uploadChecklists(el),

    'toggle-checked': async (el) => {
        await srvstore.setToggleState(el.checked);
        renderToggleState();
    },

    // remember the opened category
    'category-open': (el, kat) => srvstore.setRegister(kat),
    'category-add': async (el, kat) => {
        let newKat = await srvstore.addCategory(kat);
        await srvstore.setRegister(newKat);
        renderChecklist();
    },
    'category-delete': async (el, kat) => {
        await srvstore.delCategory(kat);
        renderChecklist();
    },
    'category-rename': (el, kat) => {
        let form = el.closest('.category').querySelector('.category-form');
        form.querySelector('input').value = srvstore.storage.checklist_items[kat].title;
        toggleForm(form);
    },
    'category-rename-save': async (el, kat) => {
        await srvstore.renameCategory( kat, readTitle( el.closest('.category-form').querySelector('input') ) );
        renderChecklist();
    },

    'item-add': async (el, kat) => {
        await srvstore.addItem(kat);
        renderChecklist();
    },
    'item-delete': async (el, kat, id) => {
        await srvstore.delItem(kat, id);
        renderChecklist();
    },
    'item-check': async (el, kat, id) => {
        await srvstore.toggleCheck(kat, id);
        showItemChecked( el.closest('.ch_item'), srvstore.getItem(kat, id).checked === true );
    },
    'item-edit': (el, kat, id) => {
        let wrap = el.closest('.item-wrap');
        if( !wrap.querySelector('.item-editor') ) wrap.append( createItemEditor( srvstore.getItem(kat, id) ) );
        toggleForm( wrap.querySelector('.item-editor') );
    },
    'item-edit-cancel': (el) => el.closest('.item-editor').remove(),
    'item-edit-save': async (el, kat, id) => {
        let editor = el.closest('.item-editor');
        let title = readTitle( editor.querySelector('.item_title') );
        let content = sanitizeHtml( editor.querySelector('.ql-editor').innerHTML );
        await srvstore.renameItem(kat, id, title, content);
        renderChecklist();
    }
};

const showLoadError = () => {
    if( srvstore.loadError ) showMessage(`The list could not be loaded: ${errorText(srvstore.loadError)}`);
};

// runs a function and shows its errors to the user
const runAction = async (fn) => {
    try {
        await fn();
    } catch (err) {
        console.error(err);
        showMessage( errorText(err) );
    }
};

const handleAction = (el) => {
    let kat = el.closest('[data-kat]')?.dataset.kat;
    let id = el.closest('.item-wrap')?.querySelector('.ch_item').dataset.item;
    return runAction( () => actions[el.dataset.action](el, kat, id) );
};

// buttons react on click, form fields on change
const initActions = () => {
    const isField = (el) => el.matches('input, select');

    document.addEventListener('click', (event) => {
        let el = event.target.closest('[data-action]');
        if( el && !isField(el) ) handleAction(el);
    });
    document.addEventListener('change', (event) => {
        let el = event.target.closest('[data-action]');
        if( el && isField(el) ) handleAction(el);
    });
};
