import { useState } from 'react'
import { apiUrl, requestJson } from '../api/client.js'
import useApiQuery from '../api/useApiQuery.js'
import Icon from '../components/common/Icon.jsx'
import PlaceholderGrid from '../components/common/PlaceholderGrid.jsx'
import { useDemoMerchant } from '../merchant/demoMerchantContext.js'
import './merchant-records.css'

const laterSections = [
  { title: 'User management', icon: 'profile', description: 'Planned for a later phase.' },
  { title: 'Security and 2FA settings', icon: 'lock', tone: 'red', description: 'Planned for a later phase.' },
]

function ProfileEditor({ profile, profileWritesEnabled, replaceMerchant }) {
  const [savedProfile, setSavedProfile] = useState(profile)
  const [draft, setDraft] = useState(null)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [writesDenied, setWritesDenied] = useState(false)
  const editable = profileWritesEnabled && !writesDenied

  function startEditing() {
    setMessage('')
    setError('')
    setDraft({ merchant_name: savedProfile.merchantName, business_type: savedProfile.businessType })
  }

  function cancelEditing() {
    setDraft(null)
    setError('')
  }

  async function save(event) {
    event.preventDefault()
    const merchantName = draft.merchant_name.trim()
    const businessType = draft.business_type.trim()
    if (!merchantName || !businessType) {
      setError('Enter a merchant name and business type.')
      return
    }
    if ([...merchantName].length > 120 || [...businessType].length > 70) {
      setError('Use up to 120 characters for the merchant name and 70 for the business type.')
      return
    }

    setError('')
    setSaving(true)
    try {
      const { merchant } = await requestJson(apiUrl('merchants/' + profile.merchantId), {
        method: 'PUT',
        body: { merchant_name: merchantName, business_type: businessType },
      })
      setSavedProfile(merchant)
      replaceMerchant(merchant)
      setDraft(null)
      setMessage('Merchant profile saved.')
    } catch (error) {
      if (error.code === 'DEMO_WRITES_DISABLED') {
        setWritesDenied(true)
        setDraft(null)
      }
      setError(error.message)
    } finally {
      setSaving(false)
    }
  }

  function updateDraft(event) {
    const { name, value } = event.target
    setDraft((previous) => ({ ...previous, [name]: value }))
  }

  return (
    <>
      <dl className="merchant-fields">
        <div><dt>Merchant ID</dt><dd>{savedProfile.merchantId}</dd></div>
        <div><dt>Merchant code</dt><dd>{savedProfile.merchantCode}</dd></div>
        {!draft && (
          <>
            <div><dt>Merchant name</dt><dd>{savedProfile.merchantName}</dd></div>
            <div><dt>Business type</dt><dd>{savedProfile.businessType}</dd></div>
          </>
        )}
      </dl>
      {editable && draft && (
        <form className="merchant-profile-form" onSubmit={save}>
          <label>
            Merchant name
            <input name="merchant_name" value={draft.merchant_name} onChange={updateDraft} required disabled={saving} />
          </label>
          <label>
            Business type
            <input name="business_type" value={draft.business_type} onChange={updateDraft} required disabled={saving} />
          </label>
          <div className="merchant-actions">
            <button type="submit" className="merchant-button merchant-button-primary" disabled={saving}>{saving ? 'Saving…' : 'Save changes'}</button>
            <button type="button" className="merchant-button" onClick={cancelEditing} disabled={saving}>Cancel</button>
          </div>
        </form>
      )}
      {editable && !draft && <button type="button" className="merchant-button" onClick={startEditing}>Edit profile</button>}
      {!editable && <p className="merchant-readonly">Read only. Local demo writes are disabled.</p>}
      {message && <p className="merchant-success" role="status">{message}</p>}
      {error && <p className="merchant-error" role="alert">{error}</p>}
    </>
  )
}

export default function Settings({ merchantId }) {
  const { replaceMerchant } = useDemoMerchant()
  const { data, loading, error, retry } = useApiQuery(apiUrl('merchants/' + merchantId))

  return (
    <div className="merchant-records">
      <section className="merchant-panel" aria-labelledby="merchant-profile-title">
        <div className="merchant-panel-heading">
          <span className="section-icon"><Icon name="profile" /></span>
          <h2 id="merchant-profile-title">Merchant profile</h2>
        </div>
        {loading && <p role="status">Loading merchant profile…</p>}
        {error && (
          <div className="merchant-feedback" role="alert">
            <p>{error}</p>
            <button type="button" className="merchant-button" onClick={retry}>Try again</button>
          </div>
        )}
        {data && <ProfileEditor profile={data.merchant} profileWritesEnabled={data.profileWritesEnabled} replaceMerchant={replaceMerchant} />}
      </section>
      <PlaceholderGrid sections={laterSections} />
    </div>
  )
}
