import Icon from '../components/common/Icon.jsx'
import { useDemoMerchant } from './demoMerchantContext.js'
import './merchant-selector.css'

export default function DemoMerchantSelector() {
  const { merchantId, merchants, selectMerchant, loading, error, retry } = useDemoMerchant()
  return (
    <div className="merchant-identity">
      <span className="merchant-avatar" aria-hidden="true"><Icon name="profile" size={18} /></span>
      <div className="demo-merchant-selector">
        <label htmlFor="demo-merchant">Demo Merchant Selector</label>
        <select id="demo-merchant" value={merchantId ?? ''} disabled={!merchants.length}
          onChange={(event) => selectMerchant(Number(event.target.value))}>
          {!merchants.length && <option value="">{loading ? 'Loading merchants…' : error ? 'Merchants unavailable' : 'No demo merchants'}</option>}
          {merchants.map((merchant) => (
            <option key={merchant.merchantId} value={merchant.merchantId}>{merchant.merchantName}</option>
          ))}
        </select>
        {error && <button type="button" className="demo-merchant-retry" onClick={retry}>Retry merchants</button>}
      </div>
    </div>
  )
}
