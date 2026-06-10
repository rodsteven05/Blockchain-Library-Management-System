import { Outlet } from 'react-router';
import { AuthProvider } from '../utils/authContext';

export default function Root() {
  return (
    <AuthProvider>
      <div className="min-h-screen bg-gray-50">
        <Outlet />
      </div>
    </AuthProvider>
  );
}
