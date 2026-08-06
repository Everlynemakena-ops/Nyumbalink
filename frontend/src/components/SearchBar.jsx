export default function SearchBar({ value, onChange }) {
  return (
    <div className="hero-search">
      <svg
        className="search-icon"
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
      >
        <circle cx="11" cy="11" r="7" />
        <line x1="16.65" y1="16.65" x2="21" y2="21" />
      </svg>

      <input
        className="search-bar"
        type="text"
        placeholder="Search by title, address, or city..."
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
}
