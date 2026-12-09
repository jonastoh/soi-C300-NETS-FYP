import { createContext, useContext } from 'react'

export const DemoMerchantContext = createContext(null)

export function useDemoMerchant() {
  return useContext(DemoMerchantContext)
}
