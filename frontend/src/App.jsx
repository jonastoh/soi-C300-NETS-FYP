import { createBrowserRouter, Navigate, RouterProvider } from 'react-router'
import AppLayout from './components/layout/AppLayout.jsx'
import Alerts from './pages/Alerts.jsx'
import Analytics from './pages/Analytics.jsx'
import Home from './pages/Home.jsx'
import Reconciliation from './pages/Reconciliation.jsx'
import Reports from './pages/Reports.jsx'
import Settings from './pages/Settings.jsx'
import Support from './pages/Support.jsx'
import Transactions from './pages/Transactions.jsx'

const pages = [
  {
    path: '/',
    title: 'Home / Overview',
    heading: 'Overview',
    icon: 'home',
    description: 'A single place to view your merchant activity, settlements, and business insights.',
    Page: Home,
  },
  {
    path: '/analytics',
    title: 'Dashboard & Analytics',
    icon: 'analytics',
    description: 'Explore sales patterns and see how your business performs across payment channels.',
    Page: Analytics,
  },
  {
    path: '/reconciliation',
    title: 'Reconciliation & Settlements',
    icon: 'settlement',
    description: 'Review matched payments, look into discrepancies, and keep track of settlements.',
    Page: Reconciliation,
  },
  {
    path: '/transactions',
    title: 'Transactions & Data',
    icon: 'transactions',
    description: 'Look up individual payments and access your merchant transaction records.',
    Page: Transactions,
  },
  {
    path: '/reports',
    title: 'Invoices & Reports',
    icon: 'file',
    description: 'Find merchant invoices and accounting reports in one place.',
    Page: Reports,
  },
  {
    path: '/alerts',
    title: 'Alerts & Notifications',
    icon: 'bell',
    description: 'Review updates about your merchant account, payments, and settlements.',
    Page: Alerts,
  },
  {
    path: '/settings',
    title: 'Merchant Settings',
    icon: 'settings',
    description: 'Find your business details, account preferences, and security settings.',
    Page: Settings,
  },
  {
    path: '/support',
    title: 'Help & Support',
    icon: 'help',
    description: 'Find answers and support for payments, settlements, and invoices.',
    Page: Support,
  },
]

const router = createBrowserRouter([
  {
    element: <AppLayout pages={pages} />,
    children: pages.map(({ Page, path, ...details }) => ({
      path,
      element: <Page />,
      handle: details,
    })),
  },
  { path: '*', element: <Navigate to="/" replace /> },
])

export default function App() {
  return <RouterProvider router={router} />
}
