import { useEffect, useRef } from 'react'
import { apiUrl } from '../api/client.js'
import useApiQuery from '../api/useApiQuery.js'
import Icon from '../components/common/Icon.jsx'
import { formatAmount, statusLabel } from './transactionFormat.js'

function DetailsList({ entries }) {
  return (
    <dl className="transaction-detail-list">
      {entries.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  )
}

export default function TransactionDetails({ merchantId, transactionId, onClose }) {
  const dialog = useRef(null)
  const { data, loading, error, retry } = useApiQuery(apiUrl(`transactions/${transactionId}`, { merchantId }))
  const transaction = data?.transaction
  const settlement = transaction?.settlement

  useEffect(() => {
    const element = dialog.current
    if (!element.open) element.showModal()
  }, [])

  return (
    <dialog className="transaction-dialog" ref={dialog} onClose={onClose} aria-labelledby="transaction-dialog-title">
      <div className="transaction-dialog-heading">
        <h2 id="transaction-dialog-title">Transaction details</h2>
        <button type="button" className="transaction-button" aria-label="Close transaction details" onClick={() => dialog.current.close()}>
          <Icon name="close" size={19} />
        </button>
      </div>
      {loading && <p role="status">Loading transaction details…</p>}
      {error && (
        <div className="transaction-error" role="alert">
          <p>{error}</p>
          <button type="button" className="transaction-button" onClick={retry}>Try again</button>
        </div>
      )}
      {transaction && (
        <>
          <DetailsList entries={[
            ['Reference', transaction.transactionReference],
            ['Transaction ID', transaction.transactionId],
            ['Merchant ID', transaction.merchantId],
            ['Transaction time', transaction.transactionTime],
            ['Payment channel', transaction.paymentChannel],
            ['Amount', formatAmount(transaction.amount)],
            ['Payment status', <span className="transaction-status" data-status={transaction.status}>{statusLabel(transaction.status)}</span>],
          ]} />
          <div className="transaction-settlement">
            <h3>Linked settlement</h3>
            {settlement ? (
              <DetailsList entries={[
                ['Reference', settlement.settlementReference],
                ['Settlement ID', settlement.settlementId],
                ['Settlement status', <span className="transaction-status" data-status={settlement.status}>{statusLabel(settlement.status)}</span>],
                ['Expected date', settlement.expectedDate],
                ['Settled date', settlement.settledDate ?? '—'],
                ['Gross amount', formatAmount(settlement.grossAmount)],
                ['Fees', formatAmount(settlement.feesAmount)],
                ['Net amount', formatAmount(settlement.netAmount)],
              ]} />
            ) : <p>No settlement information is available.</p>}
          </div>
        </>
      )}
    </dialog>
  )
}
