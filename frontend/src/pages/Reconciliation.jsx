import PlaceholderGrid from '../components/common/PlaceholderGrid.jsx'

const sections = [
  { title: 'Reconciliation overview', icon: 'check', tone: 'teal', description: 'A summary of your reconciliation status will appear here.' },
  { title: 'Transaction matching results', icon: 'transactions', description: 'Payments matched to statement entries will appear here.' },
  { title: 'Reconciliation exceptions', icon: 'bell', tone: 'red', description: 'Discrepancies that need review will appear here.' },
  { title: 'Settlement summary', icon: 'settlement', tone: 'teal', description: 'Pending and completed payouts will appear here.' },
  { title: 'Settlement history', icon: 'time', tone: 'purple', description: 'Past settlement records will appear here.' },
]

export default function Reconciliation() {
  return <PlaceholderGrid sections={sections} />
}
