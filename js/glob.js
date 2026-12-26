// create a unique key: timestamp + running counter (unique within this page) + random digits (unique across tabs)
const cKey = (() => {
    let counter = 0;
    const digits = (n, len) => String(n).padStart(len, '0');
    return () => `${Date.now()}${digits(counter++ % 100000, 5)}${digits(Math.floor(Math.random() * 10000), 4)}`;
})();

if (typeof module !== 'undefined') module.exports = { cKey };
