import PlaceholderGrid from '../components/common/PlaceholderGrid.jsx'

const sections = [
  { title: 'Transaction history', icon: 'transactions', description: 'Your merchant payment records will appear here.' },
  { title: 'Search and filter area', icon: 'filter', tone: 'purple', description: 'Controls for finding specific payments will appear here.' },
  { title: 'Transaction details', icon: 'file', tone: 'teal', description: 'Information about an individual payment will appear here.' },
  { title: 'Data import', icon: 'upload', tone: 'red', description: 'Options for importing transaction records will appear here.' },
]

export default function Transactions() {
  return <PlaceholderGrid sections={sections} />
}
