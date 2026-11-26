# Git Commit Log — Lab 07 (25125001_W07_01)

Generated with:
```bash
git log --graph --all --stat --since="2026-11-26 00:00:00" --until="2026-11-28 00:00:00"
```

```text
* commit eef9834922d1fa276fe359d9fb4971b844699002
| Author: hmanh0201 <minhanhbmt07@gmail.com>
| Date:   Fri Nov 27 00:41:46 2026 +0700
| 
|     docs(w07): add Explanation, AI Usage Declaration, README, and Demo Guide in Markdown and PDF
| 
|  .../Exercise01/AI_Usage_Declaration.md            |  40 ++++++
|  .../Exercise01/AI_Usage_Declaration.pdf           | Bin 0 -> 95630 bytes
|  25125001_W07_01/Exercise01/DEMO_GUIDE.md          |  77 ++++++++++++
|  25125001_W07_01/Exercise01/Explanation.md         | 127 ++++++++++++++++++++
|  25125001_W07_01/Exercise01/Explanation.pdf        | Bin 0 -> 240505 bytes
|  .../screenshots/SCREENSHOT_CHECKLIST.md           |  16 +++
|  25125001_W07_01/README.md                         |  92 ++++++++++++++
|  25125001_W07_01/README.pdf                        | Bin 0 -> 129561 bytes
|  8 files changed, 352 insertions(+)
| 
* commit d2be0daf2a2b1b1fd8054553e23395e39b99dac9
| Author: hmanh0201 <minhanhbmt07@gmail.com>
| Date:   Fri Nov 27 00:39:58 2026 +0700
| 
|     test(w07): add unit and live integration test suite for translation API
| 
|  .../Exercise01/tests/test_translator.py           | 304 ++++++++++++++++++++
|  1 file changed, 304 insertions(+)
| 
* commit d43d2a9aaef4cce101077fcf2481ea3e0d4c50dd
| Author: hmanh0201 <minhanhbmt07@gmail.com>
| Date:   Fri Nov 27 00:38:42 2026 +0700
| 
|     feat(w07): wire live translation, bulk analyzer, phrasebook, and guide localizer logic
| 
|  25125001_W07_01/Exercise01/src/js/api.js   | 118 ++++
|  25125001_W07_01/Exercise01/src/js/app.js   | 835 +++++++++++++++++++++++++++
|  25125001_W07_01/Exercise01/src/js/utils.js | 123 ++++
|  3 files changed, 1076 insertions(+)
| 
* commit 11f29bcb0a1231bccf11cc69a6713c258945ea41
| Author: hmanh0201 <minhanhbmt07@gmail.com>
| Date:   Fri Nov 27 00:37:33 2026 +0700
| 
|     feat(w07): create responsive multilingual workbench UI and styling
| 
|  25125001_W07_01/Exercise01/src/css/styles.css | 921 ++++++++++++++++++++++++
|  25125001_W07_01/Exercise01/src/index.html     | 367 ++++++++++
|  25125001_W07_01/Exercise01/src/js/presets.js  | 169 +++++
|  3 files changed, 1457 insertions(+)
| 
* commit 50f1587d3259b5ab92d6ae9fbbeb672acc8eb235
| Author: hmanh0201 <minhanhbmt07@gmail.com>
| Date:   Fri Nov 27 00:36:23 2026 +0700
| 
|     feat(w07): build threaded Python HTTP server and translation REST endpoints
| 
|  25125001_W07_01/Exercise01/server.py | 264 +++++++++++++++++++++++++++++++++
|  1 file changed, 264 insertions(+)
| 
* commit 4f0d74e862842d010fc097a24d453465b768f9f9
  Author: hmanh0201 <minhanhbmt07@gmail.com>
  Date:   Fri Nov 27 00:35:53 2026 +0700
  
      feat(w07): initialize Lab 07 project structure and Google Translate API client
  
   25125001_W07_01/Exercise01/.gitignore            |  26 +
   25125001_W07_01/Exercise01/translator_service.py | 576 +++++++++++++++++++++
   2 files changed, 602 insertions(+)
```
