import { useCallback, useEffect, useMemo, useState } from 'react'
import './App.css'

const API_URL = `${import.meta.env.VITE_API_URL || 'http://localhost:5000/api/services'}`.replace(/\/$/, '')

const READINESS_CHECKS = [
  { key: 'envVarsDocumented', label: 'Environment variables documented', shortLabel: 'Environment variables', detail: 'Required configuration is documented' },
  { key: 'healthEndpointVerified', label: 'Health endpoint verified', shortLabel: 'Health endpoint', detail: 'Health check responds as expected' },
  { key: 'alertsConfigured', label: 'Alerts configured', shortLabel: 'Alerts & monitoring', detail: 'Alerts are configured for this service' },
]

const EMPTY_FORM = {
  serviceName: '',
  environment: 'Staging',
  primaryOwner: '',
  backupOwner: '',
  healthEndpoint: '',
  rollbackCommand: '',
}

async function request(path = '', options = {}) {
  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...options.headers,
    },
  })

  if (!response.ok) {
    let message = `Request failed (${response.status})`
    try {
      const body = await response.json()
      if (body.error) message = body.error
    } catch {
      // Keep the HTTP status message when the server does not return JSON.
    }
    throw new Error(message)
  }

  if (response.status === 204) return null
  return response.json()
}

async function fetchServices() {
  const data = await request()
  if (!Array.isArray(data)) throw new Error('The services API returned an unexpected response.')
  return data
}

function Icon({ name, size = 18 }) {
  const common = {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.8,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    'aria-hidden': true,
  }

  const shapes = {
    grid: <><rect x="3.5" y="3.5" width="7" height="7" rx="1.5" /><rect x="13.5" y="3.5" width="7" height="7" rx="1.5" /><rect x="3.5" y="13.5" width="7" height="7" rx="1.5" /><rect x="13.5" y="13.5" width="7" height="7" rx="1.5" /></>,
    layers: <><path d="m12 3 9 5-9 5-9-5 9-5Z" /><path d="m3 12 9 5 9-5M3 16l9 5 9-5" /></>,
    activity: <><path d="M3 12h4l3-8 4 16 3-8h4" /></>,
    settings: <><circle cx="12" cy="12" r="3" /><path d="m19.4 15 .1.1 1.1.9-1 1.8-1.4-.5a8 8 0 0 1-1.8 1l-.2 1.5h-2.1l-.3-1.5a8 8 0 0 1-1.9-1l-1.4.5-1-1.8 1.2-.9a7 7 0 0 1 0-2l-1.2-.9 1-1.8 1.4.5a8 8 0 0 1 1.9-1l.3-1.5h2.1l.2 1.5a8 8 0 0 1 1.8 1l1.4-.5 1 1.8-1.1.9a7 7 0 0 1 0 2Z" /></>,
    search: <><circle cx="10.8" cy="10.8" r="6.8" /><path d="m16 16 4.5 4.5" /></>,
    plus: <><path d="M12 5v14M5 12h14" /></>,
    chevron: <path d="m9 18 6-6-6-6" />,
    down: <path d="m7 10 5 5 5-5" />,
    check: <path d="m5 12 4 4L19 6" />,
    clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
    server: <><rect x="4" y="4" width="16" height="6" rx="1.5" /><rect x="4" y="14" width="16" height="6" rx="1.5" /><path d="M8 7h.01M8 17h.01M12 7h4M12 17h4" /></>,
    dots: <><circle cx="5" cy="12" r="1" /><circle cx="12" cy="12" r="1" /><circle cx="19" cy="12" r="1" /></>,
    trash: <><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" /></>,
    arrow: <><path d="M7 17 17 7M7 7h10v10" /></>,
    close: <><path d="m18 6-12 12M6 6l12 12" /></>,
    cloud: <><path d="M7 18h10a4 4 0 0 0 .4-8A6 6 0 0 0 6 9a4.5 4.5 0 0 0 1 9Z" /><path d="m9 13 3-3 3 3" /></>,
  }

  return <svg {...common}>{shapes[name] || shapes.grid}</svg>
}

function readinessOf(service) {
  const checks = service.checks || {}
  return READINESS_CHECKS.filter(({ key }) => checks[key] === true).length
}

function formatUpdated(value) {
  if (!value) return 'No recent update'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return 'Recently updated'
  const elapsed = Math.max(0, Date.now() - date.getTime())
  const minutes = Math.floor(elapsed / 60000)
  if (minutes < 1) return 'Updated just now'
  if (minutes < 60) return `Updated ${minutes}m ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `Updated ${hours}h ago`
  return `Updated ${Math.floor(hours / 24)}d ago`
}

function App() {
  const [services, setServices] = useState([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [notice, setNotice] = useState(null)
  const [query, setQuery] = useState('')
  const [environmentFilter, setEnvironmentFilter] = useState('All environments')
  const [statusFilter, setStatusFilter] = useState('All statuses')
  const [isFormOpen, setIsFormOpen] = useState(false)
  const [form, setForm] = useState(EMPTY_FORM)
  const [saving, setSaving] = useState(false)
  const [busyService, setBusyService] = useState('')

  const loadServices = useCallback(async () => {
    setLoading(true)
    setLoadError('')
    try {
      setServices(await fetchServices())
    } catch (error) {
      setLoadError(error.message)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    let active = true
    fetchServices()
      .then((data) => {
        if (active) setServices(data)
      })
      .catch((error) => {
        if (active) setLoadError(error.message)
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    if (!notice) return undefined
    const timer = window.setTimeout(() => setNotice(null), 4200)
    return () => window.clearTimeout(timer)
  }, [notice])

  const visibleServices = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase()
    return services.filter((service) => {
      const matchesQuery = !normalizedQuery || [
        service.serviceName,
        service.primaryOwner,
        service.backupOwner,
        service.healthEndpoint,
      ].some((value) => String(value || '').toLowerCase().includes(normalizedQuery))
      const matchesEnvironment = environmentFilter === 'All environments' || service.environment === environmentFilter
      const matchesStatus = statusFilter === 'All statuses' || service.status === statusFilter
      return matchesQuery && matchesEnvironment && matchesStatus
    })
  }, [services, query, environmentFilter, statusFilter])

  const readyCount = services.filter((service) => service.status === 'Production Ready').length
  const reviewCount = services.length - readyCount
  const averageReadiness = services.length
    ? Math.round(services.reduce((total, service) => total + (Number(service.readinessScore) || 0), 0) / services.length)
    : 0

  function showNotice(message, type = 'success') {
    setNotice({ message, type })
  }

  async function handleCreate(event) {
    event.preventDefault()
    setSaving(true)
    try {
      const created = await request('', {
        method: 'POST',
        body: JSON.stringify({ ...form, checks: {} }),
      })
      setServices((current) => [created, ...current])
      setForm(EMPTY_FORM)
      setIsFormOpen(false)
      showNotice(`${created.serviceName} was added to the registry.`)
    } catch (error) {
      showNotice(error.message, 'error')
    } finally {
      setSaving(false)
    }
  }

  async function handleCheckChange(service, checkKey, checked) {
    setBusyService(service._id)
    try {
      const updated = await request(`/${encodeURIComponent(service._id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ checks: { [checkKey]: checked } }),
      })
      setServices((current) => current.map((item) => item._id === updated._id ? updated : item))
      showNotice(`${service.serviceName} readiness updated.`)
    } catch (error) {
      showNotice(error.message, 'error')
    } finally {
      setBusyService('')
    }
  }

  async function handlePromote(service) {
    if (readinessOf(service) !== READINESS_CHECKS.length) return
    setBusyService(service._id)
    try {
      const updated = await request(`/${encodeURIComponent(service._id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'Production Ready' }),
      })
      setServices((current) => current.map((item) => item._id === updated._id ? updated : item))
      showNotice(`${service.serviceName} is now production ready.`)
    } catch (error) {
      showNotice(error.message, 'error')
    } finally {
      setBusyService('')
    }
  }

  async function handleDelete(service) {
    if (!window.confirm(`Remove ${service.serviceName} from the registry? This cannot be undone.`)) return
    setBusyService(service._id)
    try {
      await request(`/${encodeURIComponent(service._id)}`, { method: 'DELETE' })
      setServices((current) => current.filter((item) => item._id !== service._id))
      showNotice(`${service.serviceName} was removed.`)
    } catch (error) {
      showNotice(error.message, 'error')
    } finally {
      setBusyService('')
    }
  }

  function updateForm(event) {
    const { name, value } = event.target
    setForm((current) => ({ ...current, [name]: value }))
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <a className="brand" href="#" aria-label="ShipCheck home">
          <span className="brand-mark"><Icon name="cloud" size={21} /></span>
          <span className="brand-name">shipcheck<span className="brand-period">.</span></span>
        </a>

        <div className="workspace-switcher">
          <span className="workspace-avatar">A</span>
          <span className="workspace-copy"><strong>Acme workspace</strong><small>Platform team</small></span>
          <Icon name="down" size={15} />
        </div>

        <div className="nav-label">WORKSPACE</div>
        <nav className="main-nav" aria-label="Main navigation">
          <a className="nav-item" href="#overview"><Icon name="grid" /><span>Overview</span></a>
          <a className="nav-item active" href="#registry" aria-current="page"><Icon name="layers" /><span>Service registry</span><span className="nav-count">{services.length}</span></a>
          <a className="nav-item" href="#activity"><Icon name="activity" /><span>Activity</span></a>
        </nav>

        <div className="sidebar-bottom">
          <div className="nav-label">PREFERENCES</div>
          <a className="nav-item" href="#settings"><Icon name="settings" /><span>Settings</span></a>
          <div className="sidebar-divider" />
          <div className="profile">
            <span className="profile-avatar">JD</span>
            <span className="profile-copy"><strong>Jordan Davis</strong><small>Workspace admin</small></span>
            <button type="button" className="icon-button profile-menu" aria-label="Profile options"><Icon name="dots" /></button>
          </div>
        </div>
      </aside>

      <main className="main-content" id="registry">
        <header className="topbar">
          <div className="breadcrumbs"><span>Workspace</span><Icon name="chevron" size={14} /><strong>Service registry</strong></div>
          <div className="topbar-right">
            <span className={`api-status ${loading ? 'connecting' : loadError ? 'disconnected' : ''}`}><i />{loading ? 'Connecting to API' : loadError ? 'API unavailable' : 'API connected'}</span>
            <span className="topbar-divider" />
            <button className="icon-button help-button" type="button" aria-label="Help">?</button>
          </div>
        </header>

        <div className="page-wrap">
          <section className="page-heading">
            <div>
              <div className="eyebrow"><span className="eyebrow-dot" /> RELEASE READINESS</div>
              <h1>Service registry</h1>
              <p className="page-subtitle">A clear view of what’s ready to ship and what needs attention.</p>
            </div>
            <button className="primary-button" type="button" onClick={() => setIsFormOpen(true)}>
              <Icon name="plus" size={17} /> Register service
            </button>
          </section>

          <section className="metrics-grid" aria-label="Registry summary">
            <article className="metric-card">
              <div className="metric-top"><span className="metric-label">Total services</span><span className="metric-icon neutral"><Icon name="server" size={17} /></span></div>
              <div className="metric-value">{services.length}</div>
              <div className="metric-foot"><span className="metric-foot-muted">Across all environments</span></div>
            </article>
            <article className="metric-card">
              <div className="metric-top"><span className="metric-label">Production ready</span><span className="metric-icon green"><Icon name="check" size={17} /></span></div>
              <div className="metric-value">{readyCount}</div>
              <div className="metric-foot"><span className="metric-foot-accent">{services.length ? Math.round((readyCount / services.length) * 100) : 0}%</span><span className="metric-foot-muted">of your registry</span></div>
            </article>
            <article className="metric-card">
              <div className="metric-top"><span className="metric-label">Needs review</span><span className="metric-icon amber"><Icon name="clock" size={17} /></span></div>
              <div className="metric-value">{reviewCount}</div>
              <div className="metric-foot"><span className="metric-foot-muted">Awaiting readiness checks</span></div>
            </article>
            <article className="metric-card readiness-metric">
              <div className="metric-top"><span className="metric-label">Avg. readiness</span><span className="metric-icon violet"><Icon name="activity" size={17} /></span></div>
              <div className="metric-value">{averageReadiness}<span className="metric-unit">%</span></div>
              <div className="metric-progress"><span style={{ width: `${averageReadiness}%` }} /></div>
            </article>
          </section>

          <section className="registry-section">
            <div className="section-heading">
              <div>
                <h2>All services <span className="section-count">{services.length}</span></h2>
                <p>Manage ownership, health checks, and release readiness.</p>
              </div>
              <button className="refresh-button" type="button" onClick={loadServices} disabled={loading}>
                <span className={loading ? 'refresh-icon spinning' : 'refresh-icon'}>↻</span> Refresh
              </button>
            </div>

            <div className="filters-bar">
              <label className="search-field">
                <Icon name="search" size={17} />
                <input type="search" placeholder="Search services, owners..." value={query} onChange={(event) => setQuery(event.target.value)} aria-label="Search services and owners" />
                {query && <button type="button" className="clear-search" onClick={() => setQuery('')} aria-label="Clear search"><Icon name="close" size={14} /></button>}
              </label>
              <label className="select-wrap">
                <span className="sr-only">Filter by environment</span>
                <select value={environmentFilter} onChange={(event) => setEnvironmentFilter(event.target.value)}>
                  <option>All environments</option><option>Staging</option><option>Production</option>
                </select>
                <Icon name="down" size={14} />
              </label>
              <label className="select-wrap">
                <span className="sr-only">Filter by readiness status</span>
                <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
                  <option>All statuses</option><option>Production Ready</option><option>Needs Review</option>
                </select>
                <Icon name="down" size={14} />
              </label>
            </div>

            {loadError && (
              <div className="error-banner" role="alert">
                <span><strong>Couldn’t load services.</strong> {loadError}</span>
                <button type="button" onClick={loadServices}>Try again</button>
              </div>
            )}

            <div className="service-list">
              <div className="list-header">
                <span>SERVICE</span><span>ENVIRONMENT</span><span>READINESS</span><span>STATUS</span><span>LAST UPDATED</span><span aria-label="Actions" />
              </div>
              {loading && services.length === 0 ? (
                <div className="list-state"><span className="loader" /> Loading your services...</div>
              ) : visibleServices.length === 0 ? (
                <div className="empty-state">
                  <span className="empty-icon"><Icon name={query || environmentFilter !== 'All environments' || statusFilter !== 'All statuses' ? 'search' : 'layers'} size={22} /></span>
                  <strong>{services.length ? 'No matching services' : 'Your registry is ready'}</strong>
                  <span>{services.length ? 'Try adjusting your search or filters.' : 'Register your first service to start tracking release readiness.'}</span>
                  {services.length === 0 && !loadError && <button className="text-button" type="button" onClick={() => setIsFormOpen(true)}><Icon name="plus" size={15} /> Register a service</button>}
                  {services.length > 0 && <button className="text-button" type="button" onClick={() => { setQuery(''); setEnvironmentFilter('All environments'); setStatusFilter('All statuses') }}>Clear filters</button>}
                </div>
              ) : visibleServices.map((service) => {
                const passedChecks = readinessOf(service)
                const progress = Math.round((passedChecks / READINESS_CHECKS.length) * 100)
                const isReady = service.status === 'Production Ready'
                const isBusy = busyService === service._id
                return (
                  <article className="service-row" key={service._id}>
                    <div className="service-main">
                      <span className={`service-monogram monogram-${(service.serviceName || 's').charCodeAt(0) % 5}`}>{(service.serviceName || '?').slice(0, 1).toUpperCase()}</span>
                      <span className="service-name-wrap">
                        <strong className="service-name">{service.serviceName}</strong>
                        <span className="service-owner">{service.primaryOwner || 'No owner assigned'}{service.backupOwner ? ` · backup ${service.backupOwner}` : ''}</span>
                      </span>
                    </div>
                    <div className="service-environment"><span className={`environment-dot ${(service.environment || 'staging').toLowerCase()}`} />{service.environment || 'Staging'}</div>
                    <div className="service-readiness">
                      <div className="readiness-line"><span>{service.readinessScore ?? progress}%</span><span className="readiness-caption">{passedChecks}/3 checks</span></div>
                      <div className="row-progress"><span className={progress === 100 ? 'complete' : ''} style={{ width: `${progress}%` }} /></div>
                    </div>
                    <div><span className={`status-pill ${isReady ? 'ready' : 'review'}`}><i />{service.status || 'Needs Review'}</span></div>
                    <div className="updated-time">{formatUpdated(service.updatedAt || service.createdAt)}</div>
                    <div className="row-actions">
                      <button type="button" className="icon-button row-menu" aria-label={`Readiness checks for ${service.serviceName}`} title="Readiness checks" onClick={() => document.getElementById(`checks-${service._id}`)?.showModal()}><Icon name="dots" /></button>
                      <button type="button" className="icon-button delete-action" aria-label={`Delete ${service.serviceName}`} title="Delete service" onClick={() => handleDelete(service)} disabled={isBusy}><Icon name="trash" size={16} /></button>
                      <dialog className="checks-dialog" id={`checks-${service._id}`} onClick={(event) => { if (event.target === event.currentTarget) event.currentTarget.close() }}>
                        <div className="dialog-heading"><div><span className="dialog-kicker">RELEASE CHECKLIST</span><h3>{service.serviceName}</h3></div><button type="button" className="icon-button" aria-label="Close checklist" onClick={(event) => event.currentTarget.closest('dialog').close()}><Icon name="close" /></button></div>
                        <p className="dialog-description">Complete all checks to unlock production promotion.</p>
                        <div className="check-list">
                          {READINESS_CHECKS.map(({ key, shortLabel, detail }) => (
                            <label className="check-item" key={key}>
                              <input type="checkbox" checked={service.checks?.[key] === true} onChange={(event) => handleCheckChange(service, key, event.target.checked)} disabled={isBusy} />
                              <span className="custom-check"><Icon name="check" size={13} /></span>
                              <span className="check-copy"><strong>{shortLabel}</strong><small>{detail}</small></span>
                            </label>
                          ))}
                        </div>
                        {service.healthEndpoint && <div className="endpoint-line"><span>HEALTH ENDPOINT</span><code>{service.healthEndpoint}</code></div>}
                        {isReady ? (
                          <div className="promoted-note"><Icon name="check" size={16} /> This service is production ready.</div>
                        ) : (
                          <button type="button" className="primary-button promote-button" disabled={passedChecks !== 3 || isBusy} onClick={() => handlePromote(service)}>
                            <Icon name="arrow" size={16} /> Promote to production
                          </button>
                        )}
                      </dialog>
                    </div>
                  </article>
                )
              })}
            </div>
            <div className="list-footer">
              <span>Showing <strong>{visibleServices.length}</strong> of <strong>{services.length}</strong> services</span>
              <span className="footer-note"><span className="footer-live-dot" /> Live registry</span>
            </div>
          </section>

          <footer className="page-footer"><span>ShipCheck <span className="footer-version">v1.0</span></span><span>Built for confident releases <span className="footer-heart">✳</span></span></footer>
        </div>
      </main>

      {isFormOpen && (
        <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !saving) setIsFormOpen(false) }}>
          <section className="create-modal" role="dialog" aria-modal="true" aria-labelledby="create-title">
            <div className="dialog-heading"><div><span className="dialog-kicker">SERVICE REGISTRY</span><h3 id="create-title">Register a service</h3></div><button type="button" className="icon-button" aria-label="Close form" onClick={() => setIsFormOpen(false)} disabled={saving}><Icon name="close" /></button></div>
            <p className="dialog-description">Add a service to track ownership and release readiness.</p>
            <form onSubmit={handleCreate} className="service-form">
              <label className="form-field"><span>Service name <i>*</i></span><input name="serviceName" value={form.serviceName} onChange={updateForm} placeholder="e.g. payments-api" required maxLength={100} /></label>
              <label className="form-field"><span>Environment</span><select name="environment" value={form.environment} onChange={updateForm}><option>Staging</option><option>Production</option></select></label>
              <div className="form-two-col">
                <label className="form-field"><span>Primary owner <i>*</i></span><input name="primaryOwner" value={form.primaryOwner} onChange={updateForm} placeholder="e.g. Platform team" required maxLength={100} /></label>
                <label className="form-field"><span>Backup owner</span><input name="backupOwner" value={form.backupOwner} onChange={updateForm} placeholder="Optional" maxLength={100} /></label>
              </div>
              <label className="form-field"><span>Health endpoint <i>*</i></span><input name="healthEndpoint" type="url" value={form.healthEndpoint} onChange={updateForm} placeholder="https://api.example.com/health" required maxLength={500} /></label>
              <label className="form-field"><span>Rollback command</span><input name="rollbackCommand" value={form.rollbackCommand} onChange={updateForm} placeholder="Optional rollback instructions" maxLength={500} /></label>
              <div className="form-actions"><button type="button" className="secondary-button" onClick={() => setIsFormOpen(false)} disabled={saving}>Cancel</button><button type="submit" className="primary-button" disabled={saving}>{saving ? <><span className="button-spinner" /> Adding service...</> : <><Icon name="plus" size={16} /> Add service</>}</button></div>
            </form>
          </section>
        </div>
      )}

      {notice && <div className={`toast ${notice.type}`} role={notice.type === 'error' ? 'alert' : 'status'}><span className="toast-indicator">{notice.type === 'error' ? '!' : <Icon name="check" size={15} />}</span><span>{notice.message}</span><button className="toast-close" type="button" aria-label="Dismiss notification" onClick={() => setNotice(null)}><Icon name="close" size={15} /></button></div>}
    </div>
  )
}

export default App
