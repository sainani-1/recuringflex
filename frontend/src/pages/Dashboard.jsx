import React, { useEffect, useState, useCallback } from 'react'
import { NavLink } from 'react-router-dom'
import { subscriptionApi, planApi, userApi, paymentApi } from '../services/apiClient.js'
import { useAuth } from '../context/AuthContext.jsx'

export default function Dashboard() {
  const { user } = useAuth()
  const canManage = user?.role === 'ADMIN'
  const [stats, setStats] = useState({ active: 0, expired: 0, cancelled: 0, total: 0 })
  const [revenue, setRevenue] = useState(0)
  const [recentSubs, setRecentSubs] = useState([])
  const [recentPayments, setRecentPayments] = useState([])
  const [userMap, setUserMap] = useState({})
  const [plans, setPlans] = useState([])
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    try {
      const plansRes = await planApi.getAll(canManage)
      setPlans(plansRes.data)

      if (canManage) {
        const [subsRes, usersRes, paymentsRes] = await Promise.all([
          subscriptionApi.getAll(),
          userApi.getAll(),
          paymentApi.getAll()
        ])
        const subs = subsRes.data
        const payments = paymentsRes.data
        const map = {}
        usersRes.data.forEach((account) => { map[account.id] = account.username })
        setUserMap(map)
        setStats({
          active: subs.filter(s => s.status === 'ACTIVE').length,
          expired: subs.filter(s => s.status === 'EXPIRED').length,
          cancelled: subs.filter(s => s.status === 'CANCELLED').length,
          total: subs.length
        })
        setRevenue(payments.filter(p => p.status === 'SUCCESS').reduce((a, p) => a + Number(p.amount), 0))
        setRecentSubs(subs.slice(-5).reverse())
        setRecentPayments(payments.slice(-5).reverse())
      } else {
        const [subsRes, paymentsRes] = await Promise.all([
          subscriptionApi.getByUser(user.userId),
          paymentApi.getByUser(user.userId)
        ])
        const subs = subsRes.data
        const payments = paymentsRes.data
        setUserMap({})
        setStats({
          active: subs.filter(s => s.status === 'ACTIVE').length,
          expired: subs.filter(s => s.status === 'EXPIRED').length,
          cancelled: subs.filter(s => s.status === 'CANCELLED').length,
          total: subs.length
        })
        setRevenue(payments.filter(p => p.status === 'SUCCESS').reduce((a, p) => a + Number(p.amount), 0))
        setRecentSubs(subs.slice(-5).reverse())
        setRecentPayments(payments.slice(-5).reverse())
      }
      setError('')
    } catch {
      setError('Failed to load workspace data. Are the services running?')
    } finally {
      setLoading(false)
    }
  }, [canManage, user?.userId])

  useEffect(() => { load() }, [load])

  const handleExpireDue = async () => {
    try {
      const res = await subscriptionApi.expireDue()
      const renewed = res.data.renewed || 0
      const expired = res.data.expired || 0
      alert(`${renewed} subscription(s) renewed automatically. ${expired} subscription(s) expired.`)
      load()
    } catch {
      alert('Failed to run the lifecycle check.')
    }
  }

  const fmt = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })

  return (
    <div>
      <div className="page-header">
        <div>
          <h2>Workspace overview</h2>
          <p className="page-subtitle">Subscriptions, payments, renewals, and lifecycle status in one place.</p>
        </div>
        {canManage && (
          <button className="btn btn-outline btn-sm" onClick={handleExpireDue}>
            Run expiry check
          </button>
        )}
      </div>
      {error && <div className="error-msg">{error}</div>}
      {loading && <div className="empty-state">Loading workspace...</div>}
      {!loading && (
        <>
          <div className="stats-grid">
            <div className="stat-card green"><div className="stat-label">Active</div><div className="stat-value">{stats.active}</div></div>
            <div className="stat-card red"><div className="stat-label">Expired</div><div className="stat-value">{stats.expired}</div></div>
            <div className="stat-card amber"><div className="stat-label">Cancelled</div><div className="stat-value">{stats.cancelled}</div></div>
            <div className="stat-card blue"><div className="stat-label">Subscriptions</div><div className="stat-value">{stats.total}</div></div>
            <div className="stat-card green"><div className="stat-label">Revenue in view</div><div className="stat-value">{fmt.format(revenue)}</div></div>
          </div>

          <div className="quick-actions">
            <div>
              <strong>Keep your subscriptions moving</strong>
              <span>Choose a plan, review renewals, or inspect the latest payment activity.</span>
            </div>
            <div className="toolbar" style={{ margin: 0 }}>
              <NavLink to="/app/plans" className="btn btn-primary btn-sm">Browse plans</NavLink>
              <NavLink to="/app/subscriptions" className="btn btn-outline btn-sm">View subscriptions</NavLink>
            </div>
          </div>

          {recentSubs.length > 0 && (
            <div className="table-card" style={{ marginBottom: 24 }}>
              <h3 style={{ marginBottom: 14 }}>Recent subscriptions</h3>
              <table>
                <thead>
                  <tr>
                    <th>ID</th>
                    {canManage && <th>User</th>}
                    <th>Plan</th>
                    <th>Status</th>
                    <th>Start</th>
                    <th>End</th>
                  </tr>
                </thead>
                <tbody>
                  {recentSubs.map(s => (
                    <tr key={s.id}>
                      <td>#{s.id}</td>
                      {canManage && <td>{userMap[s.userId] || `User ${s.userId}`}</td>}
                      <td>{s.plan?.name}</td>
                      <td><span className={`badge ${s.status}`}>{s.status}</span></td>
                      <td>{new Date(s.startDate).toLocaleDateString()}</td>
                      <td>{new Date(s.endDate).toLocaleDateString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {recentPayments.length > 0 && (
            <div className="table-card" style={{ marginBottom: 24 }}>
              <h3 style={{ marginBottom: 14 }}>Recent payments</h3>
              <table>
                <thead><tr><th>ID</th><th>Reference</th><th>Amount</th><th>Status</th><th>Date</th></tr></thead>
                <tbody>
                  {recentPayments.map(p => (
                    <tr key={p.id}>
                      <td>#{p.id}</td>
                      <td>{p.referenceId}</td>
                      <td>{p.currency} {p.amount}</td>
                      <td><span className={`badge ${p.status}`}>{p.status}</span></td>
                      <td>{new Date(p.createdAt).toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {plans.length > 0 && (
            <div>
              <div className="page-header"><h3>Plans available in this workspace</h3></div>
              <div className="plans-grid">
                {plans.map(p => (
                  <div className="plan-card" key={p.id}>
                    <div className="plan-name">{p.name}</div>
                    <div className="plan-desc">{p.description || 'Flexible subscription access with secure simulated checkout.'}</div>
                    <div className="plan-price">{fmt.format(p.price)}</div>
                    <div className="plan-cycle">{p.billingCycle} &middot; {p.durationDays} days</div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  )
}
