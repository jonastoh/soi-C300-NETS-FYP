import { useDemoMerchant } from './demoMerchantContext.js'

export default function MerchantPage({ Page }) {
  const { merchantId, loading, error } = useDemoMerchant()

  if (loading) return <p role="status">Loading demo merchants…</p>
  if (error) return <p role="alert">Demo merchants are unavailable. Retry using the selector.</p>
  if (merchantId === undefined) return <p role="status">No demo merchants are available.</p>
  return <Page key={merchantId} merchantId={merchantId} />
}
