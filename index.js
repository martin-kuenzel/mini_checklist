const { createApp } = require("./app");

const DEFAULT_PORT = 4242;
const SHUTDOWN_TIMEOUT_MS = 5000;

function fail(message) {
    console.error(message);
    process.exit(1);
}

function parsePort(value) {
    if (!value) return DEFAULT_PORT;
    if (!/^\d+$/.test(value) || Number(value) > 65535) {
        fail(`Invalid PORT "${value}": expected a number between 0 and 65535`);
    }
    return Number(value);
}

const port = parsePort(process.env.PORT);
const host = process.env.HOST || undefined; // undefined: listen on all interfaces

const server = createApp().listen(port, host);

server.on("listening", () => {
    console.log(`Server listening on ${host ? `host ${host}, ` : ""}port ${server.address().port}`);
});

server.on("error", (err) => {
    if (err.code === "EADDRINUSE") fail(`Port ${port} is already in use`);
    fail(`Server error: ${err.message}`);
});

function shutdown() {
    server.close(() => process.exit(0));
    server.closeIdleConnections();
    setTimeout(() => server.closeAllConnections(), SHUTDOWN_TIMEOUT_MS).unref();
}

process.once("SIGINT", shutdown);
process.once("SIGTERM", shutdown);
