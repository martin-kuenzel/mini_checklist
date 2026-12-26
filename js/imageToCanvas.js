'use strict';
/**
    Quill module: scales down images wider than options.width (default 128px)
*/
class ImageToCanvas {
    constructor(quill, options = {}) {
        this.quill = quill;
        this.width = options.width || 128;
        this.handled = new WeakSet();   // images that were already looked at

        quill.on('text-change', () => this.update());
    }

    update() {
        this.quill.root.querySelectorAll('img').forEach( img => {
            if( this.handled.has(img) ) return;
            this.handled.add(img);

            if( img.complete ) this.resize(img);
            else img.addEventListener('load', () => this.resize(img), { once: true });
        });
    }

    resize(img) {
        if( img.naturalWidth <= this.width ) return;

        let canvas = document.createElement('canvas');
        canvas.width = this.width;
        canvas.height = Math.max( 1, Math.round( img.naturalHeight * this.width / img.naturalWidth ) );
        canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);

        try {
            img.src = canvas.toDataURL('image/png');
        } catch (err) {
            // images of other sites can't be read by scripts, they keep their size
            console.warn('Image could not be resized', err);
        }
    }
}
