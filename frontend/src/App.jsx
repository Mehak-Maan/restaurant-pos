import { Navigate, Route, Routes } from 'react-router-dom';
import PosPage from './pages/pos/PosPage.jsx';
import AdminPage from './pages/admin/AdminPage.jsx';

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Navigate to="/pos" replace />} />
      <Route path="/pos/*" element={<PosPage />} />     {/* Rabia: cashier screen */}
      <Route path="/admin/*" element={<AdminPage />} /> {/* Zeenat: admin panel */}
    </Routes>
  );
}
