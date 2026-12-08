export default function Tabs({ items, value, onChange, size = 'md' }) {
  return (
    <div className={`ui-tabs ui-tabs-${size}`} role="tablist">
      {items.map(item => {
        const active = item.value === value;
        const Icon = item.icon;
        return (
          <button
            key={item.value}
            type="button"
            role="tab"
            aria-selected={active}
            className={`ui-tab ${active ? 'active' : ''}`}
            onClick={() => onChange(item.value)}
          >
            {Icon && <Icon size={14} />}
            <span>{item.label}</span>
            {item.count != null && <span className="ui-tab-count">{item.count}</span>}
          </button>
        );
      })}
    </div>
  );
}
