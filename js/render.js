'use strict';
/**
    Building of the UI from the current storage. User actions are handled in UIManager.js
*/

const byId = (id) => document.getElementById(id);

// creates an element: attributes with the value null or false are left out, texts are never parsed as HTML
const h = (tag, attributes = {}, ...children) => {
    let node = document.createElement(tag);
    for( let [name, value] of Object.entries(attributes) ) {
        if( value === null || value === false ) continue;
        node.setAttribute( name, value === true ? '' : value );
    }
    node.append(...children);
    return node;
};

const button = (label, style, action) =>
    h('button', { type: 'button', class: `btn btn-sm ${style}`, 'data-action': action }, label);

const isDefaultList = () => srvstore.appKey === DEFAULT_APP_KEY;

// shows a message on top of the page, which stays until it is closed or replaced
const showMessage = (text, type = 'danger') => {
    byId('message').className = `alert alert-${type}`;
    byId('message_text').textContent = text;
    byId('message').hidden = false;
};
const hideMessage = () => { byId('message').hidden = true; };

const QUILL_TOOLBAR = [
    ['bold', 'italic', 'underline', 'strike'],        // toggled buttons
    ['blockquote', 'code-block'],
    [{ 'color': [] }, { 'background': [] }],          // dropdown with defaults from theme

    [{ 'list': 'ordered'}, { 'list': 'bullet' }],
    [{ 'indent': '-1'}, { 'indent': '+1' }],          // outdent/indent
    [{ 'direction': 'rtl' }],                         // text direction

    [{ 'size': ['small', false, 'large', 'huge'] }],  // custom dropdown
    [{ 'header': [1, 2, 3, 4, 5, 6, false] }],

    [{ 'font': [] }],
    [{ 'align': [] }],

    ['formula',{ 'script': 'sub'}, { 'script': 'super' }], // formulas, superscript/subscript

    ['clean'],                                        // remove formatting button

    ['link'], ['video','image']                       // add links, video embeds, and images
];

// creates the editor of an item (only done when it is opened for the first time)
const createItemEditor = (item) => {
    let content = h('div', { class: 'editor-content' });
    content.innerHTML = sanitizeHtml(item.content);

    let editor = h('div', { class: 'edit-form item-editor border p-2 m-2', hidden: true },
        h('div', { class: 'pl-2 pr-2 mb-2' },
            h('input', { class: 'item_title form-control', type: 'text', placeholder: 'the items title (required)', value: item.title })
        ),
        h('div', { class: 'pl-2 pr-2 mb-2' }, content),
        h('div', { class: 'd-block p-2' },
            button('cancel', 'btn-info', 'item-edit-cancel'), ' ',
            button('save', 'btn-danger', 'item-edit-save')
        )
    );

    new Quill(content, {
        modules: {
            formula: true,  // Include the formula module (important!)
            toolbar: QUILL_TOOLBAR,
            syntax: true,
            imgcanvas: {}
        },
        placeholder: 'Add some further description here [optional] ...',
        theme: 'snow'
    });
    return editor;
};

// set the checked state of an item's element
const showItemChecked = (el, checked) => {
    el.classList.toggle('vis', checked);
    let indicator = el.querySelector('.item-indicator');
    indicator.setAttribute('aria-pressed', checked);
    indicator.firstElementChild.className = `far ${checked ? 'fa-check-circle' : 'fa-times-circle'}`;
};

const renderItem = (item) => {
    let el = h('div', { class: 'ch_item', 'data-item': item.id },
        h('div', { class: 'noselect d-flex pl-1 mb-1' },
            h('button', { type: 'button', class: 'item-indicator m-2 p-0', 'data-action': 'item-check', 'aria-label': 'checked' }, h('i')),
            h('label', { class: 'flex-grow-1 align-self-center ml-1 mb-1', draggable: 'true', 'data-action': 'item-check' },
                item.title,
                hasContent(item.content) ? h('small', {}, h('span', { class: 'badge badge-success ml-2 p-1' }, 'has content')) : ''
            ),
            button('--', 'btn-danger ml-1', 'item-delete'),
            button('edit', 'btn-warning ml-1', 'item-edit')
        )
    );
    showItemChecked( el, item.checked === true );
    return h('div', { class: 'item-wrap' }, el);
};

const renderCategory = (kat, category, isOpen) =>
    h('div', { class: 'card category', 'data-kat': kat },
        h('div', { class: 'card-header' },
            h('h2', { class: 'd-flex' },
                h('button', {
                    type: 'button', class: 'flex-grow-1 text-left btn btn-link', 'data-action': 'category-open',
                    'data-toggle': 'collapse', 'data-target': `#collapse${kat}`, 'aria-expanded': String(isOpen), 'aria-controls': `collapse${kat}`
                }, category.title),
                button('++', 'btn-success m-1', 'category-add'),
                button('--', 'btn-danger m-1', 'category-delete'),
                button('rename', 'btn-warning m-1', 'category-rename')
            ),
            h('div', { class: 'edit-form category-form border p-2 pr-4 m-2', hidden: true },
                h('input', { class: 'form-control m-2', type: 'text' }),
                h('div', { class: 'd-block pl-2' },
                    button('cancel', 'btn-info', 'category-rename'), ' ',
                    button('save', 'btn-danger', 'category-rename-save')
                )
            )
        ),
        h('div', { id: `collapse${kat}`, class: `collapse ${isOpen ? 'show' : ''}`, 'data-parent': '#accordionChecklist' },
            h('div', { class: 'card-body p-2' }, ...category.items.map(renderItem) ),
            h('div', { class: 'btn-toolbar border-top' },
                h('div', { class: 'p-2' }, button('++', 'btn-success', 'item-add'))
            )
        )
    );

// blend out checked items if wanted
const renderToggleState = () => {
    let state = srvstore.storage.toggle_state === true;
    byId('vis_toggle').checked = state;
    byId('checklist').classList.toggle('blend-checked', state);
};

// draw the current checklist
const renderChecklist = () => {
    let storage = srvstore.storage;

    document.title = storage.title;
    byId('checklist_title').textContent = storage.title;
    byId('title_ed').hidden = true;

    // the DEFAULT list gets a hint and can't be renamed or deleted
    byId('no_default_hint').hidden = !isDefaultList();
    document.querySelectorAll('.no_default').forEach( x => { x.hidden = isDefaultList(); } );

    // open the last used category or else the first one
    let kats = Object.keys(storage.checklist_items);
    let open = kats.find( kat => `collapse${kat}` === storage.id_showRegister ) ?? kats[0];

    byId('checklist').replaceChildren(
        h('div', { class: 'accordion', id: 'accordionChecklist' },
            ...kats.map( kat => renderCategory(kat, storage.checklist_items[kat], kat === open) )
        )
    );
    renderToggleState();
};

// fill the selector with all saved checklists
const renderSelector = async () => {
    let lists = await srvstore.list();
    byId('saved_checklists').replaceChildren(
        ...lists.map( ({ key, title }) =>
            h('option', { value: key, class: key === DEFAULT_APP_KEY ? 'bg-warning font-weight-bold' : null }, title)
        )
    );
    byId('saved_checklists').value = srvstore.appKey;
};

const renderAll = async () => {
    renderChecklist();
    await renderSelector();
};
