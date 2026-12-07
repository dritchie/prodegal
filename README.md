# ProDeGal: Procedural Design Gallery

An adaptive gallery of static procedural art. Like or pass on images, then generate a new collection informed by your choices.

The app lives in [art-gallery](art-gallery/README.md). Run locally:

```sh
cd art-gallery
npm start
```

Open http://localhost:5173. Run `npm test` inside `art-gallery` for preference-model checks.

The `art-gallery` directory belongs to this repository. Deploy completed changes to the existing Site unless explicitly told otherwise, using a separate temporary Sites checkout; see [AGENTS.md](AGENTS.md). The application is dependency-free HTML, CSS, and JavaScript.

The separate [graph viewer](graph-viewer/README.md) displays procedural programs as selectable nodes with live output previews. Its source lives in the sibling `graph-viewer/` folder.
