import { bundlesByTag, createSpaI18n } from '@rexezuge/web/i18n';
import en from './locales/en/translation.json';

/**
The dashboard's i18next instance, built by the kit. English ships in the bundle; German loads on first use (one chunk
per locale, so a visitor downloads only the language they read).
*/
export const spaI18n = createSpaI18n({
  supported: ['en', 'de'],
  fallback: 'en',
  resources: { en },
  loaders: bundlesByTag(import.meta.glob(['./locales/*/translation.json', '!./locales/en/translation.json'])),
  storageKey: 'chord-dht-tracker-lng',
});
