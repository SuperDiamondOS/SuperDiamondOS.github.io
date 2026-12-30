# SuperDiamondOS.github.io

The web page of [SuperDiamondOS](https://github.com/SuperDiamondOS), the makers of the hobby operating system
[SDOS](https://github.com/SuperDiamondOS/SDOS): <https://superdiamondos.github.io>

| File | |
|---|---|
| `index.html` | the start page: how to build SDOS, and the source expansions |
| `desktop.png` | the picture on it |
| `project.html`, `project.js` | information and source code of one repository: `project.html?name=cpython`, or `name=SDOS` |
| `highlight.js` | colours for the source code |
| `common.js`, `style.css` | what the pages share |
| `404.html` | shown when a page does not exist |

GitHub Pages publishes what is on the `main` branch.

A new expansion on GitHub (`src-expansion-NAME`) appears on the page by itself, with its description from GitHub. To make it
selectable for the build commands, add it to the list `expansions` in `index.html`.

`project.html` asks GitHub for the README and the list of files while you look at it. GitHub allows 60 such requests per
hour from one address; a project takes two, and each Markdown file one, because GitHub renders it. Opening and
downloading other files does not count.

The answers are kept in the browser, in the table `requests` (`url`, `response`, `created`, `expires`) of the IndexedDB
database `github-api-cache`. For one hour they are used instead of asking GitHub. After that GitHub is asked again, and if
it does not answer or the 60 requests are used up, the old answer is shown. Answers older than 30 days are deleted.

## License

[GNU General Public License v3.0](LICENSE)
