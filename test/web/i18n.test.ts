import { beforeAll, describe, expect, it } from 'vitest';
import { spaI18n } from '../../apps/web/src/i18n';

beforeAll(async () => {
  await spaI18n.ready;
});

describe('spaI18n', () => {
  it('supports English and German with English as the fallback', () => {
    expect(spaI18n.supported).toEqual(['en', 'de']);
    expect(spaI18n.fallback).toBe('en');
  });

  it('resolves regional and unsupported tags onto a shipped language', () => {
    expect(spaI18n.normalize('de-AT')).toBe('de');
    expect(spaI18n.normalize('fr')).toBe('en');
    expect(spaI18n.normalize(null)).toBe('en');
  });

  it('translates the dashboard strings', () => {
    expect(spaI18n.t('app.title')).toBe('Chord DHT Tracker');
  });
});
