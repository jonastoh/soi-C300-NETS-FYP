import Icon from '../components/common/Icon.jsx'
import PlaceholderGrid from '../components/common/PlaceholderGrid.jsx'

const businessOverview = [
  { title: 'Key performance indicators', icon: 'analytics', tone: 'red', description: 'Your key business metrics will appear here.' },
  { title: 'Recent transactions', icon: 'transactions', description: 'Your latest payments will appear here.' },
  { title: 'Settlement overview', icon: 'settlement', tone: 'teal', description: 'A summary of your payouts will appear here.' },
]

const additionalSections = [
  { title: 'Business insights', icon: 'sparkles', tone: 'purple', description: 'Highlights from your payment activity will appear here.' },
  { title: 'Quick access', icon: 'shortcut', description: 'Shortcuts to frequently used tools will appear here.' },
]

export default function Home() {
  return (
    <>
      <section className="welcome-banner">
        <div className="welcome-copy">
          <h2>Welcome, Demo Merchant</h2>
          <p>Keep track of your payments and settlements from one place.</p>
        </div>
        <div className="welcome-art" aria-hidden="true">
          <span className="welcome-mark"><Icon name="store" size={44} /></span>
        </div>
      </section>
      <section className="business-overview" aria-labelledby="business-overview-title">
        <h2 id="business-overview-title">Business overview</h2>
        <PlaceholderGrid sections={businessOverview} headingAs="h3" />
      </section>
      <PlaceholderGrid sections={additionalSections} />
    </>
  )
}
