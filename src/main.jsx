import { createRoot } from 'react-dom/client';
import { AppProviders } from '@/app/AppProviders';
import { App } from '@/routes/AppRoutes';
import { startPageEarly } from '@/routes/early-page';
import './index.css';

startPageEarly();

createRoot(document.getElementById('root')).render(
    <AppProviders><App /></AppProviders>
);
