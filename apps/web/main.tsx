import React from 'react';
import ReactDOM from 'react-dom/client';
import { configureClassMerge } from '@rexezuge/web';
import { twMerge } from 'tailwind-merge';
import SpaApp from './src/SpaApp';
import { spaI18n } from './src/i18n';
import './src/globals.css';

// The kit's class helpers merge with the real tailwind-merge rather than its built-in subset.
configureClassMerge(twMerge);

// Render once the initial bundle is in, so the first paint is in the visitor's language.
void spaI18n.ready.then(() => {
  ReactDOM.createRoot(document.querySelector('#root')!).render(
    <React.StrictMode>
      <SpaApp />
    </React.StrictMode>,
  );
});
