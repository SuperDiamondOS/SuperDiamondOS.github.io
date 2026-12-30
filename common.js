// What index.html and project.html both need.
"use strict";
const GITHUB = "https://github.com/SuperDiamondOS/";
const $ = id => document.getElementById(id);
const clone = name => `git clone ${GITHUB}src-expansion-${name}.git src_expansions/${name}`;
const projectPage = name => "project.html?name=" + encodeURIComponent(name);

function make(tag, text, into, more) {
    const e = Object.assign(document.createElement(tag), {textContent: text}, more);
    into.append(e);
    return e;
}

// A button that shows TEXT for two seconds, then its own text again.
function flash(button, text) {
    button.dataset.text ||= button.textContent;
    button.textContent = text;
    clearTimeout(button.timer);
    button.timer = setTimeout(() => button.textContent = button.dataset.text, 2000);
}

function copyButton(pre) {
    const code = pre.querySelector("code"), b = document.createElement("button");
    b.type = "button";
    b.textContent = "Copy";
    b.onclick = async () => {
        try {
            await navigator.clipboard.writeText(code.textContent);
            flash(b, "Copied");
        } catch {                       // not allowed: select it, so that Ctrl+C works
            getSelection().selectAllChildren(code);
            flash(b, "Press Ctrl+C");
        }
    };
    pre.after(b);
}

// ---- answers of GitHub's API, kept in the browser

const FRESH = 60 * 60 * 1000;           // for one hour GitHub is not asked again
const KEEP = 30 * 24 * FRESH;           // older answers are still there for when GitHub does not answer, this long

const database = new Promise((done, failed) => {
    const r = indexedDB.open("github-api-cache", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("requests", {keyPath: "url"}).createIndex("created", "created");     // url, response, created, expires
    r.onsuccess = () => done(r.result);
    r.onerror = () => failed(r.error);
});
database.catch(() => {});               // some private windows have none: then every page asks GitHub

// Runs WORK with the table and gives the result of the request that it returns.
async function requests(mode, work) {
    const t = (await database).transaction("requests", mode);
    return new Promise((done, failed) => {
        const r = work(t.objectStore("requests"));
        t.oncomplete = () => done(r?.result);
        t.onabort = () => failed(t.error);
    });
}

const clock = time => new Date(time).toLocaleString([], {dateStyle: "medium", timeStyle: "short"});

async function ask(url, accept) {
    const r = await fetch(url, {headers: {Accept: accept}});
    if (r.ok) return r.text();
    const e = Error(r.status === 404 ? "GitHub has no such project." : `GitHub answered with error ${r.status}.`);
    e.gone = r.status === 404;
    if (r.headers.get("X-RateLimit-Remaining") === "0") {
        e.message = `GitHub allows only 60 requests per hour from one address. Try again after ${clock(r.headers.get("X-RateLimit-Reset") * 1000)}, or open the GitHub page.`;
    }
    throw e;
}

// The answer to URL: {response, created, old}. OLD is set if it has expired, but GitHub does not give a new one.
async function api(url, accept = "application/vnd.github+json") {
    const known = await requests("readonly", t => t.get(url)).catch(() => null);
    if (known && known.expires > Date.now()) return known;
    let response;
    try {
        response = await ask(url, accept);
    } catch (e) {
        if (!known || e.gone) throw e;
        return {...known, old: true};
    }
    const created = Date.now(), entry = {url, response, created, expires: created + FRESH};
    await requests("readwrite", t => {
        t.put(entry);
        t.index("created").openCursor(IDBKeyRange.upperBound(created - KEEP)).onsuccess = e => {
            const c = e.target.result;
            if (c) { c.delete(); c.continue(); }
        };
    }).catch(() => {});                 // no database, or it is full
    return entry;
}

// For everything below the address START, GitHub is asked again next time. The answers stay, in case it does not give new ones.
const expire = start => requests("readwrite", t => {
    t.openCursor(IDBKeyRange.bound(start, start + "\uffff")).onsuccess = e => {
        const c = e.target.result;
        if (c) { c.update({...c.value, expires: 0}); c.continue(); }
    };
});
