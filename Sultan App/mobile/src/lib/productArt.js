/**
 * Visuels officiels des produits Sultan Tea, embarqués dans l’application.
 * Fichier GÉNÉRÉ par backend/scripts/build-html-catalog.js à partir de
 * catalog/sultantea-catalogue.html et des photos officielles Sultan Tea.
 * Ne pas modifier à la main : relancer `npm run catalog:build`.
 */
const ART = {
  'TH0001': require('../../assets/products/html/TH0001.webp'),
  'TH0104': require('../../assets/products/html/TH0104.webp'),
  'BO0068': require('../../assets/products/html/BO0068.webp'),
  'BO0082': require('../../assets/products/html/BO0082.webp'),
  'BO0070': require('../../assets/products/html/BO0070.webp'),
  'BO0084': require('../../assets/products/html/BO0084.webp'),
  'BO0069': require('../../assets/products/html/BO0069.webp'),
  'BO0083': require('../../assets/products/html/BO0083.webp'),
  'BO0067': require('../../assets/products/html/BO0067.webp'),
  'BO0081': require('../../assets/products/html/BO0081.webp'),
  'TH0039': require('../../assets/products/html/TH0039.webp'),
  'TH0040': require('../../assets/products/html/TH0040.webp'),
  'TH0112': require('../../assets/products/html/TH0112.webp'),
  'TH0041': require('../../assets/products/html/TH0041.webp'),
  'TH0070': require('../../assets/products/html/TH0070.webp'),
  'TH0050': require('../../assets/products/html/TH0050.webp'),
  'TH0048': require('../../assets/products/html/TH0048.webp'),
  'TH0091': require('../../assets/products/html/TH0091.webp'),
  'TH0049': require('../../assets/products/html/TH0049.webp'),
  'TH0092': require('../../assets/products/html/TH0092.webp'),
  'TH0051': require('../../assets/products/html/TH0051.webp'),
  'TH0042': require('../../assets/products/html/TH0042.webp'),
  'TH0111': require('../../assets/products/html/TH0111.webp'),
  'TH0088': require('../../assets/products/html/TH0088.webp'),
  'SC0002': require('../../assets/products/html/SC0002.webp'),
  'TH0081': require('../../assets/products/html/TH0081.webp'),
  'TH0043': require('../../assets/products/html/TH0043.webp'),
  'TH0077': require('../../assets/products/html/TH0077.webp'),
  'TH0045': require('../../assets/products/html/TH0045.webp'),
  'TH0096': require('../../assets/products/html/TH0096.webp'),
  'TH0076': require('../../assets/products/html/TH0076.webp'),
  'TH0008': require('../../assets/products/html/TH0008.webp'),
  'TH0024': require('../../assets/products/html/TH0024.webp'),
  'TH0017': require('../../assets/products/html/TH0017.webp'),
  'TH0084': require('../../assets/products/html/TH0084.webp'),
  'TH0010': require('../../assets/products/html/TH0010.webp'),
  'TH0095': require('../../assets/products/html/TH0095.webp'),
  'TH0014': require('../../assets/products/html/TH0014.webp'),
  'TH0028': require('../../assets/products/html/TH0028.webp'),
  'TH0073': require('../../assets/products/html/TH0073.webp'),
  'TH0053': require('../../assets/products/html/TH0053.webp'),
  'TH0054': require('../../assets/products/html/TH0054.webp'),
  'TH0118': require('../../assets/products/html/TH0118.webp'),
  'TH0052': require('../../assets/products/html/TH0052.webp'),
  'TH0055': require('../../assets/products/html/TH0055.webp'),
  'TH0033': require('../../assets/products/html/TH0033.webp'),
  'TH0044': require('../../assets/products/html/TH0044.webp'),
  'TH0113': require('../../assets/products/html/TH0113.webp'),
};

export function productArt(refThe) {
  return ART[refThe] || null;
}

/** Palette de repli par famille pour les produits créés depuis l’administration. */
export const FALLBACK_ART = {
  "Thé Vert": [
    "#155B44",
    "#0A2E22"
  ],
  "Thé à la Menthe": [
    "#0F5347",
    "#06261F"
  ],
  "Thé Noir": [
    "#3E241E",
    "#180C0A"
  ],
  "Infusions": [
    "#6A1B2D",
    "#2C0812"
  ],
  "Coffrets": [
    "#611019",
    "#2A0509"
  ],
  "Green Tea": [
    "#155B44",
    "#0A2E22"
  ],
  "Green Tea Bio": [
    "#155B44",
    "#0A2E22"
  ],
  "Iced Tea": [
    "#28778A",
    "#123B4A"
  ],
  "Black Tea": [
    "#3E241E",
    "#180C0A"
  ],
  "Packs & Extras": [
    "#8A6A1E",
    "#3C2D0C"
  ]
};

export default ART;
