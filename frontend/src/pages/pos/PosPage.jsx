import { useEffect, useState } from 'react';
import { api } from '../../api';

// OWNER: Rabia. Cashier screen. This is only a demo that mock data works. Replace it.
export default function PosPage() {
  const [menu, setMenu] = useState(null);

  useEffect(() => {
    api.getMenu().then(setMenu);
  }, []);

  if (!menu) return <p className="p-4">Loading menu...</p>;

  return (
    <div className="p-4">
      <h1 className="text-2xl font-bold">Cashier screen</h1>
      <p className="text-gray-600">{menu.categories.length} categories, {menu.deals.length} deals</p>
      <ul className="mt-4 list-disc pl-6">
        {menu.categories.map((c) => (
          <li key={c.id}>{c.name} ({c.items.length} items)</li>
        ))}
      </ul>
    </div>
  );
}
