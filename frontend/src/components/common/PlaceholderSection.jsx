import Icon from './Icon.jsx'

export default function PlaceholderSection({ title, icon, description, tone = 'blue', headingAs: Heading = 'h2' }) {
  return (
    <section className="placeholder-card">
      <div className="placeholder-heading">
        <span className="section-icon" data-tone={tone}><Icon name={icon} /></span>
        <Heading>{title}</Heading>
      </div>
      <p className="placeholder-content">{description}</p>
    </section>
  )
}
