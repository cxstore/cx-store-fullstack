const fs = require('fs');
const path = require('path');
const pool = require('./pool');

const DEFAULT_SETTINGS = {
  brandName: 'CX STORE',
  brandMark: 'CX',
  heroEyebrow: 'CX STORE · Digital Template Marketplace',
  heroHeadingLine1: 'Visualizers',
  heroHeadingLine2: 'worth',
  heroHeadingEm: 'dropping.',
  heroSub: 'Premium Avee Player templates, PHONK visualizers, music visualizer presets, and editing packs engineered for crisp 60fps exports.',
  heroCta: 'Explore Templates',
  heroCard1Id: 'cx-preset-lofi-vinyl',
  heroCard2Id: 'cx-avee-neon-pulse',
  heroCard3Id: 'cx-phonk-drift-v4',
  heroChip1Title: 'UPI India',
  heroChip1Sub: '0% Fee · Instant',
  heroChip2Title: 'Global',
  heroChip2Sub: 'USDT BEP-20 Ready',
  featuredEyebrow: 'Curated picks',
  featuredTitle: 'Featured Templates',
  categoriesEyebrow: 'Browse by discipline',
  categoriesTitle: 'Categories',
  allEyebrow: 'Complete catalog',
  allTitle: 'All Templates',
  allSub: 'Click Buy Now to choose UPI (India Only) via FamGateway or Global (USDT BEP-20). Instant unlock after verification.',
  newEyebrow: 'Fresh drops',
  newTitle: 'New Arrivals',
  newSub: 'Newly engineered Avee Player, PHONK, and motion editing templates added to CX STORE.',
  howEyebrow: 'Simple & Verified',
  howTitle: 'From pick to export in three steps.',
  step1Tag: 'Step 01',
  step1Title: 'Pick your template',
  step1Desc: 'Browse Avee Player, PHONK, and editing packs with YouTube demos. Sign up with Name, Email & Password.',
  step2Tag: 'Step 02',
  step2Title: 'Choose UPI India or Global',
  step2Desc: 'Click Buy Now, pick UPI (India Only) via FamGateway or Global USDT BEP-20 to go straight to checkout.',
  step3Tag: 'Step 03',
  step3Title: 'Verified instant unlock',
  step3Desc: 'Google Drive download links unlock in My Purchases strictly after server-side payment verification.',
  supportEyebrow: 'Contact / Support',
  supportTitle: 'Need help with a template or order?',
  supportSub: 'Reach out for Avee Player import help, custom PHONK visualizer requests, UPI or USDT order verification support.',
  supportEmail: 'support@cxstore.in',
  telegramUsername: 'cxstore_support',
  youtubeUrl: 'https://youtube.com',
  instagramUrl: 'https://instagram.com',
  supportHours: 'Response within 2–6 hours (IST)',
  supportNote: 'Include your unique CXS Order ID for billing queries',
  footerTagline: 'Premium Avee Player templates, PHONK visualizers, music visualizer presets, and editing packs.',
  footerCopy: '© 2026 CX STORE. All rights reserved. Dual pricing in USD ($) & INR (₹).',
  cryptoCoin: 'USDT',
  cryptoNetwork: process.env.CRYPTO_NETWORK || 'BNB Smart Chain (BEP-20)',
  cryptoAddress: process.env.CRYPTO_USDT_ADDRESS || '0x3B1a47e41cc5AF8697940F0827A5ACCAe80D02F6',
  cryptoWarning: 'Only send BNB Smart Chain (BEP-20) network assets to this address. Other assets will be lost forever.',
  cryptoQrUrl: '/uploads/crypto-qr.jpg'
};

async function initDatabase() {
  if (!process.env.DATABASE_URL) return;
  const schema = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
  await pool.query(schema);

  const { rows: sRows } = await pool.query('SELECT COUNT(*)::int AS c FROM site_settings');
  if (sRows[0].c === 0) {
    for (const [k, v] of Object.entries(DEFAULT_SETTINGS)) {
      await pool.query(
        'INSERT INTO site_settings (key, value) VALUES ($1, $2) ON CONFLICT (key) DO NOTHING',
        [k, String(v)]
      );
    }
  }

  const { rows: cRows } = await pool.query('SELECT COUNT(*)::int AS c FROM categories');
  if (cRows[0].c === 0) {
    const cats = [
      ['avee', 'Avee Player Templates', 'Avee Player', 'music', '#182A6B', '#3450D6'],
      ['phonk', 'PHONK Visualizer Templates', 'PHONK', 'wave', '#3A192A', '#A8284B'],
      ['visualizer', 'Music Visualizer Presets', 'Presets', 'sliders', '#1B3A44', '#3D7E8C'],
      ['editing', 'Editing Templates', 'Editing', 'film', '#23252E', '#5A6070'],
      ['digital', 'Other Digital Products', 'Digital Packs', 'layers', '#1F3D33', '#3E7A5F']
    ];
    for (const c of cats) {
      await pool.query(
        'INSERT INTO categories (id, name, short, icon, c1, c2) VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT (id) DO NOTHING',
        c
      );
    }
  }

  const { rows: pRows } = await pool.query('SELECT COUNT(*)::int AS c FROM products');
  if (pRows[0].c === 0) {
    const items = [
      [
        'cx-avee-neon-pulse', 'Avee Player Neon Bass Pulse Pro', 'avee', 3, 199, 5, 299, true, true, 4.9, 184, 1420,
        '.viz + Import Guide', 'Avee Player v1.2.104+', '1080x1920 & 1920x1080 (60fps)',
        'CX_Avee_Neon_Bass_Pulse_Pro.zip', 'storage/files/CX_Avee_Neon_Bass_Pulse_Pro.zip', '18.4 MB',
        'cover', '', 'https://youtube.com', 'avee, neon, bass, 60fps', 'Ultra-clean bass reactive circular spectrum with shake camera, particle glow, and 1-tap cover art swap.', 'Dec 2026', 99
      ],
      [
        'cx-phonk-drift-v4', 'PHONK Drift Skull Visualizer V4', 'phonk', 4, 249, 6, 399, true, true, 4.9, 268, 2190,
        '.viz + Overlay Pack', 'Avee Player / CapCut / AM', '9:16 Vertical & 16:9 4K',
        'CX_PHONK_Drift_Skull_V4.zip', 'storage/files/CX_PHONK_Drift_Skull_V4.zip', '34.2 MB',
        'cover', '', 'https://youtube.com', 'phonk, drift, skull, vhs', 'Aggressive cowbell-synced distortion bars, crimson VHS glitch pass, and heavy sub-bass camera punch for PHONK tracks.', 'Dec 2026', 100
      ],
      [
        'cx-preset-lofi-vinyl', 'Lo-Fi Vinyl Spectrum Preset Pack', 'visualizer', 2.5, 179, 4, 279, true, true, 4.8, 112, 930,
        '12x .viz + .ffx Presets', 'Avee Player & After Effects', '1080p / 4K 60fps',
        'CX_LoFi_Vinyl_Spectrum_Pack.zip', 'storage/files/CX_LoFi_Vinyl_Spectrum_Pack.zip', '26.5 MB',
        'cover', '', 'https://youtube.com', 'lofi, vinyl, chill, presets', 'Warm analog dust, smooth rotating vinyl disc, and gentle mid-band wave bars tuned for chill beats and slow+reverb mixes.', 'Dec 2026', 93
      ],
      [
        'cx-digital-sfx-overlay', 'Creator SFX, Overlays & Thumbnail Kit', 'digital', 20, 2000, 28, 2600, true, false, 4.9, 156, 1240,
        'WAV + PNG + PSD', 'All Mobile & Desktop Apps', '4K Assets + 48kHz Audio',
        'CX_Creator_SFX_Overlay_Kit.zip', 'storage/files/CX_Creator_SFX_Overlay_Kit.zip', '115.0 MB',
        'cover', '', 'https://youtube.com', 'sfx, overlays, bundle, 4k', 'Complete pro bundle: 120+ punchy whooshes, bass drops, glass textures, dust overlays, and bold thumbnail templates.', 'Nov 2026', 87
      ]
    ];
    for (const p of items) {
      await pool.query(
        `INSERT INTO products (
          id, title, cat, price_usd, price_inr, was_usd, was_inr, featured, is_new, rating, reviews, sales,
          format, compatibility, resolution, file_name, file_path, file_size, preview_type, preview_url, demo_youtube_url, tags, description, updated, pop
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25)
        ON CONFLICT (id) DO NOTHING`,
        p
      );
    }
  }
  console.log('[CX STORE] Neon PostgreSQL schema & seed ready.');
}

module.exports = { initDatabase };
