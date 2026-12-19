import { useLayoutEffect, useRef } from 'react';

// Reveal existing values on load or navigation. Only the user should close
// the panel, since clearing its last value can leave a field focused inside.
export function ExpandableDetails({ expand, ...props }) {
  const panel = useRef(null);
  useLayoutEffect(() => {
    if (expand) panel.current.open = true;
  }, [expand]);
  return <details ref={panel} {...props}/>;
}
