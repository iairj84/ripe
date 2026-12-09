import { useEffect, useRef, useState, type ReactNode } from 'react';
import { pushBackHandler } from '../lib/backstack';

export type IconName =
  | 'home'
  | 'jar'
  | 'bread'
  | 'book'
  | 'calc'
  | 'plus'
  | 'close'
  | 'check'
  | 'trash'
  | 'edit'
  | 'clock'
  | 'sliders'
  | 'droplet'
  | 'chevron'
  | 'flame'
  | 'wheat'
  | 'link'
  | 'download'
  | 'upload';

const paths: Record<IconName, ReactNode> = {
  home: <path d="M4 10.5 12 4l8 6.5V20a1 1 0 0 1-1 1h-4.5v-6h-5v6H5a1 1 0 0 1-1-1z" />,
  jar: (
    <>
      <path d="M8.5 3h7v3.2h-7z" />
      <path d="M7 6.2h10v11.6a3.2 3.2 0 0 1-3.2 3.2h-3.6A3.2 3.2 0 0 1 7 17.8z" />
      <path d="M7 14.2h10" />
    </>
  ),
  bread: (
    <>
      <path d="M4 11.2a8 8 0 0 1 16 0v1.3a4.2 4.2 0 0 1-4.2 4.2H8.2A4.2 4.2 0 0 1 4 12.5z" />
      <path d="M8.4 7.6v8.6M12 7v9.2M15.6 7.6v8.6" />
    </>
  ),
  book: (
    <>
      <path d="M5 4.6A1.6 1.6 0 0 1 6.6 3H19v18H6.6A1.6 1.6 0 0 1 5 19.4z" />
      <path d="M5 17h14" />
    </>
  ),
  calc: (
    <>
      <rect x="5" y="3" width="14" height="18" rx="2.2" />
      <path d="M8.6 7.4h6.8M8.6 12h.01M12 12h.01M15.4 12h.01M8.6 16.2h.01M12 16.2h.01M15.4 16.2h.01" />
    </>
  ),
  plus: <path d="M12 5v14M5 12h14" />,
  close: <path d="M6 6l12 12M18 6L6 18" />,
  check: <path d="M4.5 12.5 9.5 17.5 19.5 6.5" />,
  trash: <path d="M4 7h16M9 7V4.4h6V7M6.6 7l.8 12a1.6 1.6 0 0 0 1.6 1.5h5.9a1.6 1.6 0 0 0 1.6-1.5l.8-12" />,
  edit: (
    <>
      <path d="M4 20h4.2L19 9.2 14.8 5 4 15.8z" />
      <path d="M13.4 6.4 17.6 10.6" />
    </>
  ),
  clock: (
    <>
      <circle cx="12" cy="12" r="8.6" />
      <path d="M12 7.4V12l3.1 2" />
    </>
  ),
  sliders: (
    <>
      <path d="M4.5 7.5h15M4.5 16.5h15" />
      <circle cx="9.5" cy="7.5" r="2.2" />
      <circle cx="15" cy="16.5" r="2.2" />
    </>
  ),
  droplet: <path d="M12 3.4c3.3 3.7 5.6 6.4 5.6 9.4a5.6 5.6 0 1 1-11.2 0c0-3 2.3-5.7 5.6-9.4z" />,
  chevron: <path d="M9 4.5l7.5 7.5L9 19.5" />,
  link: (
    <>
      <path d="M10.4 13.6a4.2 4.2 0 0 0 6.3.4l2.3-2.3a4.2 4.2 0 0 0-6-6l-1.3 1.3" />
      <path d="M13.6 10.4a4.2 4.2 0 0 0-6.3-.4l-2.3 2.3a4.2 4.2 0 0 0 6 6l1.3-1.3" />
    </>
  ),
  flame: (
    <path d="M12 21c3.7 0 6.2-2.5 6.2-5.6 0-4.1-3.7-6-4.6-9.7-2 1.4-3.1 3.3-3.1 5.3 0 1.4.6 2.3.6 3.2 0 1-.8 1.8-1.8 1.8S7.2 15.4 7.2 14c-.6 1-.9 2-.9 3.1C6.3 19.3 8.6 21 12 21z" />
  ),
  download: <path d="M12 4v10.5M7.6 10.2 12 14.6l4.4-4.4M5 19h14" />,
  upload: <path d="M12 20V9.5M7.6 13.8 12 9.4l4.4 4.4M5 5h14" />,
  wheat: (
    <>
      <path d="M12 21V9.5" />
      <path d="M12 9.5c0-3 1.4-5 3.5-6.2.8 2.7 0 5-3.5 6.2zM12 9.5c0-3-1.4-5-3.5-6.2C7.7 6 8.5 8.3 12 9.5zM12 14.6c0-3 1.4-5 3.5-6.2.8 2.7 0 5-3.5 6.2zM12 14.6c0-3-1.4-5-3.5-6.2-.8 2.7 0 5 3.5 6.2z" />
    </>
  ),
};

export function Icon({ name, size = 20 }: { name: IconName; size?: number }) {
  return (
    <svg
      className="icon"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {paths[name]}
    </svg>
  );
}

export function Sheet({
  open,
  title,
  subtitle,
  onClose,
  children,
  footer,
}: {
  open: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
}) {
  const closeRef = useRef(onClose);

  useEffect(() => {
    closeRef.current = onClose;
  }, [onClose]);

  // While open, the hardware back button closes this sheet instead of leaving the app.
  useEffect(() => {
    if (!open) return;
    return pushBackHandler(() => closeRef.current());
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = previous;
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="sheet-overlay" onClick={onClose} role="presentation">
      <div
        className="sheet"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="sheet-grip" aria-hidden="true" />
        <div className="sheet-head">
          <div>
            <h2 className="sheet-title">{title}</h2>
            {subtitle && <p className="sheet-subtitle">{subtitle}</p>}
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            <Icon name="close" size={18} />
          </button>
        </div>
        <div className="sheet-body">{children}</div>
        {footer && <div className="sheet-foot">{footer}</div>}
      </div>
    </div>
  );
}

function toText(value: number): string {
  return Number.isFinite(value) ? String(value) : '';
}

export function NumField({
  label,
  value,
  onChange,
  suffix,
  step = 1,
  min = 0,
  hint,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  suffix?: string;
  step?: number;
  min?: number;
  hint?: string;
}) {
  const [text, setText] = useState(toText(value));

  // Keep what you typed while you type it ("" or "1." included). Only adopt a
  // new value from outside when it is not the number you just typed, so a
  // cleared field stays cleared instead of snapping straight back.
  useEffect(() => {
    setText((previous) => {
      if (previous === toText(value)) return previous;
      if (previous.trim().length > 0 && Number.parseFloat(previous) === value) return previous;
      return toText(value);
    });
  }, [value]);

  return (
    <label className="field">
      <span className="field-label">{label}</span>
      <span className="field-control">
        <input
          className="field-input"
          type="number"
          inputMode="decimal"
          value={text}
          min={min}
          step={step}
          onChange={(event) => {
            const raw = event.target.value;
            setText(raw);
            // An empty field means "not typed yet": keep the last saved value
            // rather than collapsing 0 to a floor (1 for pieces) mid-edit.
            if (raw.trim().length === 0) return;
            const parsed = Number.parseFloat(raw);
            if (Number.isFinite(parsed)) onChange(parsed);
          }}
        />
        {suffix && <span className="input-suffix">{suffix}</span>}
      </span>
      {hint && <span className="field-hint">{hint}</span>}
    </label>
  );
}

export function TextField({
  label,
  value,
  onChange,
  placeholder,
  multiline,
  rows = 3,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  multiline?: boolean;
  rows?: number;
}) {
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      {multiline ? (
        <textarea
          className="field-input field-textarea"
          value={value}
          rows={rows}
          placeholder={placeholder}
          onChange={(event) => onChange(event.target.value)}
        />
      ) : (
        <input
          className="field-input"
          type="text"
          value={value}
          placeholder={placeholder}
          onChange={(event) => onChange(event.target.value)}
        />
      )}
    </label>
  );
}

export function Segmented<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
}) {
  return (
    <div className="segmented" role="tablist">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          role="tab"
          aria-selected={value === option.value}
          className={value === option.value ? 'active' : ''}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

export function Stars({ value, onChange }: { value: number; onChange?: (value: number) => void }) {
  return (
    <div className="stars" aria-label={`${value} of 5`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          className={`star${n <= value ? ' on' : ''}`}
          disabled={!onChange}
          aria-label={`Rate ${n}`}
          onClick={() => onChange?.(n === value ? 0 : n)}
        >
          ★
        </button>
      ))}
    </div>
  );
}

export function Toggle({
  label,
  checked,
  onChange,
  hint,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  hint?: string;
}) {
  return (
    <label className="toggle-row">
      <span>
        <span className="toggle-label">{label}</span>
        {hint && <span className="toggle-hint">{hint}</span>}
      </span>
      <input type="checkbox" className="toggle-input" checked={checked} onChange={(event) => onChange(event.target.checked)} />
      <span className="toggle-track" aria-hidden="true">
        <span className="toggle-knob" />
      </span>
    </label>
  );
}

export function Empty({ icon, title, text }: { icon: IconName; title: string; text: string }) {
  return (
    <div className="empty">
      <span className="empty-icon">
        <Icon name={icon} size={24} />
      </span>
      <h3>{title}</h3>
      <p>{text}</p>
    </div>
  );
}

export function SectionHead({ title, action }: { title: string; action?: ReactNode }) {
  return (
    <div className="section-head">
      <h2>{title}</h2>
      {action}
    </div>
  );
}
