import PlaceholderGrid from '../components/common/PlaceholderGrid.jsx'

const sections = [
  { title: 'Invoice history', icon: 'file', tone: 'red', description: 'Past merchant invoices will appear here.' },
  { title: 'Available reports', icon: 'analytics', description: 'Reports available for your account will appear here.' },
  { title: 'Report generation', icon: 'settings', tone: 'purple', description: 'Options for creating reports will appear here.' },
  { title: 'Export options', icon: 'download', tone: 'teal', description: 'Available file formats will appear here.' },
]

export default function Reports() {
  return <PlaceholderGrid sections={sections} />
}
