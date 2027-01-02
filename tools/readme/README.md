# The README's pictures

Every picture in the README is the real app, signed in as a made-up golfer. Nobody in them is real. To take them again after
the app changed, from the repository root:

1. Install what the emulator checks need ([`tools/integration/README.md`](../integration/README.md)), and Python with Pillow.
   The films are taken with Microsoft Edge.
2. Start the made-up golfers and leave them running. `firebase.emulator.json` needs `"auth": { "port": 9099 }` as well.

   ```sh
   npx firebase emulators:exec --config firebase.emulator.json --only firestore,auth --project demo-handi "node tools/readme/demo.mjs"
   ```

3. When it says `READY`, in another terminal:

   ```sh
   node tools/readme/capture.mjs            # the screenshots; name some to take only those
   node tools/readme/motion.mjs live        # the films, one at a time: live, tour, analysis, golf
   node tools/readme/panels.mjs             # the panels around them, from panels.html
   python tools/readme/frames.py            # everything together, into docs/media
   ```

The words on the pictures are in `panels.html`. What a picture shows also has to be in its `alt` text in the README.
What is taken on the way is in `tools/readme/raw/`, which git ignores.
