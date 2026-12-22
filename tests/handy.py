"""Mini-Test im Handy-Format mit erfundenen Werten: python3 tests/handy.py [Ordner für Bilder]
NACHBAR=/pfad/zum/filmtagebuch prüft zusätzlich, dass sich beide Apps unter derselben Adresse nicht stören."""
import functools, http.server, json, os, re, shutil, sys, tempfile, threading
from playwright.sync_api import sync_playwright
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
SHOTS = sys.argv[1] if len(sys.argv) > 1 else None
NEXT = os.environ.get('NACHBAR'); CHROME = os.environ.get('CHROME', shutil.which('google-chrome') or shutil.which('chromium'))
www = tempfile.mkdtemp(); shutil.copytree(ROOT, www + '/trainingsbuch', ignore=shutil.ignore_patterns('.git', 'tests'))
if NEXT: shutil.copytree(NEXT, www + '/filmtagebuch', ignore=shutil.ignore_patterns('.git', 'tests'))
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(H, directory=www))
threading.Thread(target=srv.serve_forever, daemon=True).start()
BASE = f'http://localhost:{srv.server_port}/'; URL = BASE + 'trainingsbuch/'
SIZES = {'klein': (320, 568), 'mittel': (360, 640), 'normal': (393, 780), 'gross': (430, 932)}
bad = 0
def ok(name, cond, info=''):
    global bad
    if not cond: bad += 1
    print(('✓ ' if cond else '✗ ') + name, info if not cond else '')

with sync_playwright() as p:
    tmp = tempfile.mkdtemp()
    def start(prof='a', lang='de-AT', size='mittel', url=URL, **kw):
        w, h = SIZES[size]
        c = p.chromium.launch_persistent_context(f'{tmp}/{prof}', executable_path=CHROME, viewport={'width': w, 'height': h}, device_scale_factor=2, is_mobile=True, has_touch=True, locale=lang, **kw)
        return c, page(c, c.pages[0], url)
    def page(c, g, url=URL):
        g.errs = []; g.ext = []; g.set_default_timeout(8000)
        g.on('pageerror', lambda e: g.errs.append(str(e))); g.on('console', lambda m: m.type == 'error' and g.errs.append(m.text))
        g.on('request', lambda r: r.url.startswith((BASE, 'data:', 'blob:')) or g.ext.append(r.url))
        g.goto(url); g.wait_for_selector('html[data-ready]'); return g
    n = [0]
    def shot(g, name):
        n[0] += 1
        if SHOTS: g.screenshot(path=f'{SHOTS}/{n[0]:02d}-{name}.png')
    tap = lambda g, s: g.locator(s).tap()
    txt = lambda g, s: g.locator(s).inner_text().strip()
    val = lambda g, s: g.locator(s).input_value()
    ready = lambda g: g.wait_for_selector('html[data-ready]')
    def main(g): g.wait_for_timeout(520); tap(g, '#rMain')           # Doppeltipp-Schutz abwarten
    low = lambda s: s.lower()
    label = lambda g: g.evaluate("document.querySelector('#rMain').textContent")
    sessions = lambda g: g.evaluate("async()=>(await import('./js/store.js')).data.sessions.filter(s=>!s.deletedAt)")
    def fits(g):
        """Alles Bedienbare liegt ganz im Bild, nichts muss gescrollt werden, nichts überlappt den Hauptknopf."""
        return g.evaluate("""()=>{const bad=[],W=innerWidth,H=innerHeight,st=document.querySelector('.stage');
          if(st.scrollHeight>st.clientHeight+1)bad.push('Scrollen nötig: '+st.scrollHeight+'>'+st.clientHeight);
          if(document.documentElement.scrollWidth>W+1)bad.push('zu breit');
          for(const e of document.querySelectorAll('#run button,#run input,#rName,#rGoal,#rLast')){if(e.offsetParent===null||getComputedStyle(e).visibility==='hidden'||e.closest('.strip'))continue;
            const r=e.getBoundingClientRect(),id=e.id||e.className||e.parentNode.id;
            if(r.top<0||r.bottom>H+.5||r.left<-.5||(r.right>W+.5&&!e.closest('.plates')))bad.push('außerhalb: '+id);
            if(e.matches('button')&&(r.height<47.5||r.width<47.5))bad.push('zu klein: '+id+' '+r.width+'×'+r.height);
            const h=document.elementFromPoint(Math.min(r.x+r.width/2,W-2),r.y+r.height/2);if(!(h===e||e.contains(h)||h.contains(e)))bad.push('verdeckt: '+id)}
          const pl=document.querySelector('.plates').getBoundingClientRect();if(pl.height)for(const e of document.querySelectorAll('.plate')){const r=e.getBoundingClientRect();if(r.top<pl.top+2.5||r.bottom>pl.bottom-2.5||Math.abs(r.width-r.height)>1)bad.push('Scheibe abgeschnitten')}
          for(const x of 'AB'){const i=document.querySelector('#num'+x);if(i.offsetParent===null)continue;const r=i.getBoundingClientRect(),u=document.querySelector('#unit'+x).getBoundingClientRect(),k=document.createElement('canvas').getContext('2d');k.font=getComputedStyle(i).font;if(r.left+r.width/2+k.measureText(i.value).width/2>u.left)bad.push('Zahl berührt Einheit '+i.value)}
          const go=document.querySelector('#rMain').getBoundingClientRect().height,num=parseFloat(getComputedStyle(document.querySelector('#numB')).fontSize);
          if(go<64)bad.push('Satz fertig '+go);if(num<40)bad.push('Zahlen '+num);return bad}""")

    # ---------- Ein ganzes Training ----------
    c, g = start(); ok('Start: noch nichts gespeichert', 'Noch keines' in txt(g, '#list')); shot(g, 'start')
    tap(g, '[data-act="start"]'); g.locator('#run').wait_for()
    ok('Erste Übung, Satz 1 von 3', low(txt(g, '#rName')) == 'klimmzüge' and txt(g, '#rSet') == 'Satz 1 von 3' and val(g, '#numB') == '5'); shot(g, 'klimmzuege')
    ok('Passt auf den Bildschirm', not fits(g), fits(g))
    main(g); ok('Ein Tipp genügt: Satz zählt, Pause läuft', txt(g, '#rSet') == 'Satz 2 von 3' and re.match(r'1:(30|29)', txt(g, '#restT')), txt(g, '#restT')); shot(g, 'pause')
    ok('Passt mit Pause', not fits(g), fits(g))
    pos = lambda: g.evaluate("['#rMain','#stepA','#stepB','#rRest','#rSet'].map(s=>document.querySelector(s).getBoundingClientRect().y)"); before = pos()
    tap(g, '#restSkip'); ok('Überspringen', g.locator('#restOn').is_hidden() and pos() == before)
    good = True
    for i in range(30): tap(g, '#stepB [data-d="1"]'); good &= val(g, '#numB') == str(6 + i)
    for i in range(27): tap(g, '#stepB [data-d="-1"]'); good &= val(g, '#numB') == str(34 - i)
    ok('+ und − reagieren 57 von 57 Mal', good and pos() == before, val(g, '#numB'))
    g.wait_for_timeout(520); g.locator('#rMain').dblclick(); ok('Doppeltipp zählt einmal', txt(g, '#rSet') == 'Satz 3 von 3' and txt(g, '.plate.done >> nth=1').startswith('8'))
    main(g); ok('Nach dem letzten Satz: Weiter', label(g) == 'Weiter: Latzug' and txt(g, '#rSet') == 'Alle 3 Sätze fertig' and not fits(g), fits(g)); shot(g, 'weiter')
    tap(g, '#rUndo'); ok('Rückgängig nach einem Satz', txt(g, '#rSet') == 'Satz 3 von 3' and label(g) == 'Satz fertig'); main(g); main(g)
    ok('Nächste Übung', low(txt(g, '#rName')) == 'latzug' and val(g, '#numA') == '')
    main(g); ok('Fehlendes Gewicht: Hinweis, Feld aktiv', 'Gewicht' in txt(g, '#rMsg') and g.evaluate('document.activeElement.id') == 'numA')

    # Zifferntastatur: Bildschirm wird niedriger, Werte und Knopf bleiben sichtbar
    w, h = SIZES['mittel']; g.set_viewport_size({'width': w, 'height': h - 270}); g.keyboard.type('42,5'); shot(g, 'tastatur')
    ok('Mit Tastatur: Werte und „Satz fertig“ sichtbar', not fits(g), fits(g)); ok('Zifferntastatur mit Komma', g.locator('#numA').get_attribute('inputmode') == 'decimal' and g.locator('#numB').get_attribute('inputmode') == 'numeric')
    g.wait_for_timeout(520); tap(g, '#rMain'); g.set_viewport_size({'width': w, 'height': h})
    ok('Tipp bei offener Tastatur trifft', '42,5' in txt(g, '.plate.done') and txt(g, '#rSet') == 'Satz 2 von 3' and val(g, '#numA') == '42,5')
    tap(g, '#stepA [data-d="1"]'); ok('Gewicht in Schritten', val(g, '#numA') == '45')

    # Korrigieren und springen
    tap(g, '.plate.done'); ok('Scheibe antippen: Satz 1 korrigieren', txt(g, '#rSet') == 'Satz 1 korrigieren' and val(g, '#numA') == '42,5'); shot(g, 'korrigieren'); tap(g, '#stepA [data-d="-1"]'); main(g)
    ok('Korrigiert, weiter bei Satz 2', '40' in txt(g, '.plate.done') and txt(g, '#rSet') == 'Satz 2 von 3' and val(g, '#numA') == '45')
    tap(g, '#rStrip [data-p="3"]'); ok('Zu einer anderen Übung springen', low(txt(g, '#rName')) == 'curls mit kurzhanteln' and '1 / 3' in txt(g, '#rStrip [data-p="1"]'))

    # ---------- Schließen, neu laden, abschießen, Flugmodus ----------
    g.locator('#numA').tap(); g.keyboard.type('17,5'); state = lambda g: g.evaluate("[...document.querySelectorAll('#rName,#rSet,#rStrip,#rPlates')].map(e=>e.innerText).join('|')+document.querySelector('#numA').value+document.querySelector('#numB').value")
    g.locator('#numA').blur(); g.wait_for_timeout(50); s0 = state(g); g.reload(); ready(g); ok('Mitten im Satz neu geladen: alles da', state(g) == s0, (s0, state(g)))
    main(g); rest0 = g.evaluate("async()=>(await (await import('./js/store.js')).loadDraft()).rest.end"); s0 = state(g)
    c.close(); c, g = start(); ok('App geschlossen und geöffnet: alles da', state(g) == s0, (s0, state(g)))
    left = g.evaluate(f"({rest0}-Date.now())/1000"); shown = txt(g, '#restT').split(':'); ok('Pausentimer läuft richtig weiter', abs(int(shown[0]) * 60 + int(shown[1]) - left) <= 1.2, (shown, left))
    g.evaluate("navigator.serviceWorker.ready.then(()=>1)"); g.reload(); ready(g); c.set_offline(True); g.reload(); ready(g); ok('Flugmodus: Training läuft weiter', state(g) == s0); main(g)
    g.evaluate("localStorage.clear()"); s0 = state(g); g.reload(); ready(g); ok('Zweite Kopie reicht allein', state(g) == s0, (s0, state(g)))
    g.evaluate("async()=>{const d=await new Promise(r=>{const q=indexedDB.open('trainingsbuch-test');q.onsuccess=()=>r(q.result)});await new Promise(r=>{const t=d.transaction('draft','readwrite');t.objectStore('draft').clear();t.oncomplete=r});d.close()}")
    main(g); main(g); g.evaluate("async()=>{const d=await new Promise(r=>{const q=indexedDB.open('trainingsbuch-test');q.onsuccess=()=>r(q.result)});await new Promise(r=>{const t=d.transaction('draft','readwrite');t.objectStore('draft').clear();t.oncomplete=r});d.close()}")
    s0 = state(g); g.reload(); ready(g); ok('Erste Kopie reicht allein', state(g) == s0); c.set_offline(False)

    # ---------- Zwei offene Fenster: der ältere Stand überschreibt den neueren nie ----------
    h2 = page(c, c.new_page()); ok('Zweites Fenster zeigt denselben Stand', state(h2) == s0)
    tap(h2, '#rStrip [data-p="1"]'); main(h2); s1 = state(h2); g.wait_for_timeout(700); ok('Erstes Fenster übernimmt den neueren Stand', state(g) == s1, (s1, state(g)))

    # ---------- Beenden ----------
    main(h2); h2.close(); g.bring_to_front(); g.wait_for_timeout(400); sets = g.locator('#rStrip').inner_text(); done = sum(int(x) for x in re.findall(r'(\d) / \d', sets))
    tap(g, '#rEnd'); ok('Beenden fragt nach und nennt offene Sätze', str(14 - done) in txt(g, '#dBody') and 'offen' in txt(g, '#dBody'), txt(g, '#dBody')); shot(g, 'beenden')
    tap(g, '#dBack'); ok('Weiter trainieren', g.locator('#run').is_visible() and g.locator('#dialog').is_hidden()); tap(g, '#rEnd')
    g.evaluate("()=>{window._p=IDBObjectStore.prototype.put;IDBObjectStore.prototype.put=function(){throw new DOMException('voll','QuotaExceededError')}}"); tap(g, '#dMain'); g.locator('#dMsg').wait_for()
    ok('Speicherfehler sichtbar, Training bleibt', 'voll' in txt(g, '#dMsg') and g.locator('#run').is_visible() and len(sessions(g)) == 0); g.evaluate("()=>{IDBObjectStore.prototype.put=window._p}")
    tap(g, '#dMain'); g.locator('#toast').wait_for(); S = sessions(g); ok('Gespeichert, nur erledigte Sätze', len(S) == 1 and sum(len(e['sets']) for e in S[0]['exercises']) == done and all(s['done'] for e in S[0]['exercises'] for s in e['sets']), S); shot(g, 'gespeichert')
    g.reload(); ready(g); ok('Nach dem Neuladen: gespeichert, kein altes Training offen', sessions(g) == S and g.locator('#run').is_hidden())
    tap(g, '[data-act="start"]'); tap(g, '#rStrip [data-p="1"]'); ok('Nächstes Training: Werte vom letzten Mal', val(g, '#numA') == '40' and 'Letztes Mal: 40 × 8 · 45 × 8' in txt(g, '#rLast'), txt(g, '#rLast')); shot(g, 'letztes-mal')
    tap(g, '#rEnd'); ok('Ohne Satz nichts zu speichern', g.locator('#dMain').is_hidden()); tap(g, '#fDiscard'); ok('Verworfen', g.locator('#run').is_hidden() and len(sessions(g)) == 1)
    tap(g, '#toastBtn'); ok('Verwerfen rückgängig', g.locator('#run').is_visible() and val(g, '#numA') == '40'); g.reload(); ready(g); ok('… und bleibt nach dem Neuladen', g.locator('#run').is_visible())
    tap(g, '#rEnd'); tap(g, '#fDiscard'); g.reload(); ready(g); ok('Verworfenes kommt nicht zurück', g.locator('#run').is_hidden())

    # ---------- Update stört kein laufendes Training ----------
    tap(g, '[data-act="start"]'); main(g); s0 = state(g); vf = www + '/trainingsbuch/js/version.js'; s = open(vf).read(); open(vf, 'w').write(re.sub(r"'[^']+'", "'probe-1'", s))
    g.evaluate("navigator.serviceWorker.getRegistration().then(r=>r.update())"); g.wait_for_selector('[data-act="update"]', state='attached'); ok('Update wartet', state(g) == s0 and g.locator('#run').is_visible())
    tap(g, '#rEnd'); tap(g, '#dMain'); g.locator('#run').wait_for(state='hidden'); tap(g, '[data-act="update"]'); g.locator('#foot', has_text='probe-1').wait_for(); ready(g); ok('Update auf Knopfdruck, Daten bleiben', len(sessions(g)) == 2)
    ok('Keine Fehler, keine externen Anfragen', not g.errs and not g.ext, (g.errs, g.ext)); c.close(); open(vf, 'w').write(s)

    # ---------- Pausentimer mit vorgestellter Uhr ----------
    c, g = start('b'); g.clock.install(); g.reload(); ready(g); g.evaluate("()=>{window._v=0;navigator.vibrate=()=>{window._v++;return true};window._w=0;Object.defineProperty(navigator,'wakeLock',{value:{request:async()=>{window._w++;return{release:async()=>{window._w--},addEventListener(){}}}}})}")
    tap(g, '[data-act="start"]'); tap(g, '#rMain'); tap(g, '#restPlus'); a = txt(g, '#restT'); tap(g, '#restMinus'); b = txt(g, '#restT'); ok('±15 Sekunden', a[:3] in ('1:4',) and b[:2] == '1:' and int(b[2:]) >= 28, (a, b))
    g.clock.run_for(91000); ok('Pause vorbei: genau ein Signal', g.evaluate('window._v') == 1 and 'Pause vorbei' in txt(g, '#restL') and not fits(g), (g.evaluate('window._v'), txt(g, '#restL'), fits(g))); shot(g, 'pause-vorbei')
    tap(g, '#rMain'); g.clock.fast_forward(300000); g.clock.run_for(500); ok('Nach langer Zeit im Hintergrund: Zeit stimmt, kein spätes Läuten', g.evaluate('window._v') == 1 and re.search(r'seit 3:3\d', txt(g, '#restL')), txt(g, '#restL'))
    tap(g, '#restSkip'); ok('OK schließt den Hinweis', g.locator('#restOn').is_hidden())
    # Letzter Satz einer Übung: Überspringen oder Auslaufen führt direkt zur nächsten
    def step(ms=600): g.clock.run_for(ms)
    step(); tap(g, '#rMain'); step(); ok('Nach dem letzten Satz bleibt die Übung während der Pause', label(g) == 'Weiter: Latzug' and low(txt(g, '#rName')) == 'klimmzüge')
    tap(g, '#restSkip'); ok('Überspringen führt direkt zur nächsten Übung', low(txt(g, '#rName')) == 'latzug' and label(g) == 'Satz fertig' and g.locator('#restOn').is_hidden())
    tap(g, '#rMain'); ok('Versehentlicher zweiter Tipp zählt keinen Satz', 'Gewicht' not in txt(g, '#rRest') and '0 / 3' in txt(g, '#rStrip [data-p="1"]')); step()
    g.locator('#numA').fill('40'); g.locator('#numA').blur()
    tap(g, '#rMain'); step(); tap(g, '#restSkip'); ok('Überspringen zwischen zwei Sätzen bleibt bei der Übung', low(txt(g, '#rName')) == 'latzug' and txt(g, '#rSet') == 'Satz 2 von 3')
    for _ in range(2): step(); tap(g, '#rMain')
    v = g.evaluate('window._v'); tap(g, '.plate.done >> nth=0'); step(91000); ok('Beim Korrigieren springt nichts weg', txt(g, '#rSet') == 'Satz 1 korrigieren' and g.evaluate('window._v') == v + 1)
    tap(g, '#rMain'); step(); ok('Danach geht es von selbst weiter', low(txt(g, '#rName')) == 'rudern am kabelzug' and 'Pause vorbei' in txt(g, '#restL')); shot(g, 'automatisch-weiter')
    g.locator('#numA').fill('50'); g.locator('#numA').blur()
    for _ in range(3): tap(g, '#rMain'); step()
    ok('Letzter Satz Rudern', label(g) == 'Weiter: Curls mit Kurzhanteln'); step(91000); ok('Auslaufen führt von selbst zur nächsten Übung', low(txt(g, '#rName')) == 'curls mit kurzhanteln' and txt(g, '#rSet') == 'Satz 1 von 3' and '0 / 3' in txt(g, '#rStrip [data-p="3"]'))
    tap(g, '#rStrip [data-p="2"]'); step(5000); ok('Fertige Übung ansehen: kein Wegspringen', low(txt(g, '#rName')) == 'rudern am kabelzug'); tap(g, '#rStrip [data-p="3"]')
    on = g.evaluate('window._w'); tap(g, '#rEnd'); tap(g, '#dMain'); g.locator('#run').wait_for(state='hidden'); ok('Bildschirm bleibt nur im Training an', on == 1 and g.evaluate('window._w') == 0, on); ok('Keine Fehler (Timer)', not g.errs, g.errs); c.close()

    # ---------- Alle Größen, beide Sprachen, ganzes Training bis zum Schluss ----------
    for i, (size, lang) in enumerate([('klein', 'en-US'), ('mittel', 'de-AT'), ('normal', 'en-US'), ('gross', 'de-AT')]):
        c, g = start(f's{i}', lang, size); tap(g, '[data-act="start"]'); probs = []
        for step in range(40):
            if g.locator('#dialog').is_visible(): break
            if g.locator('#stepA').is_visible() and val(g, '#numA') == '': g.locator('#numA').fill('102.5' if lang == 'en-US' else '102,5'); g.locator('#numA').blur()
            probs += [(txt(g, '#rName'), x) for x in fits(g)]
            if step in (1, 5, 16): shot(g, f'{size}-{lang[:2]}-{step}')
            main(g)
        ok(f'{size} {SIZES[size]} {lang}: ganzes Training ohne Scrollen', not probs, probs[:5]); tap(g, '#dMain'); g.locator('#run').wait_for(state='hidden')
        ok('  alle 14 Sätze gespeichert', sum(len(e['sets']) for e in sessions(g)[0]['exercises']) == 14); shot(g, f'{size}-liste')
        if lang == 'en-US': t = txt(g, 'body'); ok('  kein deutscher Text übrig', not re.search(r'\b(und|Satz|Sätze|Pause|Wdh|Gespeichert|Übung|Uhr)\b', t), t[:200])
        ok('  keine Fehler', not g.errs and not g.ext, (g.errs, g.ext)); c.close()

    # ---------- Neben dem Filmtagebuch unter derselben Adresse ----------
    if NEXT:
        FT = BASE + 'filmtagebuch/'; c, f = start('n', url=FT); f.evaluate("navigator.serviceWorker.ready.then(()=>1)")
        f.locator('#fab').tap(); f.keyboard.type('Erfundener Nachbarfilm'); tap(f, '#fYes'); tap(f, '#fSave'); f.locator('#sheet').wait_for(state='hidden')
        f.locator('#fab').tap(); f.keyboard.type('Offener Entwurf'); f.wait_for_timeout(200)
        g = page(c, c.new_page()); g.evaluate("navigator.serviceWorker.ready.then(()=>1)"); g.reload(); ready(g); tap(g, '[data-act="start"]'); main(g)
        appid = lambda x: c.new_cdp_session(x).send('Page.getAppId')['appId']
        ok('Für das Handy zwei verschiedene Apps', appid(g) != appid(f), (appid(g), appid(f)))
        keys = g.evaluate("caches.keys()"); ok('Beide Zwischenspeicher da', any(k.startswith('filmtagebuch-') for k in keys) and any(k.startswith('trainingsbuch-') for k in keys), keys)
        s = open(vf).read(); open(vf, 'w').write(re.sub(r"'[^']+'", "'probe-2'", s)); g.evaluate("navigator.serviceWorker.getRegistration().then(r=>r.update())"); g.wait_for_selector('[data-act="update"]', state='attached'); tap(g, '#rEnd'); tap(g, '#dMain'); g.locator('#run').wait_for(state='hidden'); tap(g, '[data-act="update"]'); g.locator('#foot', has_text='probe-2').wait_for(); g.wait_for_timeout(300)
        keys = g.evaluate("caches.keys()"); ok('Update räumt nur Eigenes auf', len([k for k in keys if k.startswith('filmtagebuch-')]) == 1 and [k for k in keys if k.startswith('trainingsbuch-')] == ['trainingsbuch-probe-2'], keys)
        c.set_offline(True); f.reload(); ready(f); g.reload(); ready(g)
        ok('Beide offline, Daten getrennt und vollständig', f.locator('#fTitle').input_value() == 'Offener Entwurf' and f.evaluate("async()=>(await import('./js/store.js')).data.entries.length") == 1 and len(sessions(g)) == 1)
        names = g.evaluate("async()=>[(await indexedDB.databases()).map(d=>d.name).sort(),Object.keys(localStorage).sort()]"); ok('Eigene Namen', all(k.startswith(('filmtagebuch', 'trainingsbuch-')) for k in names[0] + names[1]), names)
        ok('Keine Fehler (beide)', not g.errs and not f.errs, (g.errs, f.errs)); c.close()
srv.shutdown(); shutil.rmtree(tmp, True); shutil.rmtree(www, True); print('Fertig:', 'alles in Ordnung' if not bad else f'{bad} Fehler'); sys.exit(bool(bad))
