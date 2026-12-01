import { LanguageSelector } from '@rexezuge/web';
import { useSpaLanguage } from '@rexezuge/web';
import { useTranslation } from 'react-i18next';
import { spaI18n } from '../i18n';

/**
The kit's language picker over the kit's language hook: it resolves the stored or browser language onto the two
shipped bundles, loads the German bundle on demand and remembers the choice. The dashboard has no account to save it
to, so there is no `persist`.
*/
function LanguagePicker() {
  const { t } = useTranslation();
  const { language, changeLanguage, supported, pending } = useSpaLanguage({
    supported: spaI18n.supported,
    storageKey: spaI18n.storageKey,
    runtime: spaI18n,
  });

  return (
    <LanguageSelector
      value={language}
      onChange={(tag) => void changeLanguage(tag)}
      label={t('language.label')}
      unknownLabel={t('language.label')}
      supported={supported}
      disabled={pending}
      className="text-xs bg-gray-800 border border-gray-700 text-gray-300 rounded px-2 py-1.5 cursor-pointer"
    />
  );
}

export { LanguagePicker };
