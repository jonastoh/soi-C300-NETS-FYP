import Icon from '../common/Icon.jsx'
import DemoMerchantSelector from '../../merchant/DemoMerchantSelector.jsx'

export default function Header({ title, menuOpen, toggleMenu }) {
  return (
    <header className="portal-header">
      <div className="header-page">
        <button className="menu-toggle" type="button" aria-controls="portal-navigation"
          aria-expanded={menuOpen} aria-label={menuOpen ? 'Close navigation' : 'Open navigation'}
          onClick={toggleMenu}>
          <Icon name={menuOpen ? 'close' : 'menu'} />
        </button>
        <span className="header-title">{title}</span>
      </div>
      <div className="header-tools">
        <span className="prototype-badge">Student Prototype</span>
        <span className="header-bell" aria-hidden="true"><Icon name="bell" size={19} /></span>
        <DemoMerchantSelector />
      </div>
    </header>
  )
}
