import { useState } from 'react'
import { apiUrl } from '../api/client.js'
import useApiQuery from '../api/useApiQuery.js'
import { DemoMerchantContext } from './demoMerchantContext.js'

export default function DemoMerchantProvider({ children }) {
  const [selectedId, selectMerchant] = useState(1)
  const { data, loading, error, retry, updateData } = useApiQuery(apiUrl('merchants'))
  const merchants = data?.merchants ?? []
  const merchantId = (merchants.find((merchant) => merchant.merchantId === selectedId) ?? merchants[0])?.merchantId

  function replaceMerchant(updated) {
    updateData((previous) => ({
      merchants: previous.merchants.map((merchant) => merchant.merchantId === updated.merchantId ? updated : merchant),
    }))
  }

  return (
    <DemoMerchantContext.Provider value={{ merchants, merchantId, selectMerchant, replaceMerchant, loading, error, retry }}>
      {children}
    </DemoMerchantContext.Provider>
  )
}
