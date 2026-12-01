import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeAll, describe, expect, it } from 'vitest';
import { LanguagePicker } from '../../apps/web/src/components/LanguagePicker';
import { spaI18n } from '../../apps/web/src/i18n';

beforeAll(async () => {
  await spaI18n.ready;
});

describe('LanguagePicker', () => {
  it('offers the two shipped languages and starts in English', () => {
    render(<LanguagePicker />);
    const select = screen.getByLabelText('Language');
    expect(select).toHaveValue('en');
    expect([...select.querySelectorAll('option')].map((option) => option.value)).toEqual(['en', 'de']);
  });

  it('loads the German bundle on demand, switches the interface and remembers the choice', async () => {
    render(<LanguagePicker />);
    fireEvent.change(screen.getByLabelText('Language'), { target: { value: 'de' } });
    await waitFor(() => expect(localStorage.getItem(spaI18n.storageKey)).toBe('de'));
    await waitFor(() => expect(spaI18n.t('login.title')).toBe('Admin-Anmeldung'));
    await spaI18n.load('en');
  });
});
