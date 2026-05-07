import { useState, useEffect, useRef } from "react";

interface Sector {
  id: string;
  name: string;
}

interface Props {
  value: string;
  onChange: (val: string) => void;
  placeholder?: string;
  className?: string;
}

export default function SectorAutocomplete({ value, onChange, placeholder = "e.g. Downtown", className }: Props) {
  const [sectors, setSectors] = useState<Sector[]>([]);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetch("/api/sectors", { credentials: "include" })
      .then(r => r.json())
      .then(data => setSectors(Array.isArray(data) ? data : []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  const filtered = value.trim()
    ? sectors.filter(s => s.name.toLowerCase().includes(value.toLowerCase()))
    : sectors;

  return (
    <div ref={ref} className="relative">
      <input
        type="text"
        value={value}
        onChange={e => { onChange(e.target.value); setOpen(true); }}
        onFocus={() => setOpen(true)}
        placeholder={placeholder}
        className={className}
        autoComplete="off"
      />
      {open && filtered.length > 0 && (
        <ul className="absolute z-50 left-0 right-0 mt-1 bg-white border border-gray-200 rounded shadow-md max-h-48 overflow-y-auto text-sm">
          {filtered.map(s => (
            <li
              key={s.id}
              onMouseDown={e => { e.preventDefault(); onChange(s.name); setOpen(false); }}
              className={`px-3 py-2 cursor-pointer hover:bg-blue-50 ${
                value.toLowerCase() === s.name.toLowerCase() ? "bg-blue-50 text-blue-700 font-medium" : "text-gray-700"
              }`}
            >
              {s.name}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
