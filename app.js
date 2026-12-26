const path = require("path");
const express = require("express");

const STATIC_DIR = path.join(__dirname, "static");
const START_PAGE = "/checklist.html";

const CSP = [
    "default-src 'self'",
    "script-src 'self' https://cdn.jsdelivr.net",
    "style-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net",
    "font-src 'self' data: https://cdn.jsdelivr.net",
    "img-src 'self' data: blob: https:",
    "frame-src https:",
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
    "frame-ancestors 'none'",
].join("; ");

function securityHeaders(req, res, next) {
    res.set({
        "Content-Security-Policy": CSP,
        "X-Content-Type-Options": "nosniff",
        // YouTube embeds need a referrer, so do not use no-referrer here
        "Referrer-Policy": "strict-origin-when-cross-origin",
    });
    next();
}

// A browser navigating to a page, as opposed to a request for an asset.
function isPageNavigation(req) {
    return (req.get("Accept") || "").includes("text/html") && path.extname(req.path) === "";
}

function createApp() {
    const app = express();
    app.disable("x-powered-by");

    app.use(securityHeaders);
    app.get("/", (req, res) => res.redirect(START_PAGE));
    app.use(express.static(STATIC_DIR));

    app.get("/{*path}", (req, res, next) => {
        if (!isPageNavigation(req)) return next();
        res.vary("Accept").redirect(START_PAGE);
    });

    app.use((req, res) => {
        res.status(404).type("text").send("Not found");
    });

    // Never expose stack traces (express does by default outside of production).
    app.use((err, req, res, next) => {
        if (res.headersSent) return next(err);
        const status = err.status >= 400 && err.status < 500 ? err.status : 500;
        if (status === 500) console.error(err);
        res.status(status).type("text").send(status === 500 ? "Internal server error" : "Bad request");
    });

    return app;
}

module.exports = { createApp, CSP };
