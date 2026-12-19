import { Badge } from './panel';

const labels={
  Current:['Up to date','success'],
  'Old Report':['Update needed','warning'],
  'Update Available':['Update needed','warning'],
  'Not Imported':['Not uploaded','neutral'],
  'Date Unknown':['Date unavailable','neutral'],
  'Import Failed':['Import failed','danger'],
  'Update in progress':['Update in progress','primary'],
};

export function importStatusLabel(status) {
  return labels[status]?.[0] || status || 'Date unavailable';
}

export function ImportStatus({status}) {
  return <Badge tone={labels[status]?.[1]}>{importStatusLabel(status)}</Badge>;
}
