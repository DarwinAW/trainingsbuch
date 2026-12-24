"""Durchlauf im Handy-Format mit erfundenen Werten: python3 tests/handy.py [Ordner für Bilder]
NACHBAR=/pfad/zum/filmtagebuch prüft zusätzlich, dass sich beide Apps unter derselben Adresse nicht stören."""
import datetime, functools, http.server, json, os, re, shutil, sys, tempfile, threading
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

def ago(n): return (datetime.date.today() - datetime.timedelta(days=n)).isoformat()
def sample():
    """60 erfundene Trainings im Sicherungsformat, mit leichterem Anfangssatz, festem Gewicht und eigenem Ort"""
    at = lambda n: ago(n) + 'T10:00:00.000Z'; st = lambda w, r, s=None, d=(): dict(weight=w, reps=r, seconds=s, done=True, drops=[dict(weight=a, reps=b) for a, b in d])
    L = [dict(id='halle', name='Testhalle', equipment=['maschine', 'langhantel', 'kurzhantel', 'bank', 'stange'], active=True, updatedAt=at(200)), dict(id='kammerl', name='Probekammerl', equipment=['kurzhantel', 'stange'], active=True, updatedAt=at(200)), dict(id='wiese', name='Musterwiese', equipment=[], active=True, updatedAt=at(200))]
    X = [dict(id='eigene1', builtIn=False, name='Erfundene Hantelübung', group='schultern', group2=None, type='kg', step=2, low=10, high=12, fixedWeight=6, equipment=['kurzhantel'], active=True, updatedAt=at(200))]
    I = lambda e, n, a, b, r: dict(exerciseId=e, sets=n, low=a, high=b, restSec=r)
    P = dict(push=['brustpresse', 'seitheben', 'trizeps_seil'], pull=['rudern_maschine', 'latzug', 'curls_sitzend', 'face_pulls'], beine=['goblet_squat', 'beinpresse', 'wadenheben'])
    T = [dict(id=k + '_h', name='', slot=k, locationId='halle', addon=False, items=[I(e, 3, 8, 12, 60) for e in v], active=True, updatedAt=at(200)) for k, v in P.items()]
    T += [dict(id='push_k', name='Kammerl-Push', slot='push', locationId='kammerl', addon=False, items=[I('liegestuetze', 3, 10, 20, 60), I('eigene1', 3, 10, 12, 60)], active=True, updatedAt=at(200)), dict(id='bauch_h', name='', slot=None, locationId='halle', addon=True, items=[I('crunches', 2, 15, 20, 45), I('unterarmstuetz', 2, 30, 45, 45)], active=True, updatedAt=at(200)), dict(id='beine_w', name='', slot='beine', locationId='wiese', addon=False, items=[I('kniebeugen_bw', 3, 20, 30, 60), I('wandsitzen', 2, 45, 60, 60), I('split_squat_bw', 3, 10, 15, 60)], active=True, updatedAt=at(200))]
    S = []
    for i in range(60):
        n = 150 - round(i * 2.5); slot = ['push', 'pull', 'beine'][i % 3]; w = 40 + (i // 6) * 2.5
        E = [dict(exerciseId=e, targetLow=8, targetHigh=12, restSec=60, note='Sitz 4' if k == 0 and i == 59 else '', sets=[st(w - 20, 12) if k == 0 and slot == 'pull' else st(w, 10), st(w, 9), st(w, 8, d=[(w - 10, 6)] if i == 58 and k == 0 else ())]) for k, e in enumerate(P[slot])]
        S.append(dict(id=f's{i}', kind='kraft', date=ago(n), start=at(n), end=at(n), durationMin=55, title={'push': 'Push', 'pull': 'Pull', 'beine': 'Beine'}[slot], templateId=slot + '_h', locationId='halle', short=False, exercises=E, sport=None, note='', createdAt=at(n), updatedAt=at(n), deletedAt=None))
    S.append(dict(id='sp1', kind='sport', date=ago(3), start=None, end=None, durationMin=90, title='', templateId=None, locationId=None, short=False, exercises=[], sport=dict(type='laufen', km=7.5, intensity='hart'), note='Erfundene Runde', createdAt=at(3), updatedAt=at(3), deletedAt=None))
    return dict(app='Trainingsbuch', format=1, exportedAt=at(0), settings=dict(weeklyGoal=4, restSec=75), sessions=S, exercises=X, templates=T, locations=L)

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
          for(const e of document.querySelectorAll('#run button,#run input,#rName,#rGoal,#rLast')){if(e.offsetParent===null||getComputedStyle(e).visibility==='hidden'||e.closest('.strip')||e.id==='rMenu')continue;
            const r=e.getBoundingClientRect(),id=e.id||e.className||e.parentNode.id;
            if(r.top<0||r.bottom>H+.5||r.left<-.5||(r.right>W+.5&&!e.closest('.plates')))bad.push('außerhalb: '+id);
            if(e.matches('button')&&(r.height<47.5||r.width<47.5))bad.push('zu klein: '+id+' '+r.width+'×'+r.height);
            const h=document.elementFromPoint(Math.min(r.x+r.width/2,W-2),r.y+r.height/2);if(!(h===e||e.contains(h)||h.contains(e)))bad.push('verdeckt: '+id)}
          const pl=document.querySelector('.plates').getBoundingClientRect();if(pl.height)for(const e of document.querySelectorAll('.plate')){const r=e.getBoundingClientRect();if(r.top<pl.top+2.5||r.bottom>pl.bottom-2.5||Math.abs(r.width-r.height)>1)bad.push('Scheibe abgeschnitten')}
          for(const x of 'AB'){const i=document.querySelector('#num'+x);if(i.offsetParent===null)continue;const r=i.getBoundingClientRect(),u=document.querySelector('#unit'+x).getBoundingClientRect(),k=document.createElement('canvas').getContext('2d');k.font=getComputedStyle(i).font;if(r.left+r.width/2+k.measureText(i.value).width/2>u.left)bad.push('Zahl berührt Einheit '+i.value)}
          const go=document.querySelector('#rMain').getBoundingClientRect().height,num=parseFloat(getComputedStyle(document.querySelector('#numB')).fontSize);
          if(go<64)bad.push('Satz fertig '+go);if(num<40)bad.push('Zahlen '+num);return bad}""")

    def data(g, k): return g.evaluate("async k=>(await import('./js/store.js')).data[k]", k)
    wide = lambda g: g.evaluate("[document.documentElement,...document.querySelectorAll('#dScroll,main')].filter(e=>e.offsetParent!==null||e===document.documentElement).every(e=>e.scrollWidth<=innerWidth+1)")
    small = lambda g: g.evaluate("[...document.querySelectorAll('button,input,select,summary,textarea')].filter(e=>e.offsetParent&&e.type!=='file'&&!e.closest('.weeks')&&e.getBoundingClientRect().height<47.5).map(e=>(e.id||e.className)+' '+e.textContent.slice(0,20))")
    toast = lambda g, s: g.locator('#toastMsg', has_text=s).wait_for()
    tab = lambda g, v: tap(g, f'#tabs [data-v="{v}"]')
    begin = lambda g: (tap(g, '.hero [data-act="start"]'), g.locator('#run').wait_for())
    def setup(g): tap(g, '[data-act="wGo"]'); g.locator('.hero').wait_for()
    def play(g, limit=60):
        """Training bis zum Abschluss durchtippen, fehlende Gewichte eintragen"""
        probs = []
        for _ in range(limit):
            if g.locator('#dialog').is_visible(): break
            if g.locator('#stepA').is_visible() and val(g, '#numA') == '': g.locator('#numA').fill('102.5'); g.locator('#numA').blur()
            g.wait_for_timeout(460); probs += [(txt(g, '#rName'), x) for x in fits(g)]; tap(g, '#rMain')
        return probs
    DATA = sample(); F1 = tmp + '/probe.txt'; json.dump(DATA, open(F1, 'w'), ensure_ascii=False)
    def restore(g, f, mode=None):
        g.set_input_files('#file', f); g.locator('#dialog').wait_for()
        if mode: tap(g, f'[data-v="{mode}"]')
        tap(g, '#dMain'); g.locator('#dialog').wait_for(state='hidden')

    # ---------- Leerer Start für andere ----------
    c, g = start(); ok('Begrüßung, keine Leiste, nichts Persönliches', 'WILLKOMMEN' in txt(g, 'main').upper() and g.locator('#tabs').is_hidden() and not g.evaluate("async()=>{const d=(await import('./js/store.js')).data;return d.sessions.length+d.exercises.length+d.templates.length+d.locations.length}") and wide(g))
    tap(g, '#v-train [data-v="en"]'); ok('Sprachwahl', 'WELCOME' in txt(g, 'main').upper()); tap(g, '#v-train [data-v="de"]'); shot(g, 'willkommen')
    tap(g, '[data-act="wPlace"][data-v="1"]'); tap(g, '[data-act="wGear"][data-v="1.kurzhantel"]'); tap(g, '[data-act="wPlace"][data-v="2"]'); setup(g)
    ok('Vorschlag Push im Studio, Ziel 3', low(txt(g, '.tplhead strong')) == 'push' and '0 / 3' in txt(g, '.week') and g.locator('.places .pill').count() == 3); shot(g, 'start'); ok('Tippflächen Start', not small(g), small(g))
    g.reload(); ready(g); ok('Bleibt nach dem Neuladen', g.locator('.hero').is_visible())

    # ---------- Laufendes Training ----------
    begin(g); ok('Erste Übung', low(txt(g, '#rName')) == 'brustpresse schräg' and txt(g, '#rSet') == 'Satz 1 von 3'); ok('Passt auf den Bildschirm', not fits(g), fits(g))
    main(g); ok('Fehlendes Gewicht: Hinweis, Feld aktiv', 'Gewicht' in txt(g, '#rMsg') and g.evaluate('document.activeElement.id') == 'numA')
    w, h = SIZES['mittel']; g.set_viewport_size({'width': w, 'height': h - 270}); g.keyboard.type('42,5'); ok('Mit Tastatur: Werte und „Satz fertig“ sichtbar', not fits(g), fits(g)); g.wait_for_timeout(520); tap(g, '#rMain'); g.set_viewport_size({'width': w, 'height': h})
    ok('Tipp bei offener Tastatur trifft', '42,5' in txt(g, '.plate.done') and txt(g, '#rSet') == 'Satz 2 von 3'); g.wait_for_timeout(500); ok('Passt mit Pause', not fits(g), fits(g)); shot(g, 'training')
    good = True
    for i in range(20): tap(g, '#stepB [data-d="1"]'); good &= val(g, '#numB') == str(9 + i)
    for i in range(18): tap(g, '#stepB [data-d="-1"]')
    ok('+ und − reagieren 38 von 38 Mal', good and val(g, '#numB') == '10', val(g, '#numB'))
    g.wait_for_timeout(520); g.locator('#rMain').dblclick(); ok('Doppeltipp zählt einmal', txt(g, '#rSet') == 'Satz 3 von 3')
    tap(g, '#rUndo'); ok('Rückgängig', txt(g, '#rSet') == 'Satz 2 von 3' and val(g, '#numB') == '10'); main(g)
    tap(g, '.plate.done >> nth=0'); tap(g, '#stepA [data-d="1"]'); main(g); ok('Korrigieren über die Scheibe', '47,5' in txt(g, '.plate.done >> nth=0') and txt(g, '#rSet') == 'Satz 3 von 3')

    # „⋯“: Satz dazu und weg, Dropsatz, Notiz, tauschen, hinzufügen
    tap(g, '#rMenu'); shot(g, 'optionen'); tap(g, '[data-act="addSet"]'); ok('Satz dazu', txt(g, '#rSet') == 'Satz 3 von 4'); tap(g, '#rUndo'); ok('… rückgängig', txt(g, '#rSet') == 'Satz 3 von 3')
    tap(g, '#rMenu'); tap(g, '[data-act="dropSet"]'); ok('Satz weg', txt(g, '#rSet') == 'Alle 2 Sätze fertig')
    tap(g, '#rMenu'); g.locator('#eNote').fill('Sitz auf Stufe 4'); tap(g, '[data-act="drops"]'); ok('Dropsatz zum letzten Satz', low(txt(g, '#dHead')) == 'dropsatz zu satz 2'); g.locator('#dBody [data-k="reps"]').fill('6'); shot(g, 'dropsatz'); tap(g, '#dMain'); ok('Dropsatz gemerkt', g.locator('.plate.drop').count() == 1 and g.locator('#dialog').is_hidden())
    tap(g, '#rMenu'); ok('Notiz gemerkt', val(g, '#eNote') == 'Sitz auf Stufe 4'); tap(g, '[data-act="plus"]'); g.locator('#pQ').fill('klimmz'); ok('Übungssuche', g.locator('#pList .vrow:not(.add)').count() >= 3); shot(g, 'suche'); tap(g, '#pList [data-v="klimmzuege"]')
    ok('Übung hinzugefügt und offen', low(txt(g, '#rName')) == 'klimmzüge' and g.locator('#rStrip button').count() == 6); main(g)
    tap(g, '#rMenu'); tap(g, '[data-act="swap"]'); tap(g, '#pList [data-v="latzug"]'); ok('Getauscht, erledigter Satz bleibt', low(txt(g, '#rName')) == 'latzug' and g.locator('#rStrip button').count() == 7 and '1 / 1' in txt(g, '#rStrip'))
    tap(g, '#rMenu'); tap(g, '[data-act="swap"]'); g.locator('#pQ').fill('Erfundene Übung'); tap(g, '[data-act="create"]'); tap(g, '#dMain'); g.locator('#dialog').wait_for(state='hidden'); ok('Neue Übung angelegt und übernommen', low(txt(g, '#rName')) == 'erfundene übung' and g.locator('#rStrip button').count() == 7)
    tap(g, '#rMenu'); tap(g, '[data-act="hist"]'); ok('Verlauf aus dem Training', 'zwei Einträgen' in txt(g, '#dBody')); tap(g, '#dBack'); tap(g, '#dBack')

    # Unterbrechen
    state = lambda g: g.evaluate("[...document.querySelectorAll('#rName,#rSet,#rStrip,#rPlates')].map(e=>e.innerText).join('|')+[...document.querySelectorAll('#numA,#numB')].filter(e=>e.offsetParent).map(e=>e.value)")
    g.locator('#numA').fill('17,5'); g.locator('#numA').blur(); g.wait_for_timeout(50); s0 = state(g); g.reload(); ready(g); ok('Mitten im Satz neu geladen: alles da', state(g) == s0, (s0, state(g)))
    main(g); s0 = state(g); c.close(); c, g = start(); ok('Geschlossen und geöffnet: alles da, Pause läuft', state(g) == s0 and g.locator('#restOn').is_visible())
    g.evaluate("navigator.serviceWorker.ready.then(()=>1)"); g.reload(); ready(g); c.set_offline(True); g.reload(); ready(g); ok('Flugmodus', state(g) == s0); main(g); g.wait_for_timeout(250)
    g.evaluate("localStorage.clear()"); s0 = state(g); g.reload(); ready(g); ok('Zweite Kopie reicht allein', state(g) == s0, (s0, state(g))); c.set_offline(False)
    h2 = page(c, c.new_page()); tap(h2, '#rStrip [data-p="1"]'); s1 = state(h2); g.wait_for_timeout(700); ok('Zweites Fenster: neuerer Stand gilt', state(g) == s1); h2.close(); g.bring_to_front()

    # Beenden mit Bauch-Block, Notiz, Speicherfehler
    tap(g, '#rEnd'); ok('Beenden nennt offene Sätze', 'offen' in txt(g, '.warn')); tap(g, '[data-act="abs"]'); ok('Bauch-Block dazu', g.locator('#rStrip button').count() == 10 and txt(g, '#rSet') == 'Satz 1 von 2')
    main(g); tap(g, '#rEnd'); ok('Bauch-Block nicht doppelt angeboten', g.locator('[data-act="abs"]').count() == 0); g.locator('#fNote').fill('Erfundene Notiz'); shot(g, 'beenden')
    g.evaluate("()=>{window._p=IDBObjectStore.prototype.put;IDBObjectStore.prototype.put=function(){throw new DOMException('voll','QuotaExceededError')}}"); tap(g, '#dMain'); g.locator('#dMsg').wait_for(); ok('Speicherfehler sichtbar, Training bleibt', 'voll' in txt(g, '#dMsg') and not sessions(g)); g.evaluate("()=>{IDBObjectStore.prototype.put=window._p}")
    tap(g, '#dMain'); g.locator('#run').wait_for(state='hidden'); S = sessions(g); ok('Gespeichert mit allem', len(S) == 1 and all(x['done'] for e in S[0]['exercises'] for x in e['sets']) and S[0]['note'] == 'Erfundene Notiz' and S[0]['exercises'][0]['note'] == 'Sitz auf Stufe 4' and S[0]['exercises'][0]['sets'][1]['drops'] == [{'weight': 32.5, 'reps': 6}] and S[0]['locationId'] == 'studio', S)
    ok('Woche zählt, nächster Vorschlag Pull', '1 / 3' in txt(g, '.week') and low(txt(g, '.tplhead strong')) == 'pull')

    # Wenig Zeit, Verwerfen
    tap(g, '[data-act="short"]'); ok('Wenig Zeit', '3 Übungen' in txt(g, '.hero')); begin(g); ok('Nur 3 Übungen', g.locator('#rStrip button').count() == 3); tap(g, '#rEnd'); ok('Ohne Satz nichts zu speichern', g.locator('#dMain').is_hidden()); tap(g, '[data-act="discard"]'); tap(g, '#toastBtn'); ok('Verwerfen rückgängig', g.locator('#run').is_visible()); main(g); tap(g, '#rEnd'); tap(g, '#dMain'); g.locator('#run').wait_for(state='hidden')
    s = sessions(g); ok('Kurzversion zählt voll', len(s) == 2 and any(x['short'] for x in s) and '2 / 3' in txt(g, '.week'))
    # Freies Training, andere Vorlage, anderer Ort
    tap(g, 'summary'); shot(g, 'vorlagen'); tap(g, '[data-act="free"]'); tap(g, '#pList [data-v="unterarmstuetz"]'); ok('Freies Training auf Zeit', low(txt(g, '#rName')) == 'unterarmstütz' and g.locator('#stepA').is_hidden() and not fits(g), fits(g)); tap(g, '#rEnd'); tap(g, '[data-act="discard"]'); g.locator('#run').wait_for(state='hidden')
    tap(g, '.places [data-v="unterwegs"]'); ok('Ort mit einem Tipp', 'Studio' in txt(g, '.places') and 'Maschine' not in txt(g, '.hero')); g.evaluate("document.querySelector('#others').open=true"); g.locator('[data-act="tplPick"]').first.tap(); ok('Andere Vorlage gewählt', 'AUSGEWÄHLT' in txt(g, '.hero').upper())

    # ---------- Sport, Vorlagen, Orte: auch als Entwurf sicher ----------
    tap(g, '[data-act="sport"]'); tap(g, '#dBody [data-v="padel"]'); g.locator('#sMin').fill('90'); g.locator('#sNote').fill('Erfundenes Match'); shot(g, 'sport'); g.wait_for_timeout(100); g.reload(); ready(g)
    ok('Sport-Entwurf bleibt', val(g, '#sMin') == '90' and val(g, '#sNote') == 'Erfundenes Match' and g.locator('#dBody [data-v="padel"]').get_attribute('aria-pressed') == 'true'); tap(g, '#dMain'); toast(g, 'Gespeichert'); ok('Sport zählt extra', '2 / 3' in txt(g, '.week') and len(sessions(g)) == 3)
    g.reload(); ready(g); ok('Entwurf kommt nicht zurück', g.locator('#dialog').is_hidden()); tap(g, '.places [data-v="studio"]')
    tap(g, '.hero [data-act="tplEdit"]'); g.locator('#tName').fill('Mein Test-Tag'); n0 = g.locator('.titem').count(); tap(g, '.titem >> nth=1 >> [data-act="up"]'); tap(g, '.titem >> nth=2 >> [data-act="rm"]'); g.locator('.titem >> nth=0 >> [data-k="sets"]').fill('4'); g.wait_for_timeout(100); shot(g, 'vorlage'); g.reload(); ready(g)
    ok('Vorlagen-Entwurf bleibt', val(g, '#tName') == 'Mein Test-Tag' and g.locator('.titem').count() == n0 - 1); g.locator('.titem >> nth=0 >> [data-k="low"]').fill(''); tap(g, '#dMain'); ok('Leerer Wert wird gemeldet', g.locator('#dMsg').is_visible()); g.locator('.titem >> nth=0 >> [data-k="low"]').fill('6'); tap(g, '#dMain'); toast(g, 'Gespeichert')
    ok('Vorlage geändert', any(x['name'] == 'Mein Test-Tag' and x['items'][0]['sets'] == 4 and x['items'][0]['low'] == 6 for x in data(g, 'templates'))); tap(g, '#toastBtn'); toast(g, 'Rückgängig gemacht'); ok('… rückgängig', not any(x['name'] == 'Mein Test-Tag' for x in data(g, 'templates')))
    tap(g, '[data-act="places"]'); shot(g, 'orte'); tap(g, '#dBody .btn'); g.locator('#lName').fill('Probeplatz'); tap(g, '#dBody [data-v="stange"]'); tap(g, '#dMain'); toast(g, 'Gespeichert'); tap(g, '#dBack'); g.locator('.places .pill', has_text='Probeplatz').tap(); ok('Neuer Ort mit passenden Vorlagen', g.locator('.hero [data-act="start"]').is_visible())

    # ---------- Einspielen: behalten, ersetzen, rückgängig ----------
    g.set_input_files('#file', {'name': 'x.json', 'mimeType': 'application/json', 'buffer': b'{"app":"Filmtagebuch","format":2}'}); toast(g, 'keine Sicherung'); ok('Fremde Datei abgelehnt', len(sessions(g)) == 3)
    g.set_input_files('#file', F1); g.locator('#dialog').wait_for(); ok('Vorschau mit Zahlen', '60' in txt(g, '#dBody') and str(sum(len(e['sets']) for s in DATA['sessions'] for e in s['exercises'])) in txt(g, '#dBody')); shot(g, 'einspielen'); tap(g, '#dMain'); ok('Ohne Wahl passiert nichts', g.locator('#dMsg').is_visible()); tap(g, '#dBack')
    restore(g, F1, 'merge'); ok('Behalten und ergänzen', len(sessions(g)) == 64 and '/ 3' in txt(g, '.week')); restore(g, F1, 'merge'); ok('Nichts doppelt', len(sessions(g)) == 64)
    restore(g, F1, 'replace'); ok('Ersetzen, Wochenziel aus der Datei', len(sessions(g)) == 61 and '/ 4' in txt(g, '.week') and g.locator('.places .pill').count() == 3); tap(g, '#toastBtn'); toast(g, 'Rückgängig gemacht'); ok('Ersetzen rückgängig', len(sessions(g)) == 64 and '/ 3' in txt(g, '.week')); restore(g, F1, 'replace')

    # ---------- Vorschläge aus dem Verlauf ----------
    ok('Letzter Ort, am längsten her', 'Testhalle' in txt(g, '.places [aria-pressed="true"]') and low(txt(g, '.tplhead strong')) == 'push'); g.evaluate("document.querySelector('#others').open=true"); g.locator('[data-act="tplPick"]', has_text='Pull').tap(); begin(g)
    v = lambda: (val(g, '#numA'), val(g, '#numB')); a = v(); ok('Leichter Anfangssatz unverändert', a == ('42,5', '12') and '+1 Wdh' in txt(g, '#rGoal'), a); shot(g, 'vorschlag'); main(g); a = v(); ok('Schwerer Satz +1 Wdh', a == ('62,5', '10'), a); g.locator('#numB').fill('12'); g.locator('#numB').blur(); g.wait_for_timeout(60); main(g); g.wait_for_timeout(500)
    ok('Stempel „Neuer Rekord“', g.locator('#rGoal .stamp').is_visible() and not fits(g), fits(g)); shot(g, 'rekord'); tap(g, '#rEnd'); ok('Rekord im Abschluss', 'NEUER REKORD' in txt(g, '.recs').upper() and '62,5 × 12' in txt(g, '.recs')); shot(g, 'abschluss-rekord'); tap(g, '#dMain'); g.locator('#run').wait_for(state='hidden')
    tap(g, '.places [data-v="kammerl"]'); begin(g); tap(g, '#rStrip [data-p="1"]'); ok('Festes Gewicht vorbelegt', val(g, '#numA') == '6'); tap(g, '#rEnd'); tap(g, '[data-act="discard"]'); g.locator('#run').wait_for(state='hidden')

    # ---------- Verlauf und Statistik ----------
    tab(g, 'hist'); ok('Verlauf', g.locator('.sess').count() == 62 and wide(g)); shot(g, 'verlauf'); g.locator('.sess', has_text='Laufen').tap(); ok('Sporteintrag', '7,5 km' in txt(g, '#dBody') and 'Erfundene Runde' in txt(g, '#dBody')); tap(g, '#dBack')
    g.locator('.sess', has_text='Push').first.tap(); shot(g, 'training-detail'); before = [x for x in sessions(g) if x['id'] == 's57'][0]; tap(g, '[data-act="change"]'); g.locator('.wex >> nth=0 >> [data-k="weight"]').first.fill('99,5'); tap(g, '.wex >> nth=0 >> [data-act="plusSet"]'); tap(g, '.wex >> nth=2 >> [data-act="rmEx"]'); g.locator('#wDate').fill(ago(5)); g.wait_for_timeout(100); shot(g, 'training-bearbeiten'); g.reload(); ready(g)
    ok('Entwurf beim Bearbeiten bleibt', '99,5' == g.locator('.wex [data-k="weight"]').first.input_value() and g.locator('.wex').count() == 2); ok('Bearbeiten passt in die Breite', wide(g)); tap(g, '#dMain'); toast(g, 'Geändert'); e = [x for x in sessions(g) if x['id'] == 's57'][0]; ok('Geändert', e['exercises'][0]['sets'][0]['weight'] == 99.5 and len(e['exercises'][0]['sets']) == 4 and len(e['exercises']) == 2 and e['date'] == ago(5))
    tap(g, '#toastBtn'); toast(g, 'Rückgängig gemacht'); e = [x for x in sessions(g) if x['id'] == 's57'][0]; ok('… rückgängig', e['exercises'] == before['exercises'] and e['date'] == before['date'])
    tab(g, 'hist'); g.locator('.sess').nth(3).tap(); tap(g, '[data-act="del"]'); toast(g, 'Gelöscht'); ok('Gelöscht', len(sessions(g)) == 61); tap(g, '#toastBtn'); toast(g, 'Rückgängig gemacht'); ok('Löschen rückgängig', len(sessions(g)) == 62)
    tap(g, '#v-hist [data-v="stats"]'); ok('Statistik', g.locator('.muscles>div').count() == 10 and g.locator('.weeks button').count() == 12 and wide(g)); g.evaluate("document.body.style.height='auto'"); n[0] += 1
    if SHOTS: g.screenshot(path=f'{SHOTS}/{n[0]:02d}-statistik.png', full_page=True)
    g.locator('.weeks button').nth(5).tap(); ok('Balken öffnet die Woche', g.locator('.weeks button').nth(5).get_attribute('aria-pressed') == 'true'); tap(g, '[data-act="week"][data-v="1"]'); ok('Woche vor', g.locator('.weeks button').nth(6).get_attribute('aria-pressed') == 'true')
    tap(g, '[data-act="allEx"]'); g.locator('#v-hist .vrow', has_text='Latzug').tap(); ok('Verlauf pro Übung mit Kurve', g.locator('.curve circle').count() == 20 or g.locator('.curve circle').count() == 21, g.locator('.curve circle').count()); a = txt(g, '.curveval'); g.locator('.curve rect').nth(2).tap(); ok('Punkt antippen zeigt Wert', txt(g, '.curveval') != a); shot(g, 'uebung'); tap(g, '#dBody [data-v="max"]'); ok('Geschätztes Maximum', 'Wiederholung um' in txt(g, '#dBody'))
    tap(g, '[data-act="change"]'); shot(g, 'uebung-bearbeiten'); g.locator('#xStep').fill('5'); tap(g, '#dMain'); toast(g, 'Gespeichert'); x = [x for x in data(g, 'exercises') if x['id'] == 'latzug']; ok('Eingebaute Übung geändert, Name bleibt übersetzt', x and x[0]['step'] == 5 and x[0]['name'] is None, x); tap(g, '#dBack')
    tap(g, '[data-act="poster"]'); g.locator('.poster').wait_for(); g.wait_for_timeout(200); shot(g, 'wochenbild')
    with g.expect_download() as d: tap(g, '#dMain')
    ok('Wochenbild als Bild', d.value.suggested_filename.endswith('.png')); tap(g, '#dBack')

    # ---------- Mehr ----------
    tab(g, 'more'); ok('Mehr passt auf den Bildschirm', wide(g) and g.locator('.foot').bounding_box()['y'] < 560, g.locator('.foot').bounding_box()); shot(g, 'mehr'); page_ = lambda k: tap(g, f'.menu [data-v="{k}"]')
    page_('settings'); shot(g, 'einstellungen'); g.locator('#oGoal').fill('5'); tap(g, '[data-act="sound"]'); g.wait_for_timeout(150); s = data(g, 'settings'); ok('Einstellungen', s['weeklyGoal'] == 5 and s['sound'] is False); tap(g, '[data-act="sound"]'); g.locator('#oGoal').fill('4'); g.wait_for_timeout(150); tap(g, '#dBack')
    page_('export'); t_ = val(g, '#exText'); ok('Text-Export', t_.count('Push') >= 20 and '↘' in t_ and 'Laufen' in t_ and 'Testhalle' in t_); tap(g, '#dBack'); page_('backup'); shot(g, 'sicherung')
    with g.expect_download() as d: tap(g, '#dBody [data-act="backup"]')
    F2 = tmp + '/sicherung.txt'; d.value.save_as(F2); B = json.load(open(F2)); g.wait_for_timeout(200); ok('Sicherung vollständig', len(B['sessions']) == 65 - 3 + 0 or len([x for x in B['sessions'] if not x['deletedAt']]) == 62, len(B['sessions'])); ok('Datum der Sicherung', 'Letzte Sicherung' in txt(g, '#dBody')); tap(g, '#dBack')
    page_('colors'); shot(g, 'farben')
    for th in ('mecca', 'eisenkeller', 'boxhalle', 'freiluft'):
        tap(g, f'[data-v="{th}"]'); g.wait_for_timeout(80); tap(g, '#dBack'); tab(g, 'train'); shot(g, 'farbe-' + th); tap(g, '.places [data-v="halle"]'); begin(g); main(g); g.wait_for_timeout(500); shot(g, 'farbe-' + th + '-training'); tap(g, '#rEnd'); tap(g, '[data-act="discard"]'); g.locator('#run').wait_for(state='hidden'); tab(g, 'hist'); shot(g, 'farbe-' + th + '-verlauf'); tab(g, 'more'); page_('colors')
    c.close(); c, g = start(); ok('Farbwelt bleibt nach Neustart', g.evaluate("document.documentElement.dataset.theme") == 'freiluft')

    # Update
    begin(g); main(g); s0 = state(g); vf = www + '/trainingsbuch/js/version.js'; s = open(vf).read(); open(vf, 'w').write(re.sub(r"'[^']+'", "'probe-1'", s)); g.evaluate("navigator.serviceWorker.getRegistration().then(r=>r.update())"); g.wait_for_selector('[data-act="update"]', state='attached'); ok('Update stört das Training nicht', state(g) == s0)
    tap(g, '#rEnd'); tap(g, '#dMain'); g.locator('#run').wait_for(state='hidden'); k = len(sessions(g)); tap(g, '[data-act="update"]'); g.wait_for_timeout(1500); ready(g); tab(g, 'more'); ok('Update auf Knopfdruck, Daten bleiben', 'probe-1' in txt(g, '.foot') and len(sessions(g)) == k); ok('Keine Fehler, keine externen Anfragen', not g.errs and not g.ext, (g.errs, g.ext)); c.close(); open(vf, 'w').write(s)

    # ---------- Leeres Gerät, Englisch, klein: Sicherung identisch, alles übersetzt ----------
    c, g = start('en', 'en-US', 'klein'); restore(g, F2); same = {k: data(g, k) for k in ('sessions', 'exercises', 'templates', 'locations')}
    ok('Sicherung und Einspielen identisch', same == {k: B[k] for k in same}, [k for k in same if same[k] != B[k]])
    german = r'\b(und|Satz|Sätze|Pause|Wdh|Übung|Übungen|Uhr|Woche|Ziel|Ort|Sicherung|Rücken|Brust)\b'; own = r'Erfunden\w*[^\n]*|Testhalle|Probekammerl|Musterwiese|Kammerl-Push|Deutsch|Sitz 4'; bad_, tiny = [], []
    def look(name):
        t = re.sub(own, '', txt(g, '#dialog') if g.locator('#dialog').is_visible() else txt(g, '#run') if g.locator('#run').is_visible() else txt(g, '#home')); r = re.findall(r'.{0,12}' + german + r'.{0,12}', t)
        if re.search(german, t): bad_.append((name, re.search(r'.{0,15}' + german + r'.{0,15}', t).group(0)))
        if not wide(g): bad_.append((name, 'zu breit'))
        tiny.extend((name, x) for x in small(g))
    look('home'); tap(g, 'summary'); look('templates'); tap(g, '.hero [data-act="tplEdit"]'); look('template'); shot(g, 'en-vorlage'); tap(g, '#dBack'); tap(g, '[data-act="places"]'); look('places'); tap(g, '#dBody .vrow >> nth=0'); look('place'); tap(g, '#dBack'); tap(g, '#dBack'); tap(g, '[data-act="sport"]'); look('sport'); shot(g, 'en-sport'); tap(g, '#dBack')
    tab(g, 'hist'); look('history'); g.locator('.sess').nth(1).tap(); look('session'); tap(g, '[data-act="change"]'); look('edit'); shot(g, 'en-bearbeiten'); tap(g, '#dBack'); tap(g, '#dBack'); tap(g, '#v-hist [data-v="stats"]'); look('stats'); g.locator('#v-hist .vrow').first.tap(); look('exercise'); tap(g, '[data-act="change"]'); look('exercise edit'); tap(g, '#dBack'); tap(g, '#dBack'); tab(g, 'more'); look('more')
    for k in ('colors', 'backup', 'settings'): tap(g, f'.menu [data-v="{k}"]'); look(k); tap(g, '#dBack')
    tab(g, 'train'); begin(g); look('run'); tap(g, '#rMenu'); look('options'); tap(g, '#dBack'); main(g); tap(g, '#rEnd'); look('finish'); tap(g, '#dBack')
    ok('Englisch auf 320 px: übersetzt und in der Breite', not bad_, bad_[:6]); ok('Tippflächen mindestens 48 px', not tiny, tiny[:8]); ok('Keine Fehler (englisch)', not g.errs and not g.ext, (g.errs, g.ext)); c.close()

    # ---------- Pausentimer mit vorgestellter Uhr ----------
    c, g = start('t'); setup(g); g.clock.install(); g.reload(); ready(g); g.evaluate("()=>{window._v=0;navigator.vibrate=()=>{window._v++;return true};window._w=0;Object.defineProperty(navigator,'wakeLock',{value:{request:async()=>{window._w++;return{release:async()=>{window._w--},addEventListener(){}}}}})}")
    def step(ms=600): g.clock.run_for(ms)
    begin(g); step(); g.locator('#numA').fill('40'); g.locator('#numA').blur(); tap(g, '#rMain'); tap(g, '#restPlus'); a = txt(g, '#restT'); tap(g, '#restMinus'); b = txt(g, '#restT'); ok('±15 Sekunden', a.startswith('2:1') and re.match('2:00|1:59', b), (a, b)); step(121000); ok('Pause vorbei: genau ein Signal', g.evaluate('window._v') == 1 and 'Pause vorbei' in txt(g, '#restL'))
    tap(g, '#rMain'); g.clock.fast_forward(300000); step(500); ok('Lange im Hintergrund: Zeit stimmt, kein spätes Läuten', g.evaluate('window._v') == 1 and re.search(r'seit 3:0\d', txt(g, '#restL')), txt(g, '#restL'))
    tap(g, '#rMain'); step(); ok('Letzter Satz', label(g) == 'Weiter: Butterfly'); tap(g, '#restSkip'); ok('Stopp führt direkt zur nächsten Übung', low(txt(g, '#rName')) == 'butterfly' and g.locator('#restOn').is_hidden()); step(); g.locator('#numA').fill('40'); g.locator('#numA').blur()
    for _ in range(3): tap(g, '#rMain'); step()
    step(91000); ok('Auslaufen führt von selbst weiter', low(txt(g, '#rName')) == 'schulterdrücken an der maschine' and '0 / 3' in txt(g, '#rStrip [data-p="2"]')); tap(g, '#rStrip [data-p="1"]'); step(5000); ok('Fertige Übung ansehen: kein Wegspringen', low(txt(g, '#rName')) == 'butterfly')
    on = g.evaluate('window._w'); tap(g, '#rEnd'); tap(g, '#dMain'); g.locator('#run').wait_for(state='hidden'); ok('Bildschirm bleibt nur im Training an', on == 1 and g.evaluate('window._w') == 0, on)
    # Nächstes Mal, Erinnerung
    g.clock.fast_forward(8 * 86400000); g.reload(); ready(g); ok('Erinnerung an die Sicherung nach 7 Tagen', 'Noch keine Sicherung' in txt(g, '#banners')); ok('Keine Fehler (Timer)', not g.errs, g.errs); c.close()

    # ---------- Ganze Trainings: Studio, daheim, ohne Geräte, in allen Größen ----------
    for i, (size, lang, place, gear) in enumerate([('klein', 'de-AT', 0, None), ('mittel', 'en-US', 1, 'kurzhantel'), ('normal', 'de-AT', 2, None), ('gross', 'de-AT', 0, None), ('klein', 'de-AT', 2, None)]):
        c, g = start(f's{i}', lang, size)
        if place: tap(g, '[data-act="wPlace"][data-v="0"]'); tap(g, f'[data-act="wPlace"][data-v="{place}"]')
        if gear: tap(g, f'[data-act="wGear"][data-v="{place}.{gear}"]')
        setup(g); probs = []
        for k in range(3):
            begin(g); m = sum(int(x) for x in re.findall(r'/ (\d)', txt(g, '#rStrip'))); probs += play(g); got = int(txt(g, '.tiles div >> nth=1').split()[-1]); probs += [] if got == m else [('Sätze', got, m)]
            if k == 0 and i in (0, 3): shot(g, f'{size}-ende')
            tap(g, '#dMain'); g.locator('#run').wait_for(state='hidden')
        ok(f'{["Studio", "Daheim", "Unterwegs"][place]}, {size}: Push, Pull und Beine ohne Scrollen', not probs and len(sessions(g)) == 3, probs[:5]); begin(g); main(g); g.wait_for_timeout(500); p2 = fits(g); ok('  zweites Mal mit Vorschlägen', not p2 and '+' in txt(g, '#rGoal') or 'REKORD' in txt(g, '#rGoal').upper() or 'RECORD' in txt(g, '#rGoal').upper(), (p2, txt(g, '#rGoal'))); shot(g, f'{size}-{place}-zweites'); ok('  keine Fehler', not g.errs and not g.ext, (g.errs, g.ext)); c.close()

    # ---------- Android: Sicherung als .txt, ruhige Bewegung ----------
    c, g = start('d', reduced_motion='reduce', user_agent='Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/140 Mobile Safari/537.36'); restore(g, F2); g.evaluate("()=>{navigator.canShare=()=>true;navigator.share=async d=>{window._s=d.files[0].name+'|'+d.files[0].type}}"); tab(g, 'more'); tap(g, '.menu [data-v="backup"]'); tap(g, '#dBody [data-act="backup"]'); toast(g, 'Sicherung erstellt'); ok('Android teilt .txt', re.match(r'trainingsbuch-sicherung-.*\.txt\|text/plain', g.evaluate('window._s'))); c.close()

    # ---------- Neben dem Filmtagebuch unter derselben Adresse ----------
    if NEXT:
        FT = BASE + 'filmtagebuch/'; c, f = start('n', url=FT); f.evaluate("navigator.serviceWorker.ready.then(()=>1)")
        f.locator('#fab').tap(); f.keyboard.type('Erfundener Nachbarfilm'); tap(f, '#fYes'); tap(f, '#fSave'); f.locator('#sheet').wait_for(state='hidden')
        f.locator('#fab').tap(); f.keyboard.type('Offener Entwurf'); f.wait_for_timeout(200)
        g = page(c, c.new_page()); g.evaluate("navigator.serviceWorker.ready.then(()=>1)"); g.reload(); ready(g); setup(g); begin(g); g.locator('#numA').fill('40'); g.locator('#numA').blur(); main(g)
        appid = lambda x: c.new_cdp_session(x).send('Page.getAppId')['appId']
        ok('Für das Handy zwei verschiedene Apps', appid(g) != appid(f), (appid(g), appid(f)))
        keys = g.evaluate("caches.keys()"); ok('Beide Zwischenspeicher da', any(k.startswith('filmtagebuch-') for k in keys) and any(k.startswith('trainingsbuch-') for k in keys), keys)
        s = open(vf).read(); open(vf, 'w').write(re.sub(r"'[^']+'", "'probe-2'", s)); g.evaluate("navigator.serviceWorker.getRegistration().then(r=>r.update())"); g.wait_for_selector('[data-act="update"]', state='attached'); tap(g, '#rEnd'); tap(g, '#dMain'); g.locator('#run').wait_for(state='hidden'); tap(g, '[data-act="update"]'); g.wait_for_timeout(1500); ready(g); tab(g, 'more'); g.locator('.foot', has_text='probe-2').wait_for()
        keys = g.evaluate("caches.keys()"); ok('Update räumt nur Eigenes auf', len([k for k in keys if k.startswith('filmtagebuch-')]) == 1 and [k for k in keys if k.startswith('trainingsbuch-')] == ['trainingsbuch-probe-2'], keys)
        c.set_offline(True); f.reload(); ready(f); g.reload(); ready(g)
        ok('Beide offline, Daten getrennt und vollständig', f.locator('#fTitle').input_value() == 'Offener Entwurf' and f.evaluate("async()=>(await import('./js/store.js')).data.entries.length") == 1 and len(sessions(g)) == 1)
        names = g.evaluate("async()=>[(await indexedDB.databases()).map(d=>d.name).sort(),Object.keys(localStorage).sort()]"); ok('Eigene Namen', all(k.startswith(('filmtagebuch', 'trainingsbuch')) for k in names[0] + names[1]), names)
        ok('Keine Fehler (beide)', not g.errs and not f.errs, (g.errs, f.errs)); c.close()
srv.shutdown(); shutil.rmtree(tmp, True); shutil.rmtree(www, True); print('Fertig:', 'alles in Ordnung' if not bad else f'{bad} Fehler'); sys.exit(bool(bad))
