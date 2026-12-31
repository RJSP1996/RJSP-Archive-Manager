import { lazy, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';

const App = lazy(() => import('./App.tsx'));
const OperationWindowApp = lazy(() => import('./components/OperationWindowApp.tsx'));

const isOperationMode =
  typeof window !== 'undefined' &&
  new URLSearchParams(window.location.search).get('mode') === 'operation';

createRoot(document.getElementById('root')!).render(
  <Suspense fallback={<div className="w-screen h-screen bg-[#1e1f22]" />}>
    {isOperationMode ? <OperationWindowApp /> : <App />}
  </Suspense>
);
