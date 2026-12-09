import { useState } from 'react'
import { apiUrl } from '../api/client.js'
import useApiQuery from '../api/useApiQuery.js'
import Icon from '../components/common/Icon.jsx'
import TransactionDetails from './TransactionDetails.jsx'
import { formatAmount, paymentChannels, paymentStatuses, statusLabel } from './transactionFormat.js'
import './transactions.css'

const emptyFilters = { search: '', status: '', channel: '', startDate: '', endDate: '' }
const pageSize = 10

function TransactionHistory({ merchantId }) {
  const [draft, setDraft] = useState(emptyFilters)
  const [filters, setFilters] = useState(emptyFilters)
  const [page, setPage] = useState(1)
  const [transactionId, setTransactionId] = useState(null)
  const { data, error, loading, retry } = useApiQuery(apiUrl('transactions', { merchantId, ...filters, page, pageSize }))
  const pagination = data?.pagination
  const transactions = data?.transactions

  function updateDraft(event) {
    const { name, value } = event.target
    setDraft((current) => ({ ...current, [name]: value }))
  }

  function applyFilters(event) {
    event.preventDefault()
    setPage(1)
    setFilters({ ...draft, search: draft.search.trim() })
  }

  function clearFilters() {
    setDraft(emptyFilters)
    setFilters(emptyFilters)
    setPage(1)
  }

  return (
    <div className="transaction-page">
      <section className="transaction-card" aria-labelledby="transaction-history-title">
        <div className="transaction-heading">
          <span className="section-icon"><Icon name="transactions" /></span>
          <h2 id="transaction-history-title">Transaction history</h2>
        </div>
        <form className="transaction-filters" onSubmit={applyFilters}>
          <label>
            Transaction reference
            <input name="search" type="search" placeholder="Search by reference" maxLength={40} value={draft.search} onChange={updateDraft} />
          </label>
          <label>
            Payment status
            <select name="status" value={draft.status} onChange={updateDraft}>
              <option value="">All statuses</option>
              {paymentStatuses.map((status) => <option key={status} value={status}>{statusLabel(status)}</option>)}
            </select>
          </label>
          <label>
            Payment channel
            <select name="channel" value={draft.channel} onChange={updateDraft}>
              <option value="">All channels</option>
              {paymentChannels.map((channel) => <option key={channel}>{channel}</option>)}
            </select>
          </label>
          <label>
            Start date
            <input name="startDate" type="date" value={draft.startDate} onChange={updateDraft} />
          </label>
          <label>
            End date
            <input name="endDate" type="date" value={draft.endDate} onChange={updateDraft} />
          </label>
          <div className="transaction-actions">
            <button className="transaction-button transaction-button-primary" type="submit">
              <Icon name="filter" size={16} /> Apply filters
            </button>
            <button className="transaction-button" type="button" onClick={clearFilters}>Clear filters</button>
          </div>
        </form>

        <div className="transaction-results" aria-busy={loading}>
          {loading && <p className="transaction-message" role="status">Loading transactions…</p>}
          {error && (
            <div className="transaction-message transaction-error" role="alert">
              <p>{error}</p>
              <button type="button" className="transaction-button" onClick={retry}>Try again</button>
            </div>
          )}
          {transactions?.length === 0 && (
            <p className="transaction-message" role="status">
              {pagination.total ? 'No transactions on this page.' : 'No transactions match these filters.'}
            </p>
          )}
          {transactions?.length > 0 && (
            <div className="transaction-table-scroll" tabIndex={0} role="region" aria-label="Transaction history table">
              <table className="transaction-table">
                <thead>
                  <tr>
                    <th scope="col">Reference</th>
                    <th scope="col" aria-sort="descending">Transaction time</th>
                    <th scope="col">Payment channel</th>
                    <th scope="col" className="transaction-amount">Amount</th>
                    <th scope="col">Payment status</th>
                  </tr>
                </thead>
                <tbody>
                  {transactions.map((transaction) => (
                    <tr key={transaction.transactionId}>
                      <th scope="row">
                        <button className="transaction-link" type="button" onClick={() => setTransactionId(transaction.transactionId)}>
                          {transaction.transactionReference}
                        </button>
                      </th>
                      <td><time dateTime={transaction.transactionTime.replace(' ', 'T')}>{transaction.transactionTime}</time></td>
                      <td>{transaction.paymentChannel}</td>
                      <td className="transaction-amount">{formatAmount(transaction.amount)}</td>
                      <td><span className="transaction-status" data-status={transaction.status}>{statusLabel(transaction.status)}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {pagination?.total > 0 && (
            <nav className="transaction-pagination" aria-label="Transaction pages">
              <p role="status">
                {transactions.length > 0
                  ? `${(page - 1) * pageSize + 1}–${(page - 1) * pageSize + transactions.length} of ${pagination.total} transactions`
                  : `${pagination.total} transactions`}
              </p>
              <div className="transaction-actions">
                <button type="button" className="transaction-button" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button>
                <button type="button" className="transaction-button" disabled={page >= pagination.totalPages} onClick={() => setPage(page + 1)}>Next</button>
              </div>
            </nav>
          )}
        </div>
      </section>

      <section className="transaction-card transaction-import" aria-labelledby="transaction-import-title">
        <div className="transaction-heading">
          <span className="section-icon" data-tone="red"><Icon name="upload" /></span>
          <div>
            <h2 id="transaction-import-title">Synthetic CSV import</h2>
            <p>Use the backend command-line tool to preview or import synthetic transactions.</p>
          </div>
        </div>
      </section>
      {transactionId !== null && (
        <TransactionDetails merchantId={merchantId} transactionId={transactionId} onClose={() => setTransactionId(null)} />
      )}
    </div>
  )
}

export default function Transactions({ merchantId = 1 }) {
  return <TransactionHistory key={merchantId} merchantId={merchantId} />
}
