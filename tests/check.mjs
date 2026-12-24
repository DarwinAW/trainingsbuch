// Schnelle Prüfung ohne Browser: node tests/check.mjs
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = f => readFileSync(join(root, f), 'utf8');
let bad = 0; const no = m => { bad++; console.error('✗ ' + m); };
const files = []; (function walk(d) { for (const n of readdirSync(d)) { if (n.startsWith('.') || n === 'node_modules' || n === '__pycache__') continue; const p = join(d, n); statSync(p).isDirectory() ? walk(p) : files.push(relative(root, p)); } })(root);

// 1. Beide Sprachen haben dieselben Schlüssel, und jeder verwendete Text ist vorhanden
const de = (await import('../js/lang/de.js')).default, en = (await import('../js/lang/en.js')).default;
for (const k of Object.keys(de)) { if (!(k in en)) no('fehlt in en: ' + k); else if (typeof de[k] !== typeof en[k] || de[k].length !== en[k].length && typeof de[k] === 'function') no('unterschiedliche Art: ' + k); }
for (const k of Object.keys(en)) if (!(k in de)) no('fehlt in de: ' + k);
const code = files.filter(f => /^js\/[^/]+\.js$/.test(f) || f === 'index.html').map(read).join('\n');
const used = new Set([...code.matchAll(/data-(?:t|al)="(\w+)"/g), ...code.matchAll(/\bt\('(\w+)'/g)].map(m => m[1]));
for (const k of used) if (!(k in de)) no('Text fehlt: ' + k);
for (const k of Object.keys(de)) if (!used.has(k) && !code.includes(`'${k}'`)) no('Text unbenutzt: ' + k);

// 2. Alle App-Dateien sind für den Offline-Betrieb gelistet
const list = [...read('sw.js').matchAll(/'((?:css|js|fonts|icons)\/[^']+|manifest\.webmanifest)'/g)].map(m => m[1]);
const app = files.filter(f => /^(css|js|fonts|icons)\//.test(f) && !f.endsWith('.txt'));
for (const f of app) if (!list.includes(f)) no('nicht offline verfügbar: ' + f);
for (const f of list) if (!files.includes(f)) no('gibt es nicht: ' + f);

// 3. Keine externen Adressen, keine Datendateien
for (const f of files.filter(f => /\.(js|css|html|webmanifest)$/.test(f))) if (!['js/cloud.js', 'index.html'].includes(f) && /https?:\/\//.test(read(f)) || f === 'index.html' && (read(f).match(/https?:\/\/[^\s;"]+/g) || []).some(u => !/^https:\/\/(identitytoolkit|securetoken|firestore)\.googleapis\.com$/.test(u))) no('externe Adresse in ' + f);
for (const f of files.filter(f => f !== 'package.json')) if (/\.(json|csv|pdf|xlsx|zip)$/i.test(f) || /sicherung|backup/i.test(f)) no('Datendatei im Repository: ' + f);

// 4. Eigene Namen, weil andere Apps unter derselben Adresse laufen
if (JSON.parse(read('manifest.webmanifest')).id !== '/trainingsbuch/') no('Kennung der App muss /trainingsbuch/ sein');
if (!/DB_NAME = 'trainingsbuch'/.test(read('js/store.js')) || !/DRAFT_KEY = DB_NAME \+ '-/.test(read('js/store.js'))) no('Speichername');
if (!/PREFIX = 'trainingsbuch-'/.test(read('sw.js'))) no('Zwischenspeicher');
for (const f of files.filter(f => /^js\/.*\.js$/.test(f) && f !== 'js/store.js')) if (f !== 'js/theme.js' && /localStorage|indexedDB/.test(read(f))) no('Speicherzugriff außerhalb von store.js: ' + f);

// 5. Farben: Text gut lesbar (Kontrast mindestens 4,5), keine festen Farben außerhalb von themes.css
const themes = [...read('css/themes.css').matchAll(/\[data-theme=(\w+)\]\{([^}]+)\}/g)].map(m => [m[1], Object.fromEntries(m[2].split(';').map(x => x.slice(2).split(':')))]);
const lum = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(c => c <= .03928 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4).reduce((s, c, i) => s + c * [.2126, .7152, .0722][i], 0);
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + .05) / (y + .05); };
if (themes.length !== 5) no('Farbwelten: ' + themes.length);
for (const [n, c] of themes) { if (Object.keys(c).join() !== Object.keys(themes[0][1]).join()) no('Farbnamen verschieden: ' + n); if (!read('js/theme.js').includes(`'${n}'`) || !de.themes[n] || !en.themes[n]) no('Farbwelt ohne Name: ' + n); if (ratio(c.sport, c.surface) < 2.4) no(n + ': Sportfarbe'); }
if (!/KEY = 'trainingsbuch-/.test(read('js/theme.js'))) no('Name der Farbkopie');
// 6. Listen in beiden Sprachen gleich, alle Übungen vollständig
for (const k of Object.keys(de)) if (de[k] && typeof de[k] === 'object' && Object.keys(de[k]).join() !== Object.keys(en[k]).join()) no('Liste verschieden: ' + k);
const cat = await import('../js/catalog.js');
for (const x of cat.BUILTIN) if (!x.names.de || !x.names.en || !de.groups[x.group] || x.group2 && !de.groups[x.group2] || x.low > x.high || !x.equipment.every(e => cat.EQUIPMENT.includes(e))) no('Übung unvollständig: ' + x.id);
if (new Set(cat.BUILTIN.map(x => x.id)).size !== cat.BUILTIN.length) no('Übung doppelt');
for (const [n, c] of themes) for (const p of 'ink/bg ink/surface ink/raised ink/field ink/soft muted/bg muted/surface muted/field hi/bg hi/surface hi/raised hi/soft hi/field on-main/main on-accent/accent on-accent/sport err/err-bg err/bg ink/err-bg'.split(' ')) { const [a, b] = p.split('/'), r = ratio(c[a], c[b]); if (r < 4.5) no(`${n}: ${p} nur ${r.toFixed(2)}`); }
if (/#[0-9A-Fa-f]{6}\b/.test(read('css/app.css') + code.replace(/content="#\w+"/, ''))) no('feste Farbe außerhalb von themes.css');
console.log(bad ? bad + ' Fehler' : `✓ alles in Ordnung (${Object.keys(de).length} Texte, ${app.length} Dateien)`); process.exit(bad ? 1 : 0);
