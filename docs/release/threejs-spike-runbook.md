# Three.js spike: installed-Crew check (owner)

Status: PENDING (owner). The agent cannot run these steps: `kirocrew app install`, `enable`, `update` and `token` refuse an agent shell ("could not verify this process as the local owner"). The agent's measurements used a throwaway Crew home and a stand-in page (see the FP-38 PR); they do not replace this check on the installed app.

Give each step's result as pass or fail plus anything odd.

1. Record `kirocrew --version` and the Electron and Chrome versions (Crew About or Help menu). Expected: `kirocrew 0.15.0` or newer.
2. Back up app data, then note the current source commit: `cp -R ~/.kiro/crew/apps/specter-arena/data ~/specter-arena-data-backup` and `cat ~/.kiro/crew/apps/specter-arena/installed.json`. Write down `sourceCommit`.
3. Build the spike in a scratch clone, never in the installed folder: `git clone https://github.com/burlabs/specter-arena /tmp/specter-spike && cd /tmp/specter-spike && git checkout <the FP-38 commit> && npm ci && npm run build:spike`. Expected: `ui/dist/index.mjs` of about 1.1 MB.
4. Install it: `kirocrew app update specter-arena --source /tmp/specter-spike`. Enable the app and open Specters of the Abyss. Expected: the app looks exactly as before (flag off).
5. In the app's DevTools console run `localStorage.setItem('specter-arena:three-spike:v1','{"v":1,"on":true}')` and reload. Expected: a dashed "Three.js spike (developer only)" panel under the Arena.
6. Read the panel and report: WebGL2 yes or no; the renderer string (a software renderer is a fail for C1); texture result; model result with its fetch status; the CSP probes and violations; the frame-time line.
7. In a terminal, with `<port>` from the Crew URL: `for f in test-fixture.glb test-fixture.glb.json; do curl -s -o /dev/null -w "$f %{http_code} %{content_type}\n" http://127.0.0.1:<port>/apps/specter-arena/ui/spike/$f; done; curl -s -o /dev/null -w "png %{http_code} %{content_type}\n" http://127.0.0.1:<port>/apps/specter-arena/ui/summoning/abyssal-summoning-strip.png`. Expected: `403 application/json; charset=utf-8`, `200 application/json`, `200 image/png`.
8. Press the first "Select <id>" button (a Bot of the Arena above) and click a cube. Expected: the panel shows the selected id. The cubes are the Arena's real Bots and tasks.
9. Resize the window and navigate away and back five times. Expected: no console error, frame time does not grow, the Arena works.
10. Turn the flag off: `localStorage.removeItem('specter-arena:three-spike:v1')` and reload. Expected: panel gone.
11. Restore the app to the `sourceCommit` from step 2: `kirocrew app update specter-arena --source <a clean clone at that commit>`. Expected: `kirocrew app list` shows the app enabled.
