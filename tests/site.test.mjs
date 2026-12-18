import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { hasAnalyticsConsent, initCloudflareWebAnalytics, loadCloudflareWebAnalytics, shouldLoadCloudflareWebAnalytics } from '../docs/cloudflare-analytics.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'docs');

const walk = dir => readdirSync(dir).flatMap(name => {
  const path = join(dir, name);
  return statSync(path).isDirectory() ? walk(path) : [path];
});
const pages = walk(root).filter(file => file.endsWith('.html'));
const rel = file => file.slice(root.length + 1).replaceAll('\\', '/');

const attributes = (html, tag, attribute) => [...html.matchAll(new RegExp(`<${tag}\\b[^>]*?\\s${attribute}="([^"]*)"`, 'gi'))].map(match => match[1]);
const isLocal = value => value && !/^([a-z][a-z0-9+.-]*:|\/\/|#)/i.test(value);
const target = (page, value) => {
  const path = value.split(/[?#]/)[0];
  return path.startsWith('/') ? join(root, path) : resolve(dirname(page), path);
};

test('US-1168 : politique de confidentialité décrit l’inventaire, les durées et les sous-traitants', () => {
  const html = readDoc('politique-confidentialite.html');
  assert.match(html, /Données collectées, finalités et inventaire/);
  assert.match(html, /Durées de conservation/);
  assert.match(html, /Destinataires et hébergement/);
  assert.match(html, /exporter vos données personnelles[\s\S]*en JSON/i);
  assert.match(html, /gel de conservation/i);
  assert.match(html, /hébergeur technique/i);
  assert.match(html, /suppression[\s\S]*compte/i);
});

test('le site contient au moins une page', () => {
  assert.ok(pages.length > 0);
  assert.ok(existsSync(join(root, 'index.html')));
});

const headerOf = html => /<header class="site-header"[\s\S]*?<\/header>/.exec(html)?.[0] ?? '';
const readDoc = name => readFileSync(join(root, name), 'utf8');
const normalizeHeader = html => headerOf(html).replaceAll(/(href|src)="\//g, '$1="');

test('en-tête identique sur toutes les pages, 404 comprise (chemins racine normalisés)', () => {
  const reference = headerOf(readDoc('index.html'));
  assert.ok(reference.length > 0);
  for (const page of pages) assert.equal(normalizeHeader(readFileSync(page, 'utf8')), reference, rel(page));
});

test('en-tête : trois sous-menus, À propos et bouton de démonstration', () => {
  const header = headerOf(readDoc('index.html'));
  assert.equal((header.match(/class="has-mega"/g) ?? []).length, 3);
  for (const label of ['Solutions', 'Produits', 'Engagements', 'À propos', 'Demander une démonstration']) assert.ok(header.includes(`>${label}<`), label);
});

test('chaque page avec en-tête charge menu.js avant script.js et déclare les icônes utilisées', () => {
  for (const page of pages) {
    const html = readFileSync(page, 'utf8');
    assert.ok(html.search(/menu\.js\?v=2/) > -1 && html.search(/menu\.js\?v=2/) < html.search(/script\.js\?v=11/), rel(page));
    const defined = new Set([...html.matchAll(/<symbol id="(i-[a-z-]+)"/g)].map(match => match[1]));
    for (const used of html.matchAll(/<use href="#(i-[a-z-]+)"/g)) assert.ok(defined.has(used[1]), `${rel(page)} : ${used[1]}`);
  }
});

test('index : Bridge renommé avec ancre de compatibilité, traçabilité et renvois', () => {
  const html = readDoc('index.html');
  assert.match(html, /OleaSense Bridge/);
  assert.doesNotMatch(html, /pont agro-huilerie/i);
  assert.match(html, /id="solution-pont"/);
  const trace = /<section id="tracabilite"[\s\S]*?<\/section>/.exec(html)?.[0] ?? '';
  for (const step of ['Parcelle', 'Remorque', 'Cuve', 'Certificat']) assert.ok(trace.includes(step), step);
  assert.match(trace, /id="tracabilite-cta"[^>]*href="#contact"/);
  const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map(match => match[1]);
  assert.equal(new Set(ids).size, ids.length);
});

test('index : ancre Bridge, sans renvoi vers le calcul de gain', () => {
  const html = readDoc('index.html');
  assert.match(html, /<article id="solution-bridge"/);
  assert.match(html, /<span id="solution-pont"/);
  assert.doesNotMatch(html, /offres-renvoi-gain|simulations\.html#gain/);
});

test('contenu : bilan carbone présenté, aucune référence aux drones', () => {
  const html = readDoc('index.html');
  const offers = JSON.parse(readDoc('data/offres.json'));
  assert.match(html, /bilan carbone/i);
  assert.ok(offers.offres.some(offre => offre.inclus.some(item => /bilan carbone/i.test(item))));

  for (const file of [
    ...pages,
    join(root, 'data', 'offres.json')
  ]) {
    const content = readFileSync(file, 'utf8');
    assert.doesNotMatch(content, /\bdrone\b/i, rel(file));
  }
});

const css = readDoc('styles.css');
const rootVar = name => new RegExp(`--${name}:\\s*([^;]+);`).exec(css)?.[1].trim();

test('barres de défilement : règles globales uniques dans styles.css', () => {
  assert.equal((css.match(/scrollbar-width:\s*thin/g) ?? []).length, 1);
  assert.equal((css.match(/scrollbar-color:\s*var\(--scroll-thumb\) var\(--scroll-track\)/g) ?? []).length, 1);
  assert.match(css, /::-webkit-scrollbar\s*\{\s*width:\s*8px;\s*height:\s*8px;\s*\}/);
  assert.match(css, /::-webkit-scrollbar-track\s*\{\s*background:\s*var\(--scroll-track\)/);
  assert.match(css, /::-webkit-scrollbar-thumb\s*\{[^}]*background-clip:\s*padding-box;[^}]*border:\s*2px solid transparent;[^}]*border-radius:\s*999px/);
  assert.match(css, /::-webkit-scrollbar-button\s*\{\s*display:\s*none/);
  assert.equal(rootVar('scroll-track'), 'transparent');
});

test('barres de défilement : aucune redéfinition locale ni couleur en dur', () => {
  assert.doesNotMatch(readDoc('consent.css'), /scrollbar/);
  for (const page of pages) assert.doesNotMatch(readFileSync(page, 'utf8'), /scrollbar/, rel(page));
  const scrollRules = css.split('\n').filter(line => /scrollbar/.test(line) && !/^\s*(\/\*|\*|@supports)/.test(line));
  for (const line of scrollRules) assert.doesNotMatch(line, /#[0-9a-f]{3,6}\b|rgba?\(/i, line);
});

const alpha = value => Number(/rgba\([^,]+,[^,]+,[^,]+,\s*([\d.]+)\)/.exec(value)?.[1]);
const rgb = value => /rgba\((\d+),\s*(\d+),\s*(\d+)/.exec(value).slice(1, 4).map(Number);

test('barres de défilement : pouce translucide plus soutenu au survol, contraste ≥ 3:1', async () => {
  const { contrastRatio } = await import('./contrast.mjs');
  const thumb = rootVar('scroll-thumb');
  const hover = rootVar('scroll-thumb-hover');
  assert.ok(alpha(hover) > alpha(thumb));
  assert.ok(alpha(thumb) < 1);
  const cream = rootVar('cream');
  const base = rgb('rgba(250, 249, 245, 1)');
  const hex = ([r, g, b]) => `#${[r, g, b].map(c => Math.round(c).toString(16).padStart(2, '0')).join('')}`;
  for (const value of [thumb, hover]) {
    const [r, g, b] = rgb(value);
    const a = alpha(value);
    const composite = [r, g, b].map((c, i) => c * a + base[i] * (1 - a));
    assert.ok(contrastRatio(hex(composite), cream) >= 3, value);
  }
  assert.match(css, /::-webkit-scrollbar-thumb:hover,\s*::-webkit-scrollbar-thumb:active\s*\{[^}]*var\(--scroll-thumb-hover\)/);
});

test('défilement doux et mouvements réduits conservés', () => {
  assert.match(css, /html\s*\{\s*scroll-behavior:\s*smooth;\s*scroll-padding-top:\s*5rem;\s*\}/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)[\s\S]*html\s*\{\s*scroll-behavior:\s*auto;/);
  assert.doesNotMatch(css, /scrollbar-gutter/);
});

test('index : table-wrap de la comparaison atteignable au clavier avec nom accessible', () => {
  const html = readDoc('index.html');
  const tag = /<div class="table-wrap[^"]*"[^>]*>/.exec(html)?.[0] ?? '';
  assert.match(tag, /tabindex="0"/);
  assert.match(tag, /role="region"/);
  const label = /aria-label="([^"]+)"/.exec(tag)?.[1];
  assert.ok(label);
  assert.ok(html.includes(`<caption>${label}</caption>`));
  assert.match(css, /\.table-wrap:focus-visible\s*\{[^}]*var\(--focus\)/);
});

test('barres de défilement : pouce vert foncé de la charte (--deep) translucide au repos', () => {
  assert.equal(rootVar('deep'), '#123d2e');
  assert.equal(rootVar('scroll-thumb'), 'rgba(18, 61, 46, 0.6)');
  assert.equal(rootVar('scroll-thumb-hover'), 'rgba(18, 61, 46, 0.85)');
});

test('barres de défilement : règles ::-webkit-scrollbar réservées au repli @supports not (scrollbar-color)', () => {
  const fallback = /@supports not \(scrollbar-color: auto\)\s*\{([\s\S]*?)\n\}/.exec(css)?.[1] ?? '';
  assert.match(fallback, /::-webkit-scrollbar\s*\{\s*width:\s*8px;\s*height:\s*8px;\s*\}/);
  assert.match(fallback, /::-webkit-scrollbar-thumb:hover,\s*::-webkit-scrollbar-thumb:active/);
  assert.match(fallback, /::-webkit-scrollbar-button\s*\{\s*display:\s*none/);
});

test('barres de défilement : seules zones défilantes .main-nav (mobile) et .table-wrap, sans double ascenseur CSS', () => {
  const scrollers = [...css.matchAll(/([^{}]+)\{[^{}]*overflow(?:-[xy])?:\s*(?:auto|scroll)\b[^{}]*\}/g)].map(match => match[1].trim()).sort();
  assert.deepEqual(scrollers, ['.main-nav', '.table-wrap']);
  assert.match(css, /@media \(max-width: 1023px\)[\s\S]*\.main-nav\s*\{[^}]*overflow-y:\s*auto/);
});

test('barres de défilement : aucune bibliothèque de défilement ni script ajouté', () => {
  assert.doesNotMatch(css, /<script|javascript:/i);
  for (const page of pages) assert.doesNotMatch(readFileSync(page, 'utf8'), /simplebar|overlayscrollbars|perfect-?scrollbar|lenis|locomotive/i, rel(page));
});

for (const page of pages) {
  const html = readFileSync(page, 'utf8');

  test(`${rel(page)} : structure de base`, () => {
    assert.match(html, /<html[^>]*\slang="fr"/i, 'attribut lang="fr" requis');
    assert.match(html, /<title>[^<]+<\/title>/i, 'titre requis');
    assert.equal((html.match(/<h1\b/gi) ?? []).length, 1, 'un seul h1');
  });

  test(`${rel(page)} : liens, images et ressources locales existent`, () => {
    const references = [
      ...attributes(html, 'a', 'href'), ...attributes(html, 'link', 'href'), ...attributes(html, 'img', 'src'),
      ...attributes(html, 'script', 'src')
    ].filter(isLocal);
    for (const value of references) assert.ok(existsSync(target(page, value)), `${value} introuvable`);
  });

  test(`${rel(page)} : ancres internes et textes alternatifs`, () => {
    const ids = new Set(attributes(html, '[a-z0-9]+', 'id'));
    for (const value of attributes(html, 'a', 'href').filter(item => item.startsWith('#') && item.length > 1)) {
      assert.ok(ids.has(value.slice(1)), `ancre ${value} sans id correspondant`);
    }
    for (const image of html.match(/<img\b[^>]*>/gi) ?? []) assert.match(image, /\salt="/i, `image sans alt : ${image.slice(0, 80)}`);
  });

  test(`${rel(page)} : aucune ressource externe chargée (RGPD)`, () => {
    const resourceLinks = (html.match(/<link\b[^>]*\srel="(?:stylesheet|preload|preconnect|icon)[^"]*"[^>]*>/gi) ?? [])
      .map(tag => /\shref="([^"]*)"/i.exec(tag)?.[1]).filter(Boolean);
    const loaded = [...resourceLinks, ...attributes(html, 'img', 'src'), ...attributes(html, 'script', 'src'), ...attributes(html, 'source', 'src')];
    for (const value of loaded.filter(item => /^(https?:)?\/\//i.test(item))) {
      assert.fail(`ressource externe chargée : ${value} (héberger localement)`);
    }
  });

  test(`${rel(page)} : le chargeur d'analyse est centralisé`, () => {
    if (rel(page) === '404.html') {
      assert.doesNotMatch(html, /cloudflare-analytics\.mjs/i);
    } else {
      assert.match(html, /<script type="module" src="\/cloudflare-analytics\.mjs\?v=1"><\/script>/i);
      assert.ok(html.search(/consent\.js/) < html.search(/cloudflare-analytics\.mjs/));
    }
  });
}

test('Cloudflare Web Analytics se charge uniquement en production HTTPS', () => {
  assert.equal(shouldLoadCloudflareWebAnalytics('oleasense.com', 'https:'), true);
  assert.equal(shouldLoadCloudflareWebAnalytics('WWW.OLEASENSE.COM', 'https:'), true);
  assert.equal(shouldLoadCloudflareWebAnalytics('oleasense.com', 'http:'), false);
  assert.equal(shouldLoadCloudflareWebAnalytics('localhost', 'https:'), false);
  assert.equal(shouldLoadCloudflareWebAnalytics('oleasense-github.pages.dev', 'https:'), false);
});

test('Cloudflare Web Analytics exige le consentement explicite', () => {
  assert.equal(hasAnalyticsConsent({ analytics: true }), true);
  for (const consent of [undefined, null, {}, { analytics: false }, { analytics: 'true' }]) {
    assert.equal(hasAnalyticsConsent(consent), false);
  }
});

test('Cloudflare Web Analytics injecte le beacon une seule fois après consentement', () => {
  const appended = [];
  const document = {
    getElementById: () => null,
    createElement: tag => ({
      tag,
      setAttribute(name, value) { this[name] = value; }
    }),
    head: { appendChild: script => appended.push(script) }
  };
  const script = loadCloudflareWebAnalytics(
    document,
    { hostname: 'oleasense.com', protocol: 'https:' },
    { analytics: true }
  );

  assert.equal(script, appended[0]);
  assert.equal(script.tag, 'script');
  assert.equal(script.defer, true);
  assert.equal(script.src, 'https://static.cloudflareinsights.com/beacon.min.js');
  assert.deepEqual(JSON.parse(script['data-cf-beacon']), { token: '3658fe6ae1c54cb78a4174ba87d28146' });
  assert.equal(loadCloudflareWebAnalytics({
    ...document,
    getElementById: id => id === 'cloudflare-web-analytics' ? script : null
  }, { hostname: 'oleasense.com', protocol: 'https:' }, { analytics: true }), null);
});

test('Cloudflare Web Analytics ne crée aucun script hors production ou sans consentement', () => {
  const document = {
    getElementById: () => assert.fail('le DOM ne doit pas être interrogé'),
    createElement: () => assert.fail('aucun script ne doit être créé'),
    head: { appendChild: () => assert.fail('aucun script ne doit être ajouté') }
  };

  assert.equal(loadCloudflareWebAnalytics(
    document,
    { hostname: '127.0.0.1', protocol: 'http:' },
    { analytics: true }
  ), null);
  assert.equal(loadCloudflareWebAnalytics(
    document,
    { hostname: 'oleasense.com', protocol: 'https:' },
    { analytics: false }
  ), null);
});

test('Cloudflare Web Analytics réagit à un consentement accordé', () => {
  const listeners = {};
  const appended = [];
  const window = {
    OLEASENSE_CONSENT: { analytics: false },
    location: { hostname: 'oleasense.com', protocol: 'https:' },
    document: {
      getElementById: () => null,
      createElement: tag => ({
        tag,
        setAttribute(name, value) { this[name] = value; }
      }),
      head: { appendChild: script => appended.push(script) }
    },
    addEventListener: (name, listener) => { listeners[name] = listener; }
  };

  initCloudflareWebAnalytics(window);
  assert.equal(appended.length, 0);
  listeners['oleasense:consent-change']({ detail: { choices: { analytics: true } } });
  assert.equal(appended.length, 1);
});
