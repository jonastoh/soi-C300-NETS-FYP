import PlaceholderGrid from '../components/common/PlaceholderGrid.jsx'

const sections = [
  { title: 'Revenue overview', icon: 'payments', tone: 'red', description: 'A summary of sales revenue will appear here.' },
  { title: 'Sales trends', icon: 'analytics', description: 'Changes in sales over time will appear here.' },
  { title: 'Payment channel breakdown', icon: 'transactions', tone: 'teal', description: 'Sales by payment channel will appear here.' },
  { title: 'Peak trading hours', icon: 'time', tone: 'purple', description: 'Your busiest trading periods will appear here.' },
  { title: 'Business performance comparisons', icon: 'analytics', description: 'Comparisons across reporting periods will appear here.' },
  { title: 'Sales insights', icon: 'sparkles', tone: 'purple', description: 'Highlights from your sales activity will appear here.' },
]

export default function Analytics() {
  return <PlaceholderGrid sections={sections} />
}
