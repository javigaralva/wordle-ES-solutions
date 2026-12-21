# wordle-ES-solutions
All the solutions of the Wordle ES edition

## Updating solutions and dictionaries

The sync scripts consume the generated JSON files from
[`fetch-wordle-solutions`](https://github.com/javigaralva/fetch-wordle-solutions);
they do not duplicate or run that repository's decoder.

To run the scripts locally, check out `fetch-wordle-solutions` and pass its
directory as the source argument:

```sh
npm ci
npm run sync:solutions -- /path/to/fetch-wordle-solutions
npm run sync:dictionaries -- /path/to/fetch-wordle-solutions
npm test
```

`sync:solutions` fills missing entries in the normal and accent solution files
only through each mode's current game ID. Existing entries are retained;
conflicting words stop the sync with an error. `sync:dictionaries` updates only
dictionary lengths 3–7, which are provided by the source repository. Dictionaries
8–11 are left unchanged.

The hourly GitHub Actions workflow also performs both syncs. To enable its
read-only checkout of the private source repository, add an Actions repository
secret named `FETCH_WORDLE_SOLUTIONS_TOKEN` with a fine-grained personal access
token limited to `javigaralva/fetch-wordle-solutions` and **Contents: read-only**
permission. Without the secret, the workflow warns and skips source sync while
continuing to run the existing solver.
