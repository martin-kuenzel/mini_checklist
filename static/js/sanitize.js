'use strict';
/**
    Sanitizing of user supplied HTML (the content of checklist items).
    Item content may come from imported files, so it must never reach the DOM or the DB unsanitized.
*/

// based on the DOMPurify defaults, extended by what the Quill editor and KaTeX produce
const SANITIZE_CONFIG = {
    USE_PROFILES: { html: true, mathMl: true, svg: true },
    ADD_TAGS: ['iframe', 'semantics', 'annotation'],
    ADD_ATTR: ['target', 'allowfullscreen', 'frameborder', 'encoding', 'data-value', 'data-checked'],
    FORBID_TAGS: ['form', 'input', 'button', 'select', 'option', 'textarea', 'style', 'dialog'],
    FORBID_ATTR: ['id', 'name'],     // could shadow elements of the app
    ALLOW_DATA_ATTR: false           // data-action etc. would trigger actions of the app
};

// returns the https version of an URL or null if it can't be used for a video
const videoUrl = (src) => {
    try {
        let url = new URL(src);
        if( url.protocol === 'http:' ) url.protocol = 'https:';
        return url.protocol === 'https:' ? url.href : null;
    } catch (err) { return null; }
};

// creates a sanitizing function (html) => clean html. purify is a DOMPurify instance used for nothing else
const createSanitizer = (purify) => {

    // iframes are only allowed as Quill video embeds
    purify.addHook('uponSanitizeElement', (node, data) => {
        if( data.tagName !== 'iframe' ) return;

        let src = videoUrl( node.getAttribute('src') );
        if( !src || !node.classList.contains('ql-video') ) {
            node.remove();
            return;
        }
        node.setAttribute('src', src);
        node.textContent = '';
    });

    purify.addHook('afterSanitizeAttributes', (node) => {
        if( node.hasAttribute('target') ) node.setAttribute('rel', 'noopener noreferrer');
    });

    return (html) => purify.sanitize( String(html ?? ''), SANITIZE_CONFIG );
};

let sanitizer = null;
const sanitizeHtml = (html) => {
    if( !sanitizer ) sanitizer = createSanitizer( DOMPurify(window) );
    return sanitizer(html);
};

// sanitizes all item contents of a parsed checklist file in place (the file's structure is validated by the store)
const sanitizeImport = (data) => {
    for( let kat of Object.values( data?.checklist_items ?? {} ) ) {
        if( !Array.isArray(kat?.items) ) continue;
        for( let item of kat.items ) {
            if( item?.content ) item.content = sanitizeHtml(item.content);
        }
    }
    return data;
};

// parses HTML into a separate document, where nothing is loaded or executed
const parseContent = (html) => new DOMParser().parseFromString( sanitizeHtml(html), 'text/html' ).body;

// is there anything to see in an item's content?
const hasContent = (html) => {
    if( !html ) return false;
    let body = parseContent(html);
    return body.textContent.trim().length > 0 || body.querySelector('img, iframe, .ql-formula') !== null;
};

// plain text version of an item's content
const contentToText = (html) => {
    if( !html ) return '';
    let body = parseContent(html);
    body.querySelectorAll('.ql-formula').forEach( x => { x.textContent = x.getAttribute('data-value') ?? ''; } );
    body.querySelectorAll('br').forEach( x => x.replaceWith('\n') );
    body.querySelectorAll('p, li, pre, blockquote, h1, h2, h3, h4, h5, h6').forEach( x => {
        if( !x.textContent.endsWith('\n') ) x.append('\n');
    });
    return body.textContent.replace(/\uFEFF/g, '').trim();
};

if (typeof module !== 'undefined') module.exports = { createSanitizer, sanitizeHtml, sanitizeImport, hasContent, contentToText };
