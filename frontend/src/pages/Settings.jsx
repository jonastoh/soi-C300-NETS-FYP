import PlaceholderGrid from '../components/common/PlaceholderGrid.jsx'

const sections = [
  { title: 'Merchant profile', icon: 'profile', description: 'Your merchant account details will appear here.' },
  { title: 'Business information', icon: 'store', tone: 'teal', description: 'Your registered business details will appear here.' },
  { title: 'Account preferences', icon: 'settings', tone: 'purple', description: 'Options for personalising your workspace will appear here.' },
  { title: 'User management', icon: 'profile', description: 'Users associated with your merchant account will appear here.' },
  { title: 'Security and 2FA settings', icon: 'lock', tone: 'red', description: 'Sign-in and two-factor authentication settings will appear here.' },
]

export default function Settings() {
  return <PlaceholderGrid sections={sections} />
}
