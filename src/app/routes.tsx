import { createBrowserRouter } from 'react-router';
import Root from './components/Root';
import Login from './components/Login';
import Signup from './components/Signup';
import LibrarianDashboard from './components/LibrarianDashboard';
import BorrowerPortal from './components/BorrowerPortal';
import NotFound from './components/NotFound';
import AdminLogin from './components/AdminLogin';
import AdminDashboard from './components/AdminDashboard';
import SetupLibrarian from './components/SetupLibrarian';

export const router = createBrowserRouter([
  {
    path: '/',
    Component: Root,
    children: [
      { index: true, Component: Login },
      { path: 'signup', Component: Signup },
      { path: 'librarian', Component: LibrarianDashboard },
      { path: 'borrower', Component: BorrowerPortal },
      { path: 'admin', Component: AdminLogin },
      { path: 'admin/dashboard', Component: AdminDashboard },
      { path: 'setup-librarian', Component: SetupLibrarian },
      { path: '*', Component: NotFound },
    ],
  },
]);
