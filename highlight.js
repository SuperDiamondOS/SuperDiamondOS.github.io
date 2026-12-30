// Colours for source code: highlight(TEXT, PATH) gives a <code> element. It knows comments, strings, numbers and
// keywords, not the grammar of a language, so an unusual line can have a wrong colour. The text is never changed.
"use strict";
const HIGHLIGHT_MAX = 400000;           // characters; longer files stay plain, the browser would become slow

const END = "(?![\\s\\S])", DOUBLE = /"(?:[^"\\\n]|\\[\s\S])*"?/.source, SINGLE = /'(?:[^'\\\n]|\\[\s\S])*'?/.source;
const C_COMMENT = `\\/\\/[^\\n]*|\\/\\*[\\s\\S]*?(?:\\*\\/|${END})`, HASH_COMMENT = "(?<![^\\s;])#[^\\n]*";
const NUMBER = "\\b(?:0[xX][\\da-fA-F_]+|0[bB][01_]+|\\d[\\d_]*(?:\\.\\d+)?(?:[eE][+-]?\\d+)?)[a-zA-Z]{0,3}\\b", WORD = "[A-Za-z_$][\\w$]*";

// The parts are tried in this order at each place. A "word" gets a colour only if it is one of WORDS.
function language(parts, words = "", flags = "") {
    const source = Object.entries(parts).map(([k, v]) => `(?<${k}>${v})`).join("|");
    return {find: new RegExp(source, "gm" + flags), words: new Set(words.split(" ")), any: flags.includes("i")};
}

const LANGUAGES = {
    c: language({comment: C_COMMENT, meta: "^[ \\t]*#[ \\t]*\\w+", string: DOUBLE + "|" + SINGLE, number: NUMBER, word: WORD},
        "auto break case char const continue default do double else enum extern float for goto if inline int long register restrict return short signed sizeof static struct switch typedef union unsigned void volatile while bool true false NULL _Bool _Static_assert __attribute__ __asm__ asm class public private protected namespace template typename using virtual new delete this nullptr operator try catch throw constexpr override " +
        "u8 u16 u32 u64 i8 i16 i32 i64 s8 s16 s32 s64 usize size_t ssize_t uint8_t uint16_t uint32_t uint64_t int8_t int16_t int32_t int64_t uintptr_t " +
        "__kernel __global __local __constant kernel global local constant uniform varying in out vec2 vec3 vec4 mat4 PROVIDE KEEP SECTIONS ENTRY ALIGN OUTPUT_FORMAT OUTPUT_ARCH"),
    java: language({comment: C_COMMENT, string: `"""[\\s\\S]*?(?:"""|${END})|${DOUBLE}|${SINGLE}`, meta: "@\\w+", number: NUMBER, word: WORD},
        "abstract assert boolean break byte case catch char class const continue default do double else enum extends final finally float for if implements import instanceof int interface long native new null package private protected public record return sealed short static strictfp super switch synchronized this throw throws transient true false try var void volatile while yield"),
    js: language({comment: C_COMMENT, string: "`(?:[^`\\\\]|\\\\[\\s\\S])*`?|" + DOUBLE + "|" + SINGLE, number: NUMBER, word: WORD},
        "async await break case catch class const continue debugger default delete do else export extends false finally for from function get if import in instanceof let new null of return set static super switch this throw true try typeof undefined var void while yield"),
    python: language({comment: "#[^\\n]*", string: `\\b[rRbBfFuU]{0,2}(?:"""[\\s\\S]*?(?:"""|${END})|'''[\\s\\S]*?(?:'''|${END}))|"""[\\s\\S]*?(?:"""|${END})|'''[\\s\\S]*?(?:'''|${END})|${DOUBLE}|${SINGLE}`, meta: "^[ \\t]*@[\\w.]+", number: NUMBER, word: WORD},
        "and as assert async await break class continue def del elif else except False finally for from global if import in is lambda None nonlocal not or pass raise return self True try while with yield"),
    shell: language({comment: HASH_COMMENT, string: `"(?:[^"\\\\]|\\\\[\\s\\S])*"?|'[^']*'?`, meta: "\\$(?:\\w+|\\{[^}\\n]*\\}|[@*#?$!])", number: "(?<![\\w.-])\\d+\\b", word: WORD},
        "if then else elif fi for while until do done case esac in function return exit local export set unset shift source eval exec trap break continue echo cd test read"),
    make: language({comment: "#[^\\n]*", meta: "\\$(?:\\([^()\\n]*\\)|\\{[^}\\n]*\\}|[@<^*?+$])|^[\\w.%/$(){} -]+(?=:(?!=))", string: DOUBLE, word: WORD},
        "ifeq ifneq ifdef ifndef else endif include define endef export override if elseif endif set function endfunction foreach endforeach"),
    // Intel (;) and GNU (# at the start of a line, @ on ARM) comments
    asm: language({comment: `;[^\\n]*|${C_COMMENT}|^[ \\t]*#(?![ \\t]*(?:include|define|undef|if|ifdef|ifndef|elif|else|endif|error)\\b)[^\\n]*|(?<=[ \\t])@[ \\t][^\\n]*`, meta: "^[ \\t]*[#%]\\w+|^[ \\t]*[\\w.$@]+:", string: `"(?:[^"\\\\\\n]|\\\\.)*"?|'[^'\\n]*'`, number: "[$#]?" + NUMBER + "|\\b[\\da-fA-F]+h\\b", key: "^[ \\t]+[A-Za-z.][\\w.]*", word: WORD},
        "byte word dword qword ptr section global extern bits org equ db dw dd dq resb resw resd resq times default rel"),
    markup: language({comment: `<!--[\\s\\S]*?(?:-->|${END})`, key: "<[!/?]?[\\w:-]+|[/?]?>", string: `(?<==)(?:"[^"]*"|'[^']*')`, meta: "&#?\\w+;"}),
    css: language({comment: `\\/\\*[\\s\\S]*?(?:\\*\\/|${END})`, string: DOUBLE + "|" + SINGLE, key: "@[\\w-]+|![a-z]+", meta: "(?<=[{;]\\s*)[\\w-]+(?=\\s*:)", number: "#[\\da-fA-F]{3,8}\\b|-?\\b\\d*\\.?\\d+[a-z%]*"}),
    json: language({meta: `"(?:[^"\\\\\\n]|\\\\.)*"(?=\\s*:)`, string: DOUBLE, number: "-?" + NUMBER, word: WORD}, "true false null"),
    config: language({comment: "^[ \\t]*[;#][^\\n]*|(?<=[ \\t])#[ \\t][^\\n]*", meta: "^[ \\t]*\\[[^\\]\\n]*\\]|^[ \\t-]*[\\w.-]+(?=[ \\t]*[=:])", string: DOUBLE, number: "\\b\\d+\\b", word: WORD}, "true false yes no on off null"),
    batch: language({comment: "^[ \\t]*(?:rem\\b|::)[^\\n]*", string: DOUBLE, meta: "%[\\w~]+%?|^[ \\t]*:\\w+", word: WORD}, "echo set if not exist else goto call exit for in do errorlevel setlocal endlocal shift start cd off on", "i"),
};

const ENDINGS = {
    c: "c h cc cpp hpp cl cu cuh m metal ld inc t0 v y rc frag vert xbm", java: "java", js: "js mjs", python: "py", shell: "sh pl pm rb awk ph ac m4 envscr", make: "mak mk cmake",
    asm: "asm s mac", markup: "html htm xml svg xsd manifest", css: "css", json: "json", config: "ini conf cfg yml yaml toml shortcut files def gitignore gitattributes mailmap ffpreset", batch: "bat cmd",
};
const LANGUAGE_OF = new Map(Object.entries(ENDINGS).flatMap(([l, all]) => all.split(" ").map(e => [e, l])));

function languageOf(text, path) {
    const file = path.slice(path.lastIndexOf("/") + 1).toLowerCase();
    if (/^(makefile|makevars)/.test(file)) return "make";
    const first = /^#![^\n]*/.exec(text)?.[0] || "";
    if (first) return first.includes("python") ? "python" : first.includes("node") ? "js" : "shell";
    return file.includes(".") ? LANGUAGE_OF.get(file.replace(/\.in$/, "").split(".").pop()) : undefined;
}

function highlight(text, path) {
    const code = document.createElement("code"), l = LANGUAGES[languageOf(text, path)];
    if (!l || text.length > HIGHLIGHT_MAX) {
        code.textContent = text;
        return code;
    }
    let done = 0;
    for (const m of text.matchAll(l.find)) {
        const part = Object.keys(m.groups).find(k => m.groups[k] !== undefined);
        if (part === "word" && !l.words.has(l.any ? m[0].toLowerCase() : m[0])) continue;
        code.append(text.slice(done, m.index));
        const span = document.createElement("span");
        span.className = part === "word" ? "key" : part;
        span.textContent = m[0];
        code.append(span);
        done = m.index + m[0].length;
    }
    code.append(text.slice(done));
    return code;
}
