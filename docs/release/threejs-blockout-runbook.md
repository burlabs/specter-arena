# Three.js spike and T07 blockout: installed-Crew check (owner)

Status: PENDING (owner). One sitting covers the FP-38 spike (T06) and the FP-39 blockout (T07). It replaces running `docs/release/threejs-spike-runbook.md` on its own; the spike steps are steps 5 to 9 below. The agent cannot run these steps: `kirocrew app install`, `enable`, `update` and `token` refuse an agent shell ("could not verify this process as the local owner"). The agent's own measurements used a throwaway Crew home and are recorded in the FP-39 PR 2 description; they do not replace this check on the installed app.

Give each step's result as pass or fail plus anything odd.

1. Record `kirocrew --version` and the Electron and Chrome versions (Crew About or Help menu). Expected: `kirocrew 0.15.0` or newer.
2. Back up app data and note the current source commit: `cp -R ~/.kiro/crew/apps/specter-arena/data ~/specter-arena-data-backup` and `cat ~/.kiro/crew/apps/specter-arena/installed.json`. Write down `sourceCommit`.
3. Build the spike in a scratch clone, never in the installed folder: `git clone https://github.com/burlabs/specter-arena /tmp/specter-spike && cd /tmp/specter-spike && git checkout main && npm ci && npm run build:spike`. Expected: `ui/dist/index.mjs` of about 1.2 MB (a normal build is under 380 KB; this one is large on purpose).
4. Install it: `kirocrew app update specter-arena --source /tmp/specter-spike`. Enable the app and open Specters of the Abyss. Expected: the app looks exactly as before (flag off).
5. In the app's DevTools console run `localStorage.setItem('specter-arena:three-spike:v1','{"v":1,"on":true}')` and reload. Expected: two dashed panels under the Arena: "Three.js blockout (developer only)" and "Three.js spike (developer only)".
6. Spike panel (FP-38). Report: WebGL2 yes or no; the renderer string (a software renderer is a fail); texture result; model result with its fetch status; the CSP probes and violations; the frame-time line.
7. In a terminal, with `<port>` from the Crew URL: `for f in test-fixture.glb test-fixture.glb.json; do curl -s -o /dev/null -w "$f %{http_code} %{content_type}\n" http://127.0.0.1:<port>/apps/specter-arena/ui/spike/$f; done; curl -s -o /dev/null -w "png %{http_code} %{content_type}\n" http://127.0.0.1:<port>/apps/specter-arena/ui/summoning/abyssal-summoning-strip.png`. Expected: `403 application/json; charset=utf-8`, `200 application/json`, `200 image/png`.
8. Press the first "Select <id>" button in the spike panel (a Bot of the Arena above) and click a cube. Expected: the panel shows the selected id. The cubes are the Arena's real Bots and tasks.
9. Resize the window and navigate away and back five times. Expected: no console error, frame time does not grow, the Arena works.
10. Blockout panel (FP-39). Expected: a purple ground, a darker river, a lane crossing it on a raised bridge, a round clearing, and four cones (two teal, two pink). Report WebGL2 and the renderer string from its readout.
11. Press "Measure frame time" in the blockout panel. Report the line. Expected: interval average near 16.7 ms on a 60 Hz display, no growth on a second press.
12. Press "Zoom in" four times, then "Pan left" twice. Expected: the view zooms and moves, the yellow outline on the minimap shrinks and moves with it, and "Fit" returns the full view.
13. Drag the scene with the mouse, then scroll the wheel over it. Expected: drag pans, the wheel zooms about the pointer, and neither scrolls the Crew page while the pointer is over the scene.
14. Press "Inspector". Expected: a side panel opens, the scene narrows but keeps the same view of the world; press again and it closes.
15. Click inside the minimap. Expected: the camera centres on that spot once zoomed in.
16. In the Arena above, press "List". Expected: the Specter list opens as before.
17. Resize the window narrow and wide twice. Expected: the scene refits, markers stay on the same ground spots, no console error.
18. Scene frame (FP-42, pending owner). In the blockout readout, find "Arena frame". Expected: it names the number of Bots and tasks the Arena shows and "live frame". With the camera at Fit, a gold cylinder for each Bot and a blue cube for each task stand on the ground. Switch the Arena to Today (a recap) and back to Live. Expected: the readout says "recap frame" and then "live frame" with a higher generation number each time, the markers follow, and the 2D Arena looks and behaves exactly as before in both views.
19. Turn the flag off: `localStorage.removeItem('specter-arena:three-spike:v1')` and reload. Expected: both panels gone.
20. Restore the app to the `sourceCommit` from step 2: `kirocrew app update specter-arena --source <a clean clone at that commit>`. Expected: `kirocrew app list` shows the app enabled.

Once you report, the agent records each answer in `docs/migration/MIGRATION_STATUS.md` (T06 and T07 Crew cells). Nothing is written as passed before you report it.
