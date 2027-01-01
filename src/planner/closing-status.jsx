// The one Closing Status box of every form that records a dye-house closing.
import { Select } from '@/components/ui/field';
import { CLOSING, LOT_CLOSING, isDyed } from '@/constants/closing-status';

// orderLine = one order, which may also be CLOSED. noOutput = the lot cannot have dyed KG now (shortage, Lab Dip not OK).
export function ClosingStatusSelect({ value, onChange, orderLine = false, noOutput = false, empty = 'Select a status', ...props }) {
  return <Select value={value} onChange={event => onChange(event.target.value)} {...props}>
    <option value="">{empty}</option>
    {(orderLine ? CLOSING : LOT_CLOSING).map(({ key, word }) => <option key={key} value={key} disabled={noOutput && isDyed(key)}>{word}</option>)}
  </Select>;
}
