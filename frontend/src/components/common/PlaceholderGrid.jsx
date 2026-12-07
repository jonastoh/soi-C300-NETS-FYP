import PlaceholderSection from './PlaceholderSection.jsx'

export default function PlaceholderGrid({ sections, headingAs }) {
  return (
    <div className="feature-grid">
      {sections.map((section) => <PlaceholderSection key={section.title} headingAs={headingAs} {...section} />)}
    </div>
  )
}
