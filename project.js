// project.html?name=NAME: one expansion, or SDOS itself. #/FOLDER/FILE after it opens that place in the source browser.
"use strict";
const name = new URLSearchParams(location.search).get("name") || "", isSdos = name === "SDOS";
const repo = isSdos ? "SDOS" : "src-expansion-" + name;
const SHOW_MAX = 1 << 20;               // larger text files can only be downloaded
const VIEWS = {                         // all other files are shown as text, if they are text
    markdown: /\.(md|markdown)$/i,
    image: /\.(png|jpe?g|gif|bmp|ico|webp|svg)$/i,
    video: /\.(mp4|m4v|webm|ogv|mov)$/i,
    audio: /\.(wav|mp3|ogg|oga|flac|m4a|opus)$/i,
    pdf: /\.pdf$/i,
    font: /\.(ttf|otf|woff2?)$/i,
    none: /\.(ppm|sf2|avi|mkv|zip|jar|gz|xz|bz2|zst|7z|deb|iso|img|bin|elf|efi|o|a|so|dll|exe|class|pyc|dat|spv|der|dtb|fw|fnt)$/i,
};
const viewOf = path => Object.keys(VIEWS).find(v => VIEWS[v].test(path)) || "code";
const files = new Map();                // path -> {size}
const folders = new Map([["", []]]);    // path -> the paths in it

const encode = path => path.split("/").map(encodeURIComponent).join("/");
const raw = path => `https://raw.githubusercontent.com/SuperDiamondOS/${repo}/HEAD/${encode(path)}`;
const last = path => path.slice(path.lastIndexOf("/") + 1);
const size = n => n < 1024 ? n + " B" : n < 1 << 20 ? Math.ceil(n / 1024) + " KB" : (n / (1 << 20)).toFixed(1) + " MB";

const API = `https://api.github.com/repos/SuperDiamondOS/${repo}/`, TREE = API + "git/trees/HEAD?recursive=1", README = API + "readme";

// Says how old the oldest answer on this page is.
let oldest = Infinity, anyOld = false;
function age(answer) {
    oldest = Math.min(oldest, answer.created);
    anyOld ||= !!answer.old;
    $("age").textContent = `As it was on GitHub at ${clock(oldest)}. ` + (anyOld ? "GitHub gives nothing newer right now; you may have used up its 60 requests per hour. " : "");
    $("fresh").hidden = false;
    return answer.response;
}

const reason = e => e instanceof TypeError ? "GitHub cannot be reached." : e.message;

async function load(path) {
    const r = await fetch(raw(path));
    if (!r.ok) throw Error(`GitHub answered with error ${r.status}.`);
    return r.arrayBuffer();
}

// The text in these bytes, or null if they are something else.
function textOf(buffer) {
    const bytes = new Uint8Array(buffer);
    if (bytes.includes(0)) return null;
    try {
        return new TextDecoder("utf-8", {fatal: true}).decode(bytes);
    } catch {                           // an old text file, unless it has control characters
        return bytes.some(b => b < 9 || b > 13 && b < 27) ? null : new TextDecoder("windows-1252").decode(bytes);
    }
}

async function save(path, button) {
    button.disabled = true;
    try {
        const url = URL.createObjectURL(new Blob([await load(path)]));
        const a = make("a", "", document.body, {href: url, download: last(path)});
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 60000);
        flash(button, "Downloaded");
    } catch {
        flash(button, "Failed");
    }
    button.disabled = false;
}

// ---- source browser

function where(path) {
    const p = $("path"), parts = path ? path.split("/") : [];
    p.textContent = "";
    make("a", repo, p, {href: "#/"});
    parts.forEach((part, i) => {
        p.append(" / ");
        if (i === parts.length - 1) make("strong", part, p);
        else make("a", part, p, {href: "#/" + encode(parts.slice(0, i + 1).join("/"))});
    });
}

function showFolder(path) {
    const list = $("files");
    if (path) make("a", "../", make("li", "", list), {href: "#/" + encode(path.slice(0, Math.max(0, path.lastIndexOf("/"))))});
    const order = folders.get(path).sort((a, b) => folders.has(b) - folders.has(a) || a.localeCompare(b));
    for (const p of order) {
        const li = make("li", "", list), link = {href: "#/" + encode(p)};
        if (folders.has(p)) {
            make("a", last(p) + "/", li, link);
            continue;
        }
        const n = files.get(p).size, view = viewOf(p), large = n > SHOW_MAX && (view === "code" || view === "markdown"), shown = view !== "none" && !large;
        make(shown ? "a" : "span", last(p), li, shown ? link : {});
        make("span", size(n) + (shown ? "" : large ? ", too large to show" : ", cannot be shown"), li, {className: "small"});
        const b = make("button", "Download", li, {type: "button"});
        b.setAttribute("aria-label", "Download " + last(p));
        b.onclick = () => save(p, b);
    }
}

const NO_TEXT = "This is not a text file. You can download it.";
let blobUrl = "";
function blob(buffer, type) {           // an address for these bytes, until the next file is opened
    URL.revokeObjectURL(blobUrl);
    return blobUrl = URL.createObjectURL(new Blob([buffer], {type}));
}

// Each gives the element for a file.
const show = {
    async code(path) {
        const text = textOf(await load(path));
        if (text === null) throw Error(NO_TEXT);
        if (!text) throw Error("This file is empty.");
        const pre = document.createElement("pre");
        pre.append(highlight(text, path));
        return pre;
    },
    async markdown(path) {              // GitHub makes the HTML, as for the README
        const url = path === "README.md" ? README : `${API}contents/${encode(path)}`;
        const article = document.createElement("article");
        article.append(...tidy(age(await api(url, "application/vnd.github.html+json")), path, "file-"));
        return article;
    },
    async image(path) {
        const type = /svg$/i.test(path) ? "image/svg+xml" : "", i = Object.assign(new Image(), {src: blob(await load(path), type), alt: last(path)});
        await i.decode().catch(() => { throw Error("Your browser cannot show this picture. You can download it."); });
        return i;
    },
    async video(path) { return Object.assign(document.createElement("video"), {controls: true, src: raw(path)}); },
    async audio(path) { return Object.assign(document.createElement("audio"), {controls: true, src: raw(path)}); },
    async pdf(path) {
        const div = document.createElement("div"), src = blob(await load(path), "application/pdf");
        make("a", "Open it in a new tab", make("p", "", div), {href: src, target: "_blank"});
        make("iframe", "", div, {src, title: last(path)});
        return div;
    },
    async font(path) {
        const face = await new FontFace("shown-font", await load(path)).load(), div = document.createElement("div");
        document.fonts.forEach(f => f.family === "shown-font" && document.fonts.delete(f));
        document.fonts.add(face);
        div.className = "font";
        for (const line of ["The quick brown fox jumps over the lazy dog", "ABCDEFGHIJKLMNOPQRSTUVWXYZ", "abcdefghijklmnopqrstuvwxyz", "0123456789 !?&@#%()[]{}<>+-*/="]) make("p", line, div);
        return div;
    },
};

async function showFile(path, view = viewOf(path)) {
    const say = $("status"), other = $("other"), own = viewOf(path);
    $("download").onclick = () => save(path, $("download"));
    $("file").hidden = false;
    $("view").textContent = "";
    // Markdown and SVG are also text
    other.hidden = own !== "markdown" && !/\.svg$/i.test(path);
    other.textContent = view === "code" ? "Show Rendered" : "Show Source";
    other.onclick = () => showFile(path, view === "code" ? own : "code");
    if (view === "none") return say.textContent = NO_TEXT;
    if (files.get(path).size > SHOW_MAX && (view === "code" || view === "markdown")) return say.textContent = "This file is too large to show. You can download it.";
    say.textContent = "Loading ...";
    const mine = showing = {};
    let e, problem = "";
    try {
        e = await show[view](path);
    } catch (x) {
        problem = reason(x);
        if (view === "markdown" && mine === showing) {          // no requests left: at least the text
            await showFile(path, "code");
            if (mine !== showing && path === current && !$("status").textContent.startsWith("This")) $("status").textContent += `, as text. ${problem}`;
            return;
        }
    }
    if (mine !== showing) return;       // something else was opened meanwhile
    say.textContent = problem || size(files.get(path).size);
    if (e) $("view").replaceChildren(e);
}

let showing = null;
let current = null;
function open() {
    if (!location.hash.startsWith("#/") && current !== null) return;    // a heading, not a file
    let path = "";
    if (location.hash.startsWith("#/")) try { path = decodeURIComponent(location.hash.slice(2)).replace(/\/+$/, ""); } catch { /* a broken address: the first folder */ }
    current = path;
    where(path);
    showing = null;
    $("files").textContent = $("view").textContent = $("status").textContent = "";
    $("file").hidden = true;
    if (folders.has(path)) showFolder(path);
    else if (files.has(path)) showFile(path);
    else $("status").textContent = "There is no such file here.";
    if (location.hash.startsWith("#/")) $("source").scrollIntoView();
}

function addPath(path) {
    const up = path.slice(0, Math.max(0, path.lastIndexOf("/")));
    if (!folders.has(up)) { folders.set(up, []); addPath(up); }
    folders.get(up).push(path);
}

async function loadTree() {
    const tree = JSON.parse(age(await api(TREE)));
    for (const e of tree.tree) if (e.type === "blob") { files.set(e.path, {size: e.size}); addPath(e.path); }
    addEventListener("hashchange", open);
    open();
    if (tree.truncated) $("status").textContent = "GitHub did not send all files. The rest is on the GitHub page.";
}

// ---- information

// HTML that GitHub made from the Markdown file PATH: without active parts, and with links that work here. MARK goes in
// front of the names of headings, because two such texts can be on the page.
function tidy(html, path, mark) {
    const doc = new DOMParser().parseFromString(html, "text/html"), base = "https://x/" + encode(path);
    const local = to => decodeURIComponent(new URL(to, base).pathname).replace(/^\/|\/$/g, "");
    const elsewhere = to => /^[a-z][a-z0-9+.-]*:|^\/\//i.test(to);
    doc.querySelectorAll("script, style, link, meta, base, iframe, object, embed, form, svg").forEach(e => e.remove());
    doc.querySelectorAll("[style]").forEach(e => e.removeAttribute("style"));
    doc.querySelectorAll("[id]").forEach(e => e.id = mark + e.id);
    for (const a of doc.querySelectorAll("a[href]")) {
        const to = a.getAttribute("href");
        if (to.startsWith("#")) {       // a heading: go there, the address stays that of the file
            a.addEventListener("click", e => { e.preventDefault(); document.getElementById(`${mark}user-content-${to.slice(1)}`)?.scrollIntoView(); });
        } else if (!elsewhere(to)) {
            const p = local(to);
            a.setAttribute("href", files.has(p) || folders.has(p) ? "#/" + encode(p) : `${GITHUB}${repo}/blob/HEAD/${encode(p)}`);
        }
    }
    for (const i of doc.querySelectorAll("img[src]")) if (!elsewhere(i.getAttribute("src"))) i.src = raw(local(i.getAttribute("src")));
    return [...doc.body.childNodes].map(n => document.adoptNode(n));
}

async function loadReadme(tree) {
    const html = age(await api(README, "application/vnd.github.html+json"));
    await tree.catch(() => {});
    $("readme").replaceChildren(...tidy(html, "README.md", ""));
    const hash = location.hash, again = () => {     // the place that the address names has moved
        if (hash && hash === location.hash) document.getElementById(hash.startsWith("#/") ? "source" : hash.slice(1))?.scrollIntoView();
    };
    again();
    const pictures = [...$("readme").querySelectorAll("img")];
    if (pictures.length) Promise.allSettled(pictures.map(p => p.decode())).then(again);
}

async function loadNeeds(tree) {
    await tree;
    if (!files.has("expansion_requirements.txt")) return;
    const names = textOf(await load("expansion_requirements.txt")).split(/\s+/).filter(n => /^\w[\w.-]*$/.test(n));
    names.forEach((n, i) => { if (i) $("needs").append(", "); make("a", n, $("needs"), {href: projectPage(n)}); });
    $("needs").hidden = !names.length;
}

// ---- start

if (!/^\w[\w.-]*$/.test(name)) $("unknown").hidden = false;
else {
    document.title = "SDOS - " + (isSdos ? "Source code" : name);
    $("title").textContent = `[${name}]`;
    $("github").href = GITHUB + repo;
    $("zip").href = `${GITHUB}${repo}/archive/HEAD.zip`;
    $("zip").hidden = isSdos;
    $("all").hidden = !isSdos;
    $("get-title").textContent = isSdos ? "Download the source code" : "Add it to your SDOS source code (run this in the folder of SDOS)";
    $("c-get").textContent = isSdos ? `git clone ${GITHUB}SDOS.git sdos\ncd sdos` : clone(name);
    $("c-update").textContent = isSdos ? "git pull --ff-only" : `git -C src_expansions/${name} pull --ff-only`;
    document.querySelectorAll("#get ~ pre, #all pre").forEach(copyButton);
    $("project").hidden = false;
    $("refresh").onclick = () => expire(API).catch(() => {}).finally(() => location.reload());

    const tree = loadTree();
    tree.catch(e => $("status").textContent = reason(e));
    loadReadme(tree).catch(e => $("readme").textContent = reason(e));
    loadNeeds(tree).catch(() => {});
}
