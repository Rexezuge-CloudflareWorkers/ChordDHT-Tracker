import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { LoginModal } from '../../apps/web/src/components/LoginModal';
import { TrackerContext } from '../../apps/web/src/contexts/TrackerContext';
import { spaI18n } from '../../apps/web/src/i18n';

function mount(login = vi.fn(), onClose = vi.fn()) {
  render(
    <TrackerContext.Provider value={{ isAdmin: false, login, logout: vi.fn() }}>
      <LoginModal onClose={onClose} />
    </TrackerContext.Provider>,
  );
  return { login, onClose };
}

function submit(password: string): void {
  fireEvent.change(screen.getByPlaceholderText('Admin password'), { target: { value: password } });
  fireEvent.click(screen.getByRole('button', { name: 'Log in' }));
}

function answer(status: number, body: unknown): void {
  vi.stubGlobal('fetch', () =>
    Promise.resolve(new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })),
  );
}

beforeAll(async () => {
  await spaI18n.ready;
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('LoginModal', () => {
  it('logs in and closes on a valid token', async () => {
    answer(200, { admin: true });
    const { login, onClose } = mount();
    submit('secret');
    await waitFor(() => expect(login).toHaveBeenCalledWith('secret'));
    expect(onClose).toHaveBeenCalled();
  });

  it('says the password is invalid and clears the field on a 401', async () => {
    answer(401, { Exception: { Type: 'Unauthorized', Message: 'no' } });
    const { login } = mount();
    submit('wrong');
    expect(await screen.findByText('Invalid password')).toBeInTheDocument();
    expect(login).not.toHaveBeenCalled();
    expect(screen.getByPlaceholderText('Admin password')).toHaveValue('');
  });

  it('says the tracker is unreachable, not that the password is wrong, when it cannot be asked', async () => {
    answer(503, { Exception: { Type: 'ServiceUnavailable', Message: 'later' } });
    mount();
    submit('secret');
    expect(await screen.findByText('The tracker could not be reached. Try again.')).toBeInTheDocument();
    expect(screen.queryByText('Invalid password')).not.toBeInTheDocument();
    expect(screen.getByPlaceholderText('Admin password')).toHaveValue('secret');
  });

  it('closes from the cancel button', () => {
    const { onClose } = mount();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onClose).toHaveBeenCalled();
  });
});
