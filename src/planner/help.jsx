// Guidance that is there when it is wanted: a small "?" button with a short text. The same in the planner and on pages.
import { Dropdown } from '@/components/ui/dropdown';

export function Help({ label = 'Help', children }) {
  return <Dropdown label="?" aria-label={label} title={label} className="help-button" panel="work-excel-menu help-panel">{children}</Dropdown>;
}
