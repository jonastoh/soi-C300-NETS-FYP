import { NavLink } from 'react-router'
import Icon from '../common/Icon.jsx'

export default function Sidebar({ pages, menuOpen, onNavigate }) {
  return (
    <aside className="sidebar" id="portal-navigation" data-open={menuOpen}>
      <div className="portal-brand">
        <span className="brand-mark"><Icon name="store" size={23} /></span>
        <span><strong>NETS</strong><span>Merchant Portal</span></span>
      </div>
      <nav className="portal-navigation" aria-label="Merchant portal">
        <p className="navigation-label">Workspace</p>
        <ul>
          {pages.map(({ path, title, icon }) => (
            <li key={path}>
              <NavLink to={path} end onClick={onNavigate}>
                <Icon name={icon} size={19} />
                <span>{title}</span>
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
    </aside>
  )
}
