import { describe, expect, it, vi } from 'vitest';

vi.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'ar' }] }));

import { langueParDefaut, MESSAGES, traduire } from './i18n';

describe('i18n mobile', () => {
  it('a les mêmes clés en français et en arabe', () => {
    expect(Object.keys(MESSAGES.ar).sort()).toEqual(Object.keys(MESSAGES.fr).sort());
  });
  it('remplace les variables', () => {
    expect(traduire('fr', 'joursRetard', { j: 12 })).toBe('12 jours de retard');
  });
  it('suit la langue du téléphone', () => {
    expect(langueParDefaut()).toBe('ar');
  });
});
