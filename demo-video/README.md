# Demo video

Makes `out/doorstep-demo.mp4`: about 2 minutes, 1920x1080, captions and no voiceover.

With the API and the app running (see `doorstep/README.md`), from the repository root:

```
node demo-video/record.mjs map
node demo-video/record.mjs research <lead-id>   # a restaurant not researched yet; this researches it for real
node demo-video/record.mjs handoff <lead-id>    # the same restaurant
node demo-video/record.mjs sources
node demo-video/build.mjs
```

`record.mjs` drives the app in Google Chrome at phone size and saves each clip, with the times of its key moments, in `out/raw`. `build.mjs` draws the captions and phone frames and cuts the clips together with ffmpeg. To change the wording or the pacing, edit `build.mjs` and run it again: nothing needs recording again.

- `handoff` needs a build of the app that has the owner's pitch deck. To record one clip against another copy of the app, set `APP_URL`, for example `APP_URL=http://localhost:3120`.
- The restaurant tapped on the map is named in `record.mjs` (`PILL`), and must be the one researched.
- The owner's name, number and email are made up, and `handoff` deletes that pitch from the app's data when it finishes.
- Recording needs Playwright's ffmpeg once: `npx playwright-core install ffmpeg`.
