import { lazy, Suspense } from 'react';

// The one fabric mapping form of the app, opened over the planner. The page Master Data › Fabric mapping uses the same form.
const CandidateDialog = lazy(() => import('../pages/tools/fabric-mapping.jsx').then(module => ({ default: module.CandidateDialog })));
export default function MapFabric({ lot, onClose, onSaved }) {
  const name = lot.greigeFabric || lot.fabric;
  return <Suspense fallback={<span className="sr-only" role="status">Opening fabric mapping…</span>}>
    <CandidateDialog target={name} targetId={lot.fabricId || ''} onClose={onClose} onSaved={() => onSaved(name)}/></Suspense>;
}
