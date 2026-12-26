# UK Family Budget

A budget and expense tracker for Android and Chrome that share the same figures. Start with [SETUP.md](SETUP.md).

- `web/`: the screens, used by both versions. `app.js` handles sign-in, storage and offline use.
- `android/`: the Android app and its home screen widget.
- `firestore.rules`: who may read the data. Only you.
- `.github/workflows/build.yml`: builds the Android app and puts the Chrome version online.

No budget figures are in this code. They live in your own Firebase project.

Includes Firebase JavaScript SDK (Apache 2.0), jsPDF (MIT) and the Inter typeface (SIL Open Font License).
