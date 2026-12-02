import { useEffect, useState } from 'react';
import { api } from '../../api';

// OWNER: Zeenat. Admin panel. This is only a demo that mock data works. Replace it.
export default function AdminPage() {
  const [report, setReport] = useState(null);

  useEffect(() => {
    api.getSalesReport().then(setReport);
  }, []);

  if (!report) return <p className="p-4">Loading...</p>;

  return (
    <div className="p-4">
      <h1 className="text-2xl font-bold">Admin panel</h1>
      <p className="text-gray-600">Last {report.daily_sales.length} days of sales (mock data)</p>
      <ul className="mt-4 list-disc pl-6">
        {report.daily_sales.map((d) => (
          <li key={d.day}>{d.day}: {d.orders} orders, Rs {d.sales}</li>
        ))}
      </ul>
    </div>
  );
}
