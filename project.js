// project.html?name=NAME: one expansion, or SDOS itself. #/FOLDER/FILE after it opens that place in the source browser.
"use strict";
const name = new URLSearchParams(location.search).get("name") || "", isSdos = name === "SDOS";
const repo = isSdos ? "SDOS" : "src-expansion-" + name;
const SHOW_MAX = 1 << 20;               // larger files can only be downloaded
const NOT_TEXT = /\.(png|jpe?g|gif|bmp|ico|webp|ppm|ttf|otf|woff2?|sf2|wav|mp3|ogg|mp4|mov|avi|mkv|pdf|zip|jar|gz|xz|bz2|zst|7z|deb|iso|img|bin|elf|efi|o|a|so|dll|exe|class|pyc|dat|spv|der|dtb|fw|fnt)$/i;
const files = new Map();                // path -> {size}
const folders = new Map([["", []]]);    // path -> the paths in it

const encode = path => path.split("/").map(encodeURIComponent).join("/");
const raw = path => `https://raw.githubusercontent.com/SuperDiamondOS/${repo}/HEAD/${encode(path)}`;
const last = path => path.slice(path.lastIndexOf("/") + 1);
const size = n => n < 1024 ? n + " B" : n < 1 << 20 ? Math.ceil(n / 1024) + " KB" : (n / (1 << 20)).toFixed(1) + " MB";

async function api(path, accept) {
    const r = await fetch(`https://api.github.com/repos/SuperDiamondOS/${repo}/${path}`, {headers: {Accept: accept}});
    if (r.ok) return r;
    if (r.headers.get("X-RateLimit-Remaining") === "0") {
        const when = new Date(r.headers.get("X-RateLimit-Reset") * 1000).toLocaleTimeString([], {hour: "2-digit", minute: "2-digit"});
        throw Error(`GitHub allows only 60 requests per hour from one address. Try again after ${when}, or open the GitHub page.`);
    }
    throw Error(r.status === 404 ? "GitHub has no such project." : `GitHub answered with error ${r.status}.`);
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
        const n = files.get(p).size, shown = n <= SHOW_MAX && !NOT_TEXT.test(p);
        make(shown ? "a" : "span", last(p), li, shown ? link : {});
        make("span", size(n) + (shown ? "" : n > SHOW_MAX ? ", too large to show" : ", not text"), li, {className: "small"});
        const b = make("button", "Download", li, {type: "button"});
        b.setAttribute("aria-label", "Download " + last(p));
        b.onclick = () => save(p, b);
    }
}

async function showFile(path) {
    const say = $("status");
    $("download").onclick = () => save(path, $("download"));
    $("file").hidden = false;
    if (NOT_TEXT.test(path)) return say.textContent = "This is not a text file. You can download it.";
    if (files.get(path).size > SHOW_MAX) return say.textContent = "This file is too large to show. You can download it.";
    say.textContent = "Loading ...";
    let text, problem = "";
    try {
        text = textOf(await load(path));
    } catch (e) {
        problem = reason(e);
    }
    if (path !== current) return;       // something else was opened meanwhile
    if (text === null) problem = "This is not a text file. You can download it.";
    say.textContent = problem || (text ? size(files.get(path).size) : "This file is empty.");
    $("text").textContent = text || "";
    $("text").parentElement.hidden = !text;
}

let current = null;
function open() {
    if (!location.hash.startsWith("#/") && current !== null) return;    // a heading, not a file
    let path = "";
    if (location.hash.startsWith("#/")) try { path = decodeURIComponent(location.hash.slice(2)).replace(/\/+$/, ""); } catch { /* a broken address: the first folder */ }
    current = path;
    where(path);
    $("files").textContent = $("text").textContent = $("status").textContent = "";
    $("file").hidden = $("text").parentElement.hidden = true;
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
    const tree = await (await api("git/trees/HEAD?recursive=1", "application/vnd.github+json")).json();
    for (const e of tree.tree) if (e.type === "blob") { files.set(e.path, {size: e.size}); addPath(e.path); }
    addEventListener("hashchange", open);
    open();
    if (tree.truncated) $("status").textContent = "GitHub did not send all files. The rest is on the GitHub page.";
}

// ---- information

async function loadReadme(tree) {
    const html = await (await api("readme", "application/vnd.github.html+json")).text();
    await tree.catch(() => {});
    const doc = new DOMParser().parseFromString(html, "text/html");
    doc.querySelectorAll("script, style, link, meta, base, iframe, object, embed, form, svg").forEach(e => e.remove());
    doc.querySelectorAll("[style]").forEach(e => e.removeAttribute("style"));
    for (const a of doc.querySelectorAll("a[href]")) {
        const to = a.getAttribute("href");
        if (to.startsWith("#")) { a.setAttribute("href", "#user-content-" + to.slice(1)); continue; }
        if (/^[a-z][a-z0-9+.-]*:|^\/\//i.test(to)) continue;
        const path = decodeURIComponent(new URL(to, "https://x/").pathname).replace(/^\/|\/$/g, "");
        a.setAttribute("href", files.has(path) || folders.has(path) ? "#/" + encode(path) : `${GITHUB}${repo}/blob/HEAD/${encode(path)}`);
    }
    for (const i of doc.querySelectorAll("img[src]")) {
        const from = i.getAttribute("src");
        if (!/^[a-z]+:|^\/\//i.test(from)) i.setAttribute("src", raw(decodeURIComponent(new URL(from, "https://x/").pathname).slice(1)));
    }
    $("readme").replaceChildren(...doc.body.childNodes);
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

    const tree = loadTree();
    tree.catch(e => $("status").textContent = reason(e));
    loadReadme(tree).catch(e => $("readme").textContent = reason(e));
    loadNeeds(tree).catch(() => {});
}
