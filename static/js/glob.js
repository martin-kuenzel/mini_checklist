// encode html_entities (similar to php)
const html_enc = (str) => {
    return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

// create a unique key: timestamp + running counter (unique within this page) + random digits (unique across tabs)
const cKey = (() => {
    let counter = 0;
    const digits = (n, len) => String(n).padStart(len, '0');
    return () => `${Date.now()}${digits(counter++ % 100000, 5)}${digits(Math.floor(Math.random() * 10000), 4)}`;
})();

if (typeof module !== 'undefined') module.exports = { html_enc, cKey };
