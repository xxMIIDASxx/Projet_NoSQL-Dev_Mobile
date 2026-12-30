/**
 * Construit le catalogue Sultan Tea à partir du fichier HTML fourni :
 *  1. lit catalog/sultantea-catalogue.html (48 produits, prix MAD, catégories) ;
 *  2. associe chaque produit à sa photo officielle (catalog/sultantea-shopify-products.json) ;
 *  3. télécharge les photos dans mobile/assets/products/html/ (640 px) ;
 *  4. écrit backend/data/catalogue-html.json (utilisé par db-seed.js et l'import) ;
 *  5. régénère mobile/src/lib/productArt.js (mapping référence → image locale).
 *
 * Usage : npm run catalog:build [-- --refresh-images] [--html <fichier>] [--photos <fichier>]
 */
import { mkdir, readdir, readFile, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildCatalogEntries,
  HTML_CATALOG_PATH,
  PHOTO_FEED_PATH,
  PHOTO_HOST,
  parsePhotoFeed,
} from './lib/html-catalog.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..', '..');
const args = process.argv.slice(2);

function argValue(name, fallback) {
  const index = args.indexOf(name);
  return index >= 0 && args[index + 1] ? path.resolve(args[index + 1]) : fallback;
}

const htmlPath = argValue('--html', path.join(ROOT, HTML_CATALOG_PATH));
const photosPath = argValue('--photos', path.join(ROOT, PHOTO_FEED_PATH));
const dataPath = argValue('--out', path.join(ROOT, 'backend', 'data', 'catalogue-html.json'));
const imagesDir = argValue('--images', path.join(ROOT, 'mobile', 'assets', 'products', 'html'));
const artPath = argValue('--art', path.join(ROOT, 'mobile', 'src', 'lib', 'productArt.js'));
const refreshImages = args.includes('--refresh-images');

const FALLBACK_ART = {
  'Thé Vert': ['#155B44', '#0A2E22'],
  'Thé à la Menthe': ['#0F5347', '#06261F'],
  'Thé Noir': ['#3E241E', '#180C0A'],
  Infusions: ['#6A1B2D', '#2C0812'],
  Coffrets: ['#611019', '#2A0509'],
  'Green Tea': ['#155B44', '#0A2E22'],
  'Green Tea Bio': ['#155B44', '#0A2E22'],
  'Iced Tea': ['#28778A', '#123B4A'],
  'Black Tea': ['#3E241E', '#180C0A'],
  'Packs & Extras': ['#8A6A1E', '#3C2D0C'],
};

function extensionFor(buffer, contentType) {
  if (buffer[0] === 0xff && buffer[1] === 0xd8) return 'jpg';
  if (buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) return 'png';
  if (buffer.subarray(0, 4).toString('ascii') === 'RIFF' && buffer.subarray(8, 12).toString('ascii') === 'WEBP') {
    return 'webp';
  }
  if (/png/i.test(contentType)) return 'png';
  if (/webp/i.test(contentType)) return 'webp';
  return 'jpg';
}

async function existingImage(refThe) {
  if (refreshImages) return null;
  const files = await readdir(imagesDir).catch(() => []);
  const match = files.find((file) => file.startsWith(`${refThe}.`));
  return match ? path.extname(match).slice(1) || 'jpg' : null;
}

async function downloadPhoto(refThe, imageUrl) {
  const url = new URL(imageUrl);
  url.searchParams.set('width', '640');
  const response = await fetch(url, {
    headers: {
      Accept: 'image/jpeg,image/png,image/webp,*/*;q=0.8',
      'User-Agent': 'Mozilla/5.0 (SultanTeaCatalogBuilder/1.0)',
    },
    redirect: 'follow',
  });
  if (!response.ok) throw new Error(`Téléchargement photo ${refThe} : HTTP ${response.status} (${url})`);
  const contentType = response.headers.get('content-type') || '';
  if (!contentType.startsWith('image/')) {
    throw new Error(`Téléchargement photo ${refThe} : type inattendu « ${contentType} »`);
  }
  const buffer = Buffer.from(await response.arrayBuffer());
  if (buffer.length < 1000) throw new Error(`Téléchargement photo ${refThe} : fichier vide ou tronqué.`);
  return { buffer, ext: extensionFor(buffer, contentType) };
}

async function mapWithConcurrency(items, concurrency, worker) {
  let cursor = 0;
  const runners = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (cursor < items.length) {
      const index = cursor;
      cursor += 1;
      await worker(items[index], index);
    }
  });
  await Promise.all(runners);
}

function renderProductArt(products) {
  const lines = [
    '/**',
    ' * Visuels officiels des produits Sultan Tea, embarqués dans l’application.',
    ' * Fichier GÉNÉRÉ par backend/scripts/build-html-catalog.js à partir de',
    ' * catalog/sultantea-catalogue.html et des photos officielles Sultan Tea.',
    ' * Ne pas modifier à la main : relancer `npm run catalog:build`.',
    ' */',
    'const ART = {',
    ...products.map((product) => `  '${product.refThe}': require('../../assets/products/${product.imageFile}'),`),
    '};',
    '',
    'export function productArt(refThe) {',
    '  return ART[refThe] || null;',
    '}',
    '',
    '/** Palette de repli par famille pour les produits créés depuis l’administration. */',
    `export const FALLBACK_ART = ${JSON.stringify(FALLBACK_ART, null, 2)};`,
    '',
    'export default ART;',
    '',
  ];
  return lines.join('\n');
}

async function main() {
  const html = await readFile(htmlPath, 'utf8');
  const shopProducts = parsePhotoFeed(await readFile(photosPath, 'utf8'));
  const products = buildCatalogEntries(html, shopProducts);

  await mkdir(imagesDir, { recursive: true });
  await mkdir(path.dirname(dataPath), { recursive: true });

  let downloaded = 0;
  let reused = 0;
  await mapWithConcurrency(products, 6, async (product) => {
    const existingExt = await existingImage(product.refThe);
    if (existingExt) {
      product.imageFile = `html/${product.refThe}.${existingExt}`;
      reused += 1;
      return;
    }
    const { buffer, ext } = await downloadPhoto(product.refThe, product.imageUrl);
    const filename = `${product.refThe}.${ext}`;
    await writeFile(path.join(imagesDir, filename), buffer);
    product.imageFile = `html/${filename}`;
    downloaded += 1;
  });

  // Nettoie les images devenues inutiles (produit retiré du HTML, ancienne extension…).
  const expected = new Set(products.map((product) => path.basename(product.imageFile)));
  for (const file of await readdir(imagesDir)) {
    if (!expected.has(file)) await unlink(path.join(imagesDir, file)).catch(() => {});
  }

  const document = {
    source: {
      html: path.relative(ROOT, htmlPath).replace(/\\/g, '/'),
      photos: path.relative(ROOT, photosPath).replace(/\\/g, '/'),
      photoHost: PHOTO_HOST,
      count: products.length,
    },
    products: products.map(({ position, ...product }) => product),
  };
  await writeFile(dataPath, `${JSON.stringify(document, null, 2)}\n`, 'utf8');
  await writeFile(artPath, renderProductArt(products), 'utf8');

  const outOfStock = products.filter((product) => product.statut === 'out').length;
  console.log(`[catalog:build] ${products.length} produits (${outOfStock} en rupture) intégrés depuis ${document.source.html}.`);
  console.log(`[catalog:build] Photos : ${downloaded} téléchargées, ${reused} réutilisées → ${path.relative(ROOT, imagesDir)}`);
  console.log(`[catalog:build] Données : ${path.relative(ROOT, dataPath)} · mapping mobile : ${path.relative(ROOT, artPath)}`);
}

await main();
