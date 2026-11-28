import React, { useEffect, useState, useCallback } from 'react'
import { planApi, userApi } from '../services/apiClient.js'
import { useAuth } from '../context/AuthContext.jsx'
import PaymentModal from '../components/PaymentModal.jsx'
import PlanDetailModal from '../components/PlanDetailModal.jsx'

const emptyForm = {
  name: '',
  description: '',
  features: '',
  price: '',
  billingCycle: 'MONTHLY',
  durationDays: 30,
  active: true
}

export default function Plans() {
  const { user } = useAuth()
  const canManage = user?.role === 'ADMIN'
  const [plans, setPlans] = useState([])
  const [showForm, setShowForm] = useState(false)
  const [error, setError] = useState('')
  const [editing, setEditing] = useState(null)
  const [form, setForm] = useState(emptyForm)
  const [detailPlan, setDetailPlan] = useState(null)
  const [payPlan, setPayPlan] = useState(null)
  const [users, setUsers] = useState([])
  const [selectedUserId, setSelectedUserId] = useState('')

  const load = useCallback(async () => {
    try {
      const res = await planApi.getAll(canManage)
      setPlans(res.data)
      setError('')
    } catch {
      setError('Failed to load plans.')
    }
  }, [canManage])

  useEffect(() => {
    load()
    if (canManage) {
      userApi.getAll().then(r => setUsers(r.data)).catch(() => {})
    } else {
      setUsers([])
    }
  }, [load, canManage])

  const resetForm = () => {
    setForm(emptyForm)
    setShowForm(false)
    setEditing(null)
  }

  const startCreate = () => {
    setForm(emptyForm)
    setEditing(null)
    setShowForm(true)
  }

  const handleCreate = async (e) => {
    e.preventDefault()
    try {
      const data = { ...form, price: Number(form.price) }
      if (editing) await planApi.update(editing, data)
      else await planApi.create(data)
      resetForm()
      load()
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to save plan.')
    }
  }

  const handleDeactivate = async (id) => {
    if (!confirm('Deactivate this plan?')) return
    try {
      await planApi.deactivate(id)
      load()
    } catch {
      setError('Failed to deactivate plan.')
    }
  }

  const startEdit = (plan) => {
    setEditing(plan.id)
    setForm({
      name: plan.name,
      description: plan.description || '',
      features: plan.features || '',
      price: String(plan.price),
      billingCycle: plan.billingCycle,
      durationDays: plan.durationDays,
      active: plan.active
    })
    setShowForm(true)
  }

  const openSubscribe = (plan) => {
    if (canManage && !selectedUserId) {
      setError('Select a user first for activation.')
      return
    }
    setPayPlan({ plan, userId: canManage ? selectedUserId : user.userId })
    setError('')
  }

  const fmt = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })

  return (
    <div>
      <div className="page-header">
        <div>
          <h2>Plans &amp; billing</h2>
          <p className="page-subtitle">Choose a subscription, or manage the plans available to every account.</p>
        </div>
        {canManage && (
          <button className="btn btn-primary btn-sm" onClick={() => showForm ? resetForm() : startCreate()}>
            {showForm ? 'Close' : '+ Add plan'}
          </button>
        )}
      </div>
      {error && <div className="error-msg">{error}</div>}

      {canManage && showForm && (
        <div className="table-card" style={{ marginBottom: 24 }}>
          <h3 style={{ marginBottom: 14 }}>{editing ? 'Edit plan' : 'Create a plan'}</h3>
          <form onSubmit={handleCreate}>
            <div className="grid-2">
              <div className="form-group"><label>Plan name</label><input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} required /></div>
              <div className="form-group"><label>Price (USD)</label><input type="number" step="0.01" min="0" value={form.price} onChange={e => setForm({ ...form, price: e.target.value })} required /></div>
              <div className="form-group"><label>Billing cycle</label>
                <select value={form.billingCycle} onChange={e => setForm({ ...form, billingCycle: e.target.value })}>
                  {['MONTHLY', 'QUARTERLY', 'YEARLY'].map(c => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              <div className="form-group"><label>Duration (days)</label><input type="number" min="1" value={form.durationDays} onChange={e => setForm({ ...form, durationDays: Number(e.target.value) })} required /></div>
              <div className="form-group"><label>Description</label><input value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} /></div>
              <div className="form-group"><label>Features (one per line)</label><textarea rows={3} value={form.features} onChange={e => setForm({ ...form, features: e.target.value })} /></div>
              <div className="form-group"><label>Availability</label>
                <select value={form.active} onChange={e => setForm({ ...form, active: e.target.value === 'true' })}>
                  <option value={true}>Enabled</option><option value={false}>Disabled</option>
                </select>
              </div>
            </div>
            <button className="btn btn-primary" type="submit">{editing ? 'Update plan' : 'Create plan'}</button>
          </form>
        </div>
      )}

      {canManage && (
        <div className="table-card" style={{ marginBottom: 20, display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
          <span style={{ fontWeight: 600, fontSize: '0.9rem' }}>Activate for user:</span>
          <select value={selectedUserId} onChange={e => setSelectedUserId(e.target.value)} style={{ padding: '7px 10px', borderRadius: 6, border: '1.5px solid #cbd5e1', minWidth: 180 }}>
            <option value="">Select a user...</option>
            {users.map(account => <option key={account.id} value={account.id}>{account.username} (ID: {account.id})</option>)}
          </select>
        </div>
      )}

      <div className="plans-grid">
        {plans.length === 0 && !error && <div className="empty-state">No plans available.</div>}
        {plans.map(p => (
          <div className="plan-card" key={p.id}>
            <div className="plan-name">{p.name}</div>
            <div className="plan-desc">{p.description || 'No description'}</div>
            <div className="plan-price">{fmt.format(p.price)}</div>
            <div className="plan-cycle">
              {p.billingCycle} &middot; {p.durationDays} days
              {!p.active && <span className="badge CANCELLED" style={{ marginLeft: 6 }}>DISABLED</span>}
            </div>
            <div className="toolbar" style={{ marginTop: 12, marginBottom: 0 }}>
              <button className="btn btn-outline btn-sm" onClick={() => setDetailPlan(p)}>View details</button>
              {p.active && <button className="btn btn-success btn-sm" onClick={() => openSubscribe(p)}>Subscribe</button>}
              {canManage && <button className="btn btn-outline btn-sm" onClick={() => startEdit(p)}>Edit</button>}
              {canManage && p.active && <button className="btn btn-danger btn-sm" onClick={() => handleDeactivate(p.id)}>Deactivate</button>}
            </div>
          </div>
        ))}
      </div>

      <PlanDetailModal
        plan={detailPlan}
        onClose={() => setDetailPlan(null)}
        onSubscribe={(plan) => { setDetailPlan(null); openSubscribe(plan) }}
      />
      {payPlan && (
        <PaymentModal
          plan={payPlan.plan}
          userId={payPlan.userId}
          onClose={() => { setPayPlan(null); setSelectedUserId('') }}
          onSuccess={() => { setPayPlan(null); setSelectedUserId(''); alert('Subscription activated.'); load() }}
        />
      )}
    </div>
  )
}
