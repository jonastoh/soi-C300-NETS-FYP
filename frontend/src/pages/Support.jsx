import PlaceholderGrid from '../components/common/PlaceholderGrid.jsx'

const sections = [
  { title: 'Frequently asked questions', icon: 'help', tone: 'purple', description: 'Common questions about the merchant portal will appear here.' },
  { title: 'Transaction support', icon: 'transactions', description: 'Help with payments and transaction records will appear here.' },
  { title: 'Settlement support', icon: 'settlement', tone: 'teal', description: 'Help with payouts and settlement records will appear here.' },
  { title: 'Invoice support', icon: 'file', description: 'Help with invoices and billing will appear here.' },
  { title: 'Contact NETS support', icon: 'help', tone: 'red', description: 'Merchant support contact information will appear here.' },
]

export default function Support() {
  return <PlaceholderGrid sections={sections} />
}
