import PlaceholderGrid from '../components/common/PlaceholderGrid.jsx'

const sections = [
  { title: 'Recent notifications', icon: 'bell', tone: 'red', description: 'Your latest account updates will appear here.' },
  { title: 'Payment alerts', icon: 'payments', description: 'Updates about payments that need attention will appear here.' },
  { title: 'Settlement alerts', icon: 'settlement', tone: 'teal', description: 'Updates about payout status will appear here.' },
  { title: 'Notification preferences', icon: 'settings', tone: 'purple', description: 'Options for how you receive alerts will appear here.' },
]

export default function Alerts() {
  return <PlaceholderGrid sections={sections} />
}
