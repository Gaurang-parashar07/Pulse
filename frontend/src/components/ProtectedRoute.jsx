import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';

export default function ProtectedRoute({ children }) {
  const { user, ready } = useAuth();
  const location = useLocation();
  if (!ready) return <div className="main">Loading Pulse…</div>;
  if (!user) return <Navigate to="/login" replace state={{ from: location }} />;
  return children;
}
