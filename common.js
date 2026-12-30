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
