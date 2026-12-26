// Builds the static version for GitHub Pages (npm run build:pages) from static/ into dist/.
const fs = require("node:fs");
const path = require("node:path");
const { CSP } = require("../app");

const ROOT = path.join(__dirname, "..");
const STATIC_DIR = path.join(ROOT, "static");
const DIST_DIR = path.join(ROOT, "dist");

// GitHub Pages sends no headers of our own, so the policies of app.js go into meta tags.
// frame-ancestors is not allowed there: browsers ignore it and log an error.
const META_CSP = CSP.split("; ").filter((directive) => !directive.startsWith("frame-ancestors")).join("; ");
const POLICIES = `<meta http-equiv="Content-Security-Policy" content="${META_CSP}">
	<meta name="referrer" content="strict-origin-when-cross-origin">`;

const REDIRECT_PAGE = `<!DOCTYPE html>
<html lang="en">
<head>
	<meta charset="UTF-8">
	${POLICIES}
	<meta http-equiv="refresh" content="0; url=./">
	<title>Checklist</title>
</head>
<body><a href="./">Checklist</a></body>
</html>
`;

// The policies only apply to what follows them, so they have to come right after the charset.
function addPolicies(html) {
    const parts = html.split(/(<meta charset="[^"]*">)/i);
    if (parts.length !== 3) throw new Error("checklist.html: expected exactly one <meta charset> to insert the CSP after");
    const [before, charset, after] = parts;
    return `${before}${charset}\n\t${POLICIES}${after}`;
}

// Replaces outDir completely.
function buildPages(outDir = DIST_DIR) {
    const index = addPolicies(fs.readFileSync(path.join(STATIC_DIR, "checklist.html"), "utf8"));

    fs.rmSync(outDir, { recursive: true, force: true });
    fs.cpSync(STATIC_DIR, outDir, { recursive: true });
    fs.writeFileSync(path.join(outDir, "index.html"), index);
    fs.writeFileSync(path.join(outDir, "checklist.html"), REDIRECT_PAGE);
    fs.writeFileSync(path.join(outDir, ".nojekyll"), "");
    return outDir;
}

if (require.main === module) console.log(`Built ${buildPages()}`);

module.exports = { buildPages, addPolicies };
