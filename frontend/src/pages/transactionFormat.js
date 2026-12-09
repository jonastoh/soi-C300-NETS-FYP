const sgd = new Intl.NumberFormat('en-SG', { style: 'currency', currency: 'SGD', currencyDisplay: 'code' })

export const paymentChannels = ['NETS QR', 'NETS Click', 'eNETS', 'Cards', 'SGQR']
export const paymentStatuses = ['SUCCESS', 'FAILED', 'PENDING', 'REFUNDED']

export function formatAmount(amount) {
  return sgd.format(amount)
}

export function statusLabel(status) {
  return status[0] + status.slice(1).toLowerCase()
}
