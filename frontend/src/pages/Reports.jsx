import { useEffect, useRef, useState } from 'react'
import { apiUrl, requestPdf } from '../api/client.js'
import useApiQuery from '../api/useApiQuery.js'
import Icon from '../components/common/Icon.jsx'
import { formatAmount, statusLabel } from './transactionFormat.js'
import './merchant-records.css'

const invoice = {
  path: 'invoices', key: 'invoice', id: 'invoiceId', reference: 'invoiceNumber',
  title: 'Invoice history', details: 'Invoice details', referenceLabel: 'Invoice number',
  periodLabel: 'Billing period', description: 'Monthly service-fee invoices.', icon: 'file', tone: 'red',
}

const statement = {
  path: 'statements', key: 'statement', id: 'statementId', reference: 'statementReference',
  title: 'Settlement statement history', details: 'Settlement statement details', referenceLabel: 'Statement reference',
  periodLabel: 'Reporting period', description: 'Reported settlement batches and amounts.', icon: 'settlement', tone: 'teal',
}

function period(record) {
  return record.periodStart + ' to ' + record.periodEnd
}

function DocumentState({ request, loadingText }) {
  if (request.loading) return <p role="status">{loadingText}</p>
  if (request.errorCode === 'STATEMENT_SETUP_REQUIRED') {
    return (
      <div className="merchant-feedback" role="status">
        <strong>Statement setup required</strong>
        <p>Apply the reviewed settlement statement migration before viewing statements.</p>
        <button type="button" className="merchant-button" onClick={request.retry}>Check again</button>
      </div>
    )
  }
  if (request.error) {
    return (
      <div className="merchant-feedback" role="alert">
        <p>{request.error}</p>
        <button type="button" className="merchant-button" onClick={request.retry}>Try again</button>
      </div>
    )
  }
  return null
}

function DownloadPdf({ path, merchantId, filename }) {
  const [error, setError] = useState('')
  const [downloading, setDownloading] = useState(false)
  const pending = useRef(null)
  useEffect(() => () => pending.current?.abort(), [])

  async function download() {
    if (pending.current) return
    const controller = new AbortController()
    pending.current = controller
    setDownloading(true)
    setError('')
    try {
      const pdf = await requestPdf(apiUrl(path, { merchantId }), controller.signal)
      if (controller.signal.aborted) return
      const url = URL.createObjectURL(pdf)
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = filename
      anchor.click()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch (error) {
      if (!controller.signal.aborted) setError(error.message)
    } finally {
      pending.current = null
      if (!controller.signal.aborted) setDownloading(false)
    }
  }

  return (
    <div className="merchant-download">
      <button type="button" className="merchant-button merchant-button-primary" onClick={download} disabled={downloading}>
        <Icon name="download" size={17} />
        {downloading ? 'Preparing PDF…' : 'Download synthetic PDF'}
      </button>
      {error && <p role="alert">{error}</p>}
    </div>
  )
}

function StatementEntries({ entries }) {
  return (
    <div className="statement-entries">
      <h3>Statement entries</h3>
      {entries.length === 0 ? <p>No entries for this statement.</p> : (
        <div className="merchant-table-scroll" role="region" aria-label="Statement entries" tabIndex={0}>
          <table className="merchant-table">
            <thead>
              <tr>
                <th scope="col">Settlement reference</th>
                <th scope="col">Reported date</th>
                <th scope="col">Gross</th>
                <th scope="col">Fees</th>
                <th scope="col">Net</th>
              </tr>
            </thead>
            <tbody>
              {entries.map((entry) => (
                <tr key={entry.entryId}>
                  <th scope="row">
                    {entry.settlementReference}
                    {entry.fixtureNote && <small className="statement-fixture-note">{entry.fixtureNote}</small>}
                  </th>
                  <td>{entry.reportedSettlementDate ?? '—'}</td>
                  <td>{formatAmount(entry.reportedGrossAmount)}</td>
                  <td>{formatAmount(entry.reportedFeesAmount)}</td>
                  <td>{formatAmount(entry.reportedNetAmount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

function DocumentDetails({ type, id, merchantId, onClose }) {
  const dialog = useRef(null)
  const path = type.path + '/' + id
  const request = useApiQuery(apiUrl(path, { merchantId }))
  const record = request.data?.[type.key]

  useEffect(() => {
    if (!dialog.current.open) dialog.current.showModal()
  }, [])

  const fields = record && [
    [type.referenceLabel, record[type.reference]],
    [type.periodLabel, period(record)],
    ['Merchant ID', record.merchantId],
    ['Issue date', record.issueDate],
    ...(type === invoice ? [
      ['Invoice type', record.invoiceType],
      ['Due date', record.dueDate],
      ['Status', statusLabel(record.status)],
      ['Amount due', formatAmount(record.amountDue)],
    ] : []),
  ]

  return (
    <dialog className="merchant-dialog" ref={dialog} onClose={onClose} aria-labelledby="document-dialog-title">
      <div className="merchant-dialog-heading">
        <h2 id="document-dialog-title">{type.details}</h2>
        <button type="button" className="merchant-button" aria-label="Close document details" onClick={() => dialog.current.close()}>
          <Icon name="close" size={18} />
        </button>
      </div>
      <DocumentState request={request} loadingText="Loading document details…" />
      {record && (
        <>
          <dl className="merchant-fields">
            {fields.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
          </dl>
          {type === statement && <StatementEntries entries={record.entries} />}
          <DownloadPdf path={path + '/download'} merchantId={merchantId} filename={'synthetic-' + type.key + '-' + id + '.pdf'} />
        </>
      )}
    </dialog>
  )
}

function DocumentSection({ type, merchantId }) {
  const [selectedId, setSelectedId] = useState(null)
  const request = useApiQuery(apiUrl(type.path, { merchantId }))
  const records = request.data?.[type.path]
  const headingId = type.path + '-title'
  const isInvoice = type === invoice

  return (
    <section className="merchant-panel" aria-labelledby={headingId}>
      <div className="merchant-panel-heading">
        <span className="section-icon" data-tone={type.tone}><Icon name={type.icon} /></span>
        <div><h2 id={headingId}>{type.title}</h2><p>{type.description}</p></div>
      </div>
      <DocumentState request={request} loadingText={'Loading ' + type.path + '…'} />
      {records?.length === 0 && <p role="status">No {type.path} for this demo merchant.</p>}
      {records?.length > 0 && (
        <div className="merchant-table-scroll" role="region" aria-label={type.title + ' table'} tabIndex={0}>
          <table className="merchant-table">
            <thead>
              <tr>
                <th scope="col">{type.referenceLabel}</th>
                <th scope="col">{type.periodLabel}</th>
                <th scope="col">Issue date</th>
                {isInvoice ? <><th scope="col">Due date</th><th scope="col">Amount due</th><th scope="col">Status</th></> : <th scope="col">Entries</th>}
              </tr>
            </thead>
            <tbody>
              {records.map((record) => (
                <tr key={record[type.id]}>
                  <th scope="row">
                    <button type="button" className="merchant-link" onClick={() => setSelectedId(record[type.id])}>
                      {record[type.reference]}
                    </button>
                  </th>
                  <td>{period(record)}</td>
                  <td>{record.issueDate}</td>
                  {isInvoice ? (
                    <>
                      <td>{record.dueDate}</td>
                      <td>{formatAmount(record.amountDue)}</td>
                      <td><span className="merchant-document-status" data-status={record.status}>{statusLabel(record.status)}</span></td>
                    </>
                  ) : <td>{record.entryCount}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {selectedId !== null && <DocumentDetails type={type} id={selectedId} merchantId={merchantId} onClose={() => setSelectedId(null)} />}
    </section>
  )
}

export default function Reports({ merchantId }) {
  return (
    <div className="merchant-records">
      <DocumentSection type={invoice} merchantId={merchantId} />
      <DocumentSection type={statement} merchantId={merchantId} />
      <p className="merchant-future">Sales reports and accounting PDF and Excel exports are planned for a later phase.</p>
    </div>
  )
}
