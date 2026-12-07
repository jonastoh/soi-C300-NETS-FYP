import { useEffect, useRef, useState } from 'react'
import { Outlet, useMatches } from 'react-router'
import FloatingAssistant from '../assistant/FloatingAssistant.jsx'
import Header from './Header.jsx'
import Sidebar from './Sidebar.jsx'

export default function AppLayout({ pages }) {
  const { handle: page } = useMatches().at(-1)
  const heading = page.heading ?? page.title
  const [menuOpen, setMenuOpen] = useState(false)
  const mainRef = useRef(null)

  useEffect(() => {
    document.title = `${heading} | NETS Merchant Portal`
    window.scrollTo(0, 0)
  }, [heading])

  function handleNavigation(event) {
    if (menuOpen && event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
      setMenuOpen(false)
      mainRef.current.focus()
    }
  }

  return (
    <div className="portal-shell">
      <a className="skip-link" href="#main-content">Skip to content</a>
      <Header title={page.title} menuOpen={menuOpen} toggleMenu={() => setMenuOpen(!menuOpen)} />
      <Sidebar pages={pages} menuOpen={menuOpen} onNavigate={handleNavigation} />
      <main className="portal-main" id="main-content" ref={mainRef} tabIndex={-1} aria-labelledby="page-title">
        <div className="page-intro">
          <h1 id="page-title">{heading}</h1>
          <p>{page.description}</p>
        </div>
        <Outlet />
      </main>
      <FloatingAssistant />
    </div>
  )
}
