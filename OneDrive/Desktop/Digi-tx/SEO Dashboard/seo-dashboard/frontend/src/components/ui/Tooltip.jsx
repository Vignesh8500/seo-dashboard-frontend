import { useState } from 'react';
import { HelpCircle } from 'lucide-react';

export default function Tooltip({ text, children }) {
  const [open, setOpen] = useState(false);

  return (
    <span
      className="ui-tooltip-wrap"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onFocus={() => setOpen(true)}
      onBlur={() => setOpen(false)}
    >
      {children || (
        <button type="button" className="ui-tooltip-trigger" aria-label={text}>
          <HelpCircle size={13} />
        </button>
      )}
      {open && text && (
        <span className="ui-tooltip-bubble" role="tooltip">
          {text}
        </span>
      )}
    </span>
  );
}
