import React, { useEffect, useState, useCallback } from 'react'
import { subscriptionApi, planApi, userApi } from '../services/apiClient.js'
import { useAuth } from '../context/AuthContext.jsx'
import PaymentModal from '../components/PaymentModal.jsx'

export default function Subscriptions() {
  const { user } = useAuth()
  const canManage = user?.role === 'ADMIN'
  const [subscriptions, setSubscriptions] = useState([])
  const [users, setUsers] = useState([])
  const [plans, setPlans] = useState([])
  const [error, setError] = useState('')
  const [filter, setFilter] = useState('ALL')
  const [payInfo, setPayInfo] = useState(null)
  const [activation, setActivation] = useState({ userId: '', planId: '' })

  const load = useCallback(async () => {
    try {
      if (canManage) {
        const [subsRes, usersRes, plansRes] = await Promise.all([
          subscriptionApi.getAll(),
          userApi.getAll(),
          planApi.getAll(true)
        ])
        setSubscriptions(subsRes.data)
        setUsers(usersRes.data)
        setPlans(plansRes.data)
      } else {
        const [subsRes, plansRes] = await Promise.all([
          subscriptionApi.getByUser(user.userId),
          planApi.getAll()
        ])
        setSubscriptions(subsRes.data)
        setUsers([])
        setPlans(plansRes.data)
      }
      setError('')
    } catch {
      setError('Failed to load subscriptions.')
    }
  }, [canManage, user?.userId])

  useEffect(() => { load() }, [load])

  const handleRenew = async (id) => {
    try {
      await subscriptionApi.renew(id)
      load()
    } catch (err) {
      alert(err.response?.data?.error || 'Renewal failed.')
    }
  }

  const handleCancel = async (id) => {
    if (!confirm('Cancel this subscription?')) return
    try {
      await subscriptionApi.cancel(id)
      load()
    } catch {
      alert('Cancellation failed.')
    }
  }

  const openActivate = () => {
    if (!activation.userId || !activation.planId) {
      setError('Select a user and a plan.')
      return
    }
    const plan = plans.find(p => String(p.id) === String(activation.planId))
    if (!plan) return
    setPayInfo({ plan, userId: activation.userId })
    setError('')
  }

  const filtered = filter === 'ALL' ? subscriptions : subscriptions.filter(s => s.status === filter)

  return (
    <div>
      <div className="page-header">
        <div>
          <h2>Subscriptions</h2>
          <p className="page-subtitle">Review status, renewal history, and upcoming billing dates.</p>
        </div>
        <div className="toolbar" style={{ margin: 0 }}>
          {['ALL', 'ACTIVE', 'EXPIRED', 'CANCELLED'].map(f => (
            <button key={f} className={`btn btn-sm ${filter === f ? 'btn-primary' : 'btn-outline'}`} onClick={() => setFilter(f)}>{f}</button>
          ))}
        </div>
      </div>
      {error && <div className="error-msg">{error}</div>}

      {canManage && (
        <div className="table-card" style={{ marginBottom: 20 }}>
          <h3 style={{ marginBottom: 12 }}>Activate a subscription for a user</h3>
          <div style={{ display: 'flex', gap: 10, alignItems: 'end', flexWrap: 'wrap' }}>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label>User</label>
              <select value={activation.userId} onChange={e => setActivation({ ...activation, userId: e.target.value })} style={{ padding: '7px 10px', borderRadius: 6, border: '1.5px solid #cbd5e1' }}>
                <option value="">Select a user...</option>
                {users.map(account => <option key={account.id} value={account.id}>{account.username} (ID: {account.id})</option>)}
              </select>
            </div>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label>Plan</label>
              <select value={activation.planId} onChange={e => setActivation({ ...activation, planId: e.target.value })} style={{ padding: '7px 10px', borderRadius: 6, border: '1.5px solid #cbd5e1' }}>
                <option value="">Select a plan...</option>
                {plans.filter(p => p.active).map(p => <option key={p.id} value={p.id}>{p.name} — ${p.price}</option>)}
              </select>
            </div>
            <button className="btn btn-primary" onClick={openActivate}>Subscribe (Pay)</button>
          </div>
        </div>
      )}

      <div className="table-card">
        {filtered.length === 0 ? <div className="empty-state">No subscriptions match.</div> : (
          <table>
            <thead>
              <tr>
                <th>ID</th>
                {canManage && <th>User</th>}
                <th>Plan</th>
                <th>Status</th>
                <th>Start</th>
                <th>End</th>
                <th>Renewals</th>
                <th>Auto-renew</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map(s => (
                <tr key={s.id}>
                  <td>#{s.id}</td>
                  {canManage && <td>{users.find(u => String(u.id) === String(s.userId))?.username || `User ${s.userId}`}</td>}
                  <td>{s.plan?.name}</td>
                  <td><span className={`badge ${s.status}`}>{s.status}</span></td>
                  <td>{new Date(s.startDate).toLocaleDateString()}</td>
                  <td>{new Date(s.endDate).toLocaleDateString()}</td>
                  <td>{s.renewalCount}</td>
                  <td><span className={`badge ${String(s.autoRenew)}`}>{s.autoRenew ? 'ON' : 'OFF'}</span></td>
                  <td>
                    <div className="toolbar" style={{ margin: 0 }}>
                      {s.status === 'ACTIVE' && (
                        <>
                          <button className="btn btn-success btn-sm" onClick={() => handleRenew(s.id)}>Renew</button>
                          <button className="btn btn-danger btn-sm" onClick={() => handleCancel(s.id)}>Cancel</button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {payInfo && (
        <PaymentModal
          plan={payInfo.plan}
          userId={payInfo.userId}
          onClose={() => setPayInfo(null)}
          onSuccess={() => { setPayInfo(null); load() }}
        />
      )}
    </div>
  )
}
