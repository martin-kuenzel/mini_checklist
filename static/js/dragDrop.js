'use strict';
/**
    Moving of items by drag and drop (touch devices are supported by DragDropTouch.js)
*/
const initDragDrop = () => {

    let dragged = null; // the .ch_item being dragged

    // event targets can be text nodes
    const closest = (target, selector) => ( target instanceof Element ? target : target.parentElement )?.closest(selector) ?? null;

    // highlight the category an item would be dropped into
    const highlight = (category) => {
        document.querySelectorAll('.dragover').forEach( x => { if( x !== category ) x.classList.remove('dragover'); } );
        if( category ) category.classList.add('dragover');
    };

    // a long touch already moves the item by DragDropTouch.js: the browser must not start its own drag or menu as well
    const isTouchDragging = (event) => event.isTrusted && dragged?.isConnected;
    document.addEventListener('contextmenu', (event) => { if( isTouchDragging(event) ) event.preventDefault(); });

    document.addEventListener('dragstart', (event) => {
        if( isTouchDragging(event) ) return event.preventDefault();
        dragged = closest(event.target, '.ch_item');
        if( !dragged ) return;
        event.dataTransfer.setData('text/plain', ''); // needed by Firefox
        dragged.classList.add('dragged');
    });

    document.addEventListener('dragend', () => {
        if( dragged ) dragged.classList.remove('dragged');
        dragged = null;
        highlight(null);
    });

    document.addEventListener('dragover', (event) => {
        event.preventDefault(); // allow drop
        if( dragged ) highlight( closest(event.target, '.category') );
    });

    document.addEventListener('drop', (event) => {
        event.preventDefault(); // files would be opened by the browser otherwise

        let category = closest(event.target, '.category');
        let item = dragged;
        highlight(null);
        if( !item || !category ) return;

        // dropped on another item: move it after that one, else to the end of the category
        let target = closest(event.target, '.ch_item');
        if( target === item ) return;

        runAction( async () => {
            await srvstore.moveItem(
                item.closest('.category').dataset.kat, category.dataset.kat, item.dataset.item, target ? target.dataset.item : null
            );
            renderChecklist();
        });
    });
};
