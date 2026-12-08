export default function EmptyState({ icon: Icon, title, description, action }) {
  return (
    <div className="ui-empty">
      {Icon && (
        <div className="ui-empty-icon">
          <Icon size={20} />
        </div>
      )}
      {title && <div className="ui-empty-title">{title}</div>}
      {description && <p className="ui-empty-desc">{description}</p>}
      {action && <div className="ui-empty-action">{action}</div>}
    </div>
  );
}
