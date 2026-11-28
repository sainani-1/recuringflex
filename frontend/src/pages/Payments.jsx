import React, { useEffect, useState, useCallback } from 'react'
import { paymentApi, userApi } from '../services/apiClient.js'
import { useAuth } from '../context/AuthContext.jsx'

export default function Payments() {
  const { user } = useAuth()
  const canManage = user?.role === 'ADMIN'
  const [payments, setPayments] = useState([])
  const [userMap, setUserMap] = useState({})
  const [error, setError] = useState('')
  const [filter, setFilter] = useState('ALL')

  const load = useCallback(async () => {
    try {
      if (canManage) {
        const [paymentsRes, usersRes] = await Promise.all([paymentApi.getAll(), userApi.getAll()])
        const map = {}
        usersRes.data.forEach(account => { map[account.id] = account.username })
        setPayments(paymentsRes.data)
        setUserMap(map)
      } else {
        const paymentsRes = await paymentApi.getByUser(user.userId)
        setPayments(paymentsRes.data)
        setUserMap({})
      }
      setError('')
    } catch {
      setError('Failed to load payments.')
    }
  }, [canManage, user?.userId])

  useEffect(() => { load() }, [load])

  const filtered = filter === 'ALL' ? payments : payments.filter(p => p.status === filter)
  const collected = filtered.filter(p => p.status === 'SUCCESS').reduce((a, p) => a + Number(p.amount), 0)

  return (
    <div>
      <div className="page-header">
        <div>
          <h2>Payments</h2>
          <p className="page-subtitle">Track simulated authorization, references, and revenue in your workspace.</p>
        </div>
        <div className="toolbar" style={{ margin: 0 }}>
          {['ALL', 'SUCCESS', 'FAILED', 'PENDING'].map(f => (
            <button key={f} className={`btn btn-sm ${filter === f ? 'btn-primary' : 'btn-outline'}`} onClick={() => setFilter(f)}>{f}</button>
          ))}
        </div>
      </div>
      {error && <div className="error-msg">{error}</div>}
      <div className="stats-grid" style={{ marginBottom: 20 }}>
        <div className="stat-card green"><div className="stat-label">Successful</div><div className="stat-value">{payments.filter(p => p.status === 'SUCCESS').length}</div></div>
        <div className="stat-card blue"><div className="stat-label">Filtered revenue</div><div className="stat-value">${collected.toFixed(2)}</div></div>
        <div className="stat-card red"><div className="stat-label">Failed</div><div className="stat-value">{payments.filter(p => p.status === 'FAILED').length}</div></div>
      </div>
      <div className="table-card">
        {filtered.length === 0 ? <div className="empty-state">No payments recorded.</div> : (
          <table>
            <thead><tr><th>ID</th>{canManage && <th>User</th>}<th>Reference</th><th>Description</th><th>Amount</th><th>Status</th><th>Date</th></tr></thead>
            <tbody>
              {filtered.map(p => (
                <tr key={p.id}>
                  <td>#{p.id}</td>
                  {canManage && <td>{userMap[p.userId] || `User ${p.userId}`}</td>}
                  <td>{p.referenceId}</td>
                  <td>{p.description}</td>
                  <td>{p.currency} {p.amount}</td>
                  <td><span className={`badge ${p.status}`}>{p.status}</span></td>
                  <td>{new Date(p.createdAt).toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}
