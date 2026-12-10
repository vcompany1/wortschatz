const TABS = [
  { id: 'lernen', label: 'Lernen', icon: <path d="M4 6h16v12H4z M8 10h8 M8 14h5" /> },
  { id: 'spielen', label: 'Spielen', icon: <path d="M8 4h8v4a4 4 0 0 1-8 0V4z M8 6H5a3 3 0 0 0 3 3 M16 6h3a3 3 0 0 1-3 3 M12 12v4 M8 20h8 M10 16h4v4h-4z" /> },
  { id: 'neu', label: 'Neue Karte', icon: <path d="M12 5v14 M5 12h14" /> },
  { id: 'karten', label: 'Karten', icon: <path d="M7 4h12v14H7z M4 7v13h12" /> },
  { id: 'profil', label: 'Profil', icon: <path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M4 20c1.5-4 4.5-5 8-5s6.5 1 8 5" /> },
];

export default function Navigation({ tab, onTab }) {
  return (
    <nav className="navigation" aria-label="Hauptnavigation">
      {TABS.map((t) => (
        <button
          key={t.id}
          className={tab === t.id ? 'aktiv' : ''}
          aria-current={tab === t.id ? 'page' : undefined}
          onClick={() => onTab(t.id)}
        >
          <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            {t.icon}
          </svg>
          <span>{t.label}</span>
        </button>
      ))}
    </nav>
  );
}
