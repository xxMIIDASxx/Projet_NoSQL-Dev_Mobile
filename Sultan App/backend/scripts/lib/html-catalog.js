/**
 * Catalogue Sultan Tea : lecture du fichier HTML fourni (liste de 48 produits)
 * et enrichissement avec les photos officielles (flux Shopify mis en cache).
 * Module partagé par build-html-catalog.js, import-html-catalog.js et db-seed.js.
 */
import { createHash } from 'node:crypto';

export const HTML_CATALOG_PATH = 'catalog/sultantea-catalogue.html';
export const PHOTO_FEED_PATH = 'catalog/sultantea-shopify-products.json';
export const PHOTO_HOST = 'cdn.shopify.com';

const PRODUCT_PATTERN =
  /\{\s*name: "([^"]+)",\s*category: "([^"]+)",\s*mad: ([\d.]+),\s*regularMad: (null|[\d.]+),\s*variant: "([^"]*)",\s*status: "(in|sale|out)",\s*image: "([^"]*)",\s*url: "([^"]+)"\s*\}/g;

const FAMILY_COPY = {
  'Green Tea': {
    accroche: 'Un thé vert Sultan Tea, à savourer chaud ou glacé, selon la tradition marocaine.',
    tags: ['Thé vert', 'Sultan Tea'],
    notes: ['Végétal', 'Frais', 'Léger'],
    intensite: 3,
    temperatureInfusion: 80,
    tempsInfusion: '2 min',
    bienfaits: ['Riche en antioxydants naturels', 'Énergie douce'],
    conseils: ['1 cuillère à café pour 20 cl d’eau', 'Eau à 80 °C pour préserver la douceur'],
  },
  Infusions: {
    accroche: 'Une infusion parfumée Sultan Tea, sans caféine, à savourer à tout moment de la journée.',
    tags: ['Infusion', 'Sultan Tea'],
    notes: ['Floral', 'Doux', 'Léger'],
    intensite: 2,
    temperatureInfusion: 95,
    tempsInfusion: '4 à 5 min',
    bienfaits: ['Sans caféine', 'Pause détente'],
    conseils: ['1 sachet pour 25 cl d’eau frémissante', 'Couvrez la tasse pendant l’infusion'],
  },
  'Iced Tea': {
    accroche: 'Un thé glacé Sultan Tea, rafraîchissant, à servir bien frais.',
    tags: ['Thé glacé', 'Sultan Tea'],
    notes: ['Fruité', 'Frais', 'Léger'],
    intensite: 2,
    temperatureInfusion: null,
    tempsInfusion: 'Servir bien frais',
    bienfaits: ['Désaltérant', 'Idéal pour les beaux jours'],
    conseils: ['À conserver au réfrigérateur', 'Ajoutez quelques glaçons et une rondelle de citron'],
  },
  'Black Tea': {
    accroche: 'Un thé noir Sultan Tea, corsé et réconfortant, pour bien commencer la journée.',
    tags: ['Thé noir', 'Sultan Tea'],
    notes: ['Malté', 'Boisé', 'Intense'],
    intensite: 4,
    temperatureInfusion: 90,
    tempsInfusion: '3 min',
    bienfaits: ['Énergie durable', 'Accompagne le petit-déjeuner'],
    conseils: ['1 cuillère à café pour 20 cl', 'Se marie avec une rondelle de citron ou un nuage de lait'],
  },
  'Packs & Extras': {
    accroche: 'Un pack ou accessoire Sultan Tea pour accompagner vos moments thé.',
    tags: ['Pack', 'Sultan Tea'],
    notes: ['Découverte', 'Partage'],
    intensite: null,
    temperatureInfusion: null,
    tempsInfusion: '',
    bienfaits: ['Idéal à offrir ou à partager'],
    conseils: ['À conserver au sec, à l’abri de la lumière'],
  },
};

export const FAMILLES_CATALOGUE = Object.keys(FAMILY_COPY);

/** Extrait les produits déclarés dans le script du fichier HTML. */
export function parseHtmlCatalog(html) {
  const products = [...String(html || '').matchAll(PRODUCT_PATTERN)].map((match) => ({
    name: match[1].trim(),
    category: match[2].trim(),
    price: Number(match[3]),
    regularPrice: match[4] === 'null' ? null : Number(match[4]),
    variant: match[5].trim(),
    status: match[6],
    image: match[7],
    url: match[8],
  }));
  if (!products.length) {
    throw new Error(
      'Aucun produit statique trouvé dans le fichier HTML (liste PRODUCTS attendue). Utilisez le fichier sultantea-catalogue.html fourni.',
    );
  }
  return products;
}

/** Accepte un JSON brut {products:[...]} ou la réponse texte du proxy r.jina.ai. */
export function parsePhotoFeed(raw) {
  const text = String(raw || '').trim();
  let payload;
  try {
    payload = JSON.parse(text);
  } catch {
    const start = text.indexOf('{"products"');
    if (start < 0) throw new Error('Le flux photos ne contient pas de JSON exploitable.');
    payload = JSON.parse(text.slice(start));
  }
  if (!Array.isArray(payload.products)) {
    throw new Error('Le flux photos officiel ne contient pas de tableau « products ».');
  }
  return payload.products;
}

function stripHtml(input) {
  return String(input || '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#0?39;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function slugRef(value) {
  return String(value || '')
    .trim()
    .replace(/\s+/g, '-')
    .toUpperCase();
}

function normaliseTitle(value) {
  return String(value || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function uniqueTags(values) {
  const seen = new Set();
  const out = [];
  for (const raw of values) {
    const tag = String(raw || '').trim().slice(0, 40);
    if (!tag) continue;
    const key = tag.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(tag);
    if (out.length >= 10) break;
  }
  return out;
}

// Mots-clés français ajoutés aux tags (les noms et descriptions officiels sont en anglais)
// pour que la recherche mobile en français retrouve les produits.
const FR_KEYWORDS = [
  [/mint|menthe/i, 'Menthe'],
  [/gunpowder/i, 'Gunpowder'],
  [/chunmee|chaara/i, 'Chunmee'],
  [/jasmine|jasmin/i, 'Jasmin'],
  [/verveine|verbena/i, 'Verveine'],
  [/hibiscus/i, 'Hibiscus'],
  [/ginger|gingembre/i, 'Gingembre'],
  [/peach|pêche/i, 'Pêche'],
  [/apple|pomme/i, 'Pomme'],
  [/tropical/i, 'Tropical'],
  [/oregano|origan/i, 'Origan'],
  [/sage|sauge/i, 'Sauge'],
  [/orange blossom|fleur d.oranger/i, 'Fleur d’oranger'],
  [/caraway|carvi/i, 'Carvi'],
  [/rosemary|romarin/i, 'Romarin'],
  [/licorice|réglisse/i, 'Réglisse'],
  [/flower|fleur/i, 'Fleurs'],
  [/thé glacé|iced tea/i, 'Thé glacé'],
  [/pack/i, 'Pack'],
];

const FR_FAMILY_TAG = {
  'Green Tea': 'Thé vert',
  Infusions: 'Infusion',
  'Iced Tea': 'Thé glacé',
  'Black Tea': 'Thé noir',
  'Packs & Extras': 'Pack et accessoires',
};

function frenchKeywords(text) {
  return FR_KEYWORDS.filter(([pattern]) => pattern.test(text)).map(([, label]) => label);
}

function buildFiche(htmlProduct, shopProduct) {
  const copy = FAMILY_COPY[htmlProduct.category] || FAMILY_COPY['Green Tea'];
  const description = stripHtml(shopProduct.body_html);
  const histoire =
    description.length >= 40
      ? `${description} Sélectionné par Sultan Tea, ce produit accompagne les rituels de thé à la marocaine.`
      : `${htmlProduct.name} rejoint la collection Sultan Tea : un produit pensé pour accompagner les rituels de thé à la marocaine, du petit-déjeuner aux longues discussions partagées.`;
  const shopTags = Array.isArray(shopProduct.tags) ? shopProduct.tags : [];
  return {
    accroche: copy.accroche,
    histoire: histoire.slice(0, 2500),
    terroir: 'Maroc · Maison Sultan Tea',
    notesDegustation: copy.notes,
    intensite: copy.intensite,
    temperatureInfusion: copy.temperatureInfusion,
    tempsInfusion: copy.tempsInfusion,
    bienfaits: copy.bienfaits,
    conseils: copy.conseils,
    conservation: 'À l’abri de la chaleur, de l’humidité et de la lumière.',
    tags: uniqueTags([
      FR_FAMILY_TAG[htmlProduct.category],
      htmlProduct.category,
      'Sultan Tea',
      ...frenchKeywords(`${htmlProduct.name} ${description}`),
      ...shopTags,
    ]).slice(0, 10),
  };
}

/**
 * Fusionne la liste HTML (nom, catégorie, prix MAD, variante, statut, URL)
 * avec le flux photos officiel (image, description, SKU, poids).
 */
export function buildCatalogEntries(html, shopProducts) {
  const htmlProducts = parseHtmlCatalog(html);
  const feedByTitle = new Map();
  for (const product of shopProducts) {
    feedByTitle.set(normaliseTitle(product.title), product);
  }

  const usedRefs = new Set();
  const entries = htmlProducts.map((item, index) => {
    const shop = feedByTitle.get(normaliseTitle(item.name));
    if (!shop) {
      throw new Error(`Aucune photo officielle trouvée pour « ${item.name} » dans le flux photos.`);
    }
    const imageUrl = shop.images?.[0]?.src;
    if (!imageUrl) throw new Error(`Le produit « ${item.name} » n'a pas de photo dans le flux officiel.`);
    let parsed;
    try {
      parsed = new URL(imageUrl);
    } catch {
      throw new Error(`URL de photo invalide pour « ${item.name} » : ${imageUrl}`);
    }
    if (parsed.protocol !== 'https:' || parsed.hostname !== PHOTO_HOST) {
      throw new Error(`Hôte de photo inattendu pour « ${item.name} » : ${parsed.hostname}`);
    }

    const variant = shop.variants?.[0];
    let refThe = slugRef(variant?.sku);
    if (!/^[A-Z0-9][A-Z0-9_-]{1,39}$/.test(refThe) || usedRefs.has(refThe)) {
      refThe = `HTML-${createHash('sha256').update(item.name).digest('hex').slice(0, 10).toUpperCase()}`;
    }
    usedRefs.add(refThe);

    const grams = Number(variant?.grams);
    const poidsGrammes = Number.isFinite(grams) && grams > 0 ? Math.round(grams) : null;

    return {
      refThe,
      libelle: item.name,
      famille: item.category,
      origine: 'Maroc',
      conditionnement: item.variant === 'Default Title' ? 'Unité' : item.variant,
      poidsGrammes,
      prixUnitaire: Math.round(item.price * 100) / 100,
      prixCompare: item.regularPrice === null ? null : Math.round(item.regularPrice * 100) / 100,
      tva: item.category === 'Packs & Extras' ? 20 : 10,
      statut: item.status,
      sku: variant?.sku || null,
      url: item.url,
      imageUrl,
      imageFile: null,
      fiche: buildFiche(item, shop),
      position: index + 1,
    };
  });

  const duplicateRefs = entries.length !== new Set(entries.map((entry) => entry.refThe)).size;
  if (duplicateRefs) throw new Error('Le catalogue HTML contient des références en double.');
  return entries;
}
