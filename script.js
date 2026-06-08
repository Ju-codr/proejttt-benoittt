/* ══════════════════════════════════════════
   ENENSYS Sales Intelligence — script.js v3
   ══════════════════════════════════════════ */

const SUPABASE_URL  = 'https://uflolyqkumtmvdhlkksx.supabase.co'
const SUPABASE_ANON = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InVmbG9seXFrdW10bXZkaGxra3N4Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODA4OTk0MzAsImV4cCI6MjA5NjQ3NTQzMH0.pXBQa3pd5Ek5ciwazGdwYZLDUm_HWNoZpgPh_ad1yjc'
const ANTHROPIC_KEY = '' // Add your key here: 'sk-ant-...'

const sb = supabase.createClient(SUPABASE_URL, SUPABASE_ANON)

let currentUser    = null
let currentProfile = null
let allProspects   = []
let allCompanies   = []
let allOpps        = []
let currentProspectId = null

// ── INIT ──────────────────────────────────
sb.auth.onAuthStateChange(async (event, session) => {
  if (session?.user) {
    currentUser = session.user
    await loadProfile()
    showApp()
    loadAll()
  } else {
    currentUser = null
    document.getElementById('auth-screen').style.display = 'flex'
    document.getElementById('app').style.display = 'none'
  }
})

async function loadProfile() {
  const { data } = await sb.from('profiles').select('*').eq('id', currentUser.id).single()
  currentProfile = data
  const name = data?.full_name || currentUser.email
  const first = name.split(' ')[0]
  document.getElementById('sidebar-username').textContent = first
  document.getElementById('dash-username').textContent    = first
}

// ── AUTH ──────────────────────────────────
function switchAuthTab(tab) {
  document.querySelectorAll('.auth-tab').forEach((t,i) => t.classList.toggle('active', (i===0&&tab==='login')||(i===1&&tab==='register')))
  document.getElementById('tab-login').style.display    = tab==='login'    ? 'block' : 'none'
  document.getElementById('tab-register').style.display = tab==='register' ? 'block' : 'none'
  document.getElementById('auth-error').style.display   = 'none'
  document.getElementById('auth-success').style.display = 'none'
}

async function login() {
  const email    = document.getElementById('login-email').value.trim()
  const password = document.getElementById('login-password').value
  const errEl    = document.getElementById('auth-error')
  const btn      = document.getElementById('btn-login')
  errEl.style.display = 'none'
  btn.disabled = true; btn.textContent = 'Signing in...'
  const { error } = await sb.auth.signInWithPassword({ email, password })
  btn.disabled = false; btn.textContent = 'Sign In'
  if (error) { errEl.textContent = 'Invalid email or password'; errEl.style.display = 'block' }
}

async function register() {
  const name     = document.getElementById('reg-name').value.trim()
  const email    = document.getElementById('reg-email').value.trim()
  const password = document.getElementById('reg-password').value
  const errEl    = document.getElementById('auth-error')
  const sucEl    = document.getElementById('auth-success')
  const btn      = document.getElementById('btn-register')
  errEl.style.display = 'none'; sucEl.style.display = 'none'
  if (!name || !email || password.length < 8) {
    errEl.textContent = 'Please fill all fields (min. 8 character password)'; errEl.style.display = 'block'; return
  }
  btn.disabled = true; btn.textContent = 'Creating...'
  const { error } = await sb.auth.signUp({ email, password, options: { data: { full_name: name } } })
  btn.disabled = false; btn.textContent = 'Create Account'
  if (error) { errEl.textContent = error.message; errEl.style.display = 'block' }
  else { sucEl.textContent = 'Account created! Check your email to confirm.'; sucEl.style.display = 'block' }
}

async function logout() {
  await sb.auth.signOut()
  location.reload()
}

function showApp() {
  document.getElementById('auth-screen').style.display = 'none'
  document.getElementById('app').style.display = 'block'
}

document.getElementById('login-password').addEventListener('keydown', e => { if(e.key==='Enter') login() })

// ── LOAD ALL ──────────────────────────────
async function loadAll() {
  await Promise.all([loadProspects(), loadCompanies(), loadOpportunities()])
  renderDashboard()
}

async function loadProspects() {
  const { data } = await sb.from('prospects')
    .select('*, companies(name, country, sector)')
    .order('created_at', { ascending: false })
  allProspects = data || []
  renderProspectsList()
}

async function loadCompanies() {
  const { data } = await sb.from('companies').select('*').order('name')
  allCompanies = data || []
  renderCompaniesList()
  populateCompanySelects()
}

async function loadOpportunities() {
  const { data } = await sb.from('opportunities')
    .select('*, companies(name), prospects(first_name, last_name)')
    .order('created_at', { ascending: false })
  allOpps = data || []
  renderPipeline()
}

// ── NAVIGATION ────────────────────────────
function showPage(page) {
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'))
  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'))
  document.getElementById('page-' + page).classList.add('active')
  const nav = document.getElementById('nav-' + page)
  if (nav) nav.classList.add('active')
  if (page === 'prospects')     renderProspectsList()
  if (page === 'companies')     renderCompaniesList()
  if (page === 'opportunities') renderPipeline()
  if (page === 'profile')       renderProfile()
  if (page === 'dashboard')     renderDashboard()
}

// ── DASHBOARD ─────────────────────────────
function renderDashboard() {
  document.getElementById('stat-prospects').textContent = allProspects.length
  document.getElementById('stat-companies').textContent = allCompanies.length
  const activeOpps = allOpps.filter(o => !['closed_won','closed_lost'].includes(o.stage))
  document.getElementById('stat-opps').textContent = activeOpps.length
  const pipeline = activeOpps.reduce((s,o) => s + (parseFloat(o.amount)||0), 0)
  document.getElementById('stat-pipeline').textContent = formatAmount(pipeline)

  document.getElementById('dash-prospects').innerHTML = allProspects.slice(0,5).map(p => `
    <div class="list-item" onclick="openProspectDetail('${p.id}')">
      <div class="list-avatar">${initials(p.first_name+' '+p.last_name)}</div>
      <div class="list-info">
        <div class="list-name">${p.first_name} ${p.last_name}</div>
        <div class="list-sub">${p.role||''} ${p.companies?.name ? '· '+p.companies.name : ''}</div>
      </div>
      ${statusBadge(p.status)}
    </div>`).join('') || '<div class="empty-sm">No prospects yet</div>'

  document.getElementById('dash-opps').innerHTML = activeOpps.slice(0,5).map(o => `
    <div class="list-item">
      <div class="list-avatar opp-avatar">€</div>
      <div class="list-info">
        <div class="list-name">${o.name}</div>
        <div class="list-sub">${o.companies?.name||''} · ${formatAmount(o.amount)} €</div>
      </div>
      ${stageBadge(o.stage)}
    </div>`).join('') || '<div class="empty-sm">No opportunities yet</div>'
}

// ── PROSPECTS LIST ────────────────────────
function renderProspectsList() {
  const search   = (document.getElementById('filter-prospects')?.value || '').toLowerCase()
  const vertical = document.getElementById('filter-vertical')?.value || ''
  const status   = document.getElementById('filter-status')?.value || ''

  const filtered = allProspects.filter(p => {
    const name = (p.first_name+' '+p.last_name+' '+(p.companies?.name||'')).toLowerCase()
    return (!search || name.includes(search)) &&
           (!vertical || p.vertical === vertical) &&
           (!status   || p.status   === status)
  })

  const n = filtered.length
  document.getElementById('prospects-count').textContent = n + ' prospect' + (n!==1?'s':'')
  document.getElementById('prospects-list').innerHTML = n ? `
    <table class="data-table">
      <thead><tr>
        <th>Name</th><th>Company</th><th>Vertical</th><th>Country</th><th>Status</th><th>AI Report</th>
      </tr></thead>
      <tbody>${filtered.map(p => `
        <tr onclick="openProspectDetail('${p.id}')" style="cursor:pointer">
          <td><div style="display:flex;align-items:center;gap:8px">
            <div class="list-avatar sm">${initials(p.first_name+' '+p.last_name)}</div>
            <div><div style="font-weight:600">${p.first_name} ${p.last_name}</div><div style="font-size:0.75rem;color:#666">${p.role||''}</div></div>
          </div></td>
          <td>${p.companies?.name||'—'}</td>
          <td>${p.vertical ? `<span class="badge badge-vertical">${p.vertical}</span>` : '—'}</td>
          <td>${p.country||p.companies?.country||'—'}</td>
          <td>${statusBadge(p.status)}</td>
          <td>${p.report_score!=='unanalyzed' ? '<span class="badge badge-high">✦ Ready</span>' : '<span class="badge badge-unanalyzed">—</span>'}</td>
        </tr>`).join('')}
      </tbody>
    </table>` : '<div class="empty"><div class="empty-icon">◉</div><div class="empty-title">No prospects found</div></div>'
}

function filterProspects() { renderProspectsList() }

// ── COMPANIES ─────────────────────────────
function renderCompaniesList() {
  const n = allCompanies.length
  document.getElementById('companies-count').textContent = n + ' compan' + (n===1?'y':'ies')
  document.getElementById('companies-list').innerHTML = n ? `
    <table class="data-table">
      <thead><tr><th>Company</th><th>Country</th><th>Region</th><th>Sector</th><th>Size</th></tr></thead>
      <tbody>${allCompanies.map(c => `
        <tr>
          <td><strong>${c.name}</strong>${c.website?` <a href="${c.website}" target="_blank" style="color:var(--green);font-size:0.75rem">↗</a>`:''}</td>
          <td>${c.country||'—'}</td>
          <td>${c.region||'—'}</td>
          <td>${c.sector||'—'}</td>
          <td>${c.size||'—'}</td>
        </tr>`).join('')}
      </tbody>
    </table>` : '<div class="empty"><div class="empty-icon">🏢</div><div class="empty-title">No companies yet</div></div>'
}

// ── PIPELINE ──────────────────────────────
const STAGES = [
  { id:'prospecting',  label:'Prospecting' },
  { id:'qualification',label:'Qualification' },
  { id:'demo',         label:'Demo' },
  { id:'proposal',     label:'Proposal' },
  { id:'negotiation',  label:'Negotiation' },
  { id:'closed_won',   label:'✅ Won' },
  { id:'closed_lost',  label:'❌ Lost' },
]

function renderPipeline() {
  const active = allOpps.filter(o => !['closed_won','closed_lost'].includes(o.stage))
  const total  = active.reduce((s,o) => s+(parseFloat(o.amount)||0), 0)
  const n = active.length
  document.getElementById('opps-count').textContent = n + ' opportunit' + (n===1?'y':'ies') + ' · Pipeline: ' + formatAmount(total) + ' €'
  document.getElementById('pipeline-board').innerHTML = `
    <div class="pipeline">
      ${STAGES.map(stage => {
        const opps = allOpps.filter(o => o.stage === stage.id)
        const stageTotal = opps.reduce((s,o)=>s+(parseFloat(o.amount)||0),0)
        return `<div class="pipeline-col">
          <div class="pipeline-col-header">
            <span>${stage.label}</span>
            <span class="pipeline-count">${opps.length} · ${formatAmount(stageTotal)}€</span>
          </div>
          ${opps.map(o => `
            <div class="pipeline-card">
              <div class="pipeline-card-name">${o.name}</div>
              <div class="pipeline-card-company">${o.companies?.name||''}</div>
              <div class="pipeline-card-amount">${formatAmount(o.amount)} €</div>
              ${o.expected_close ? `<div class="pipeline-card-date">📅 ${new Date(o.expected_close).toLocaleDateString('en-GB')}</div>` : ''}
            </div>`).join('')}
        </div>`
      }).join('')}
    </div>`
}

// ── PROSPECT DETAIL ───────────────────────
async function openProspectDetail(id) {
  currentProspectId = id
  const { data: p } = await sb.from('prospects').select('*, companies(*)').eq('id', id).single()
  const { data: acts } = await sb.from('activities').select('*').eq('prospect_id', id).order('occurred_at', { ascending: false })

  document.getElementById('prospect-detail-content').innerHTML = `
    <div class="detail-header">
      <div class="detail-top">
        <div class="detail-left">
          <div class="detail-avatar">${initials(p.first_name+' '+p.last_name)}</div>
          <div>
            <div class="detail-name">${p.first_name} ${p.last_name}</div>
            <div class="detail-role">${[p.role, p.companies?.name, p.country].filter(Boolean).join(' · ')}</div>
            <div class="detail-meta">${statusBadge(p.status)} ${p.vertical?`<span class="badge badge-vertical">${p.vertical}</span>`:''}</div>
          </div>
        </div>
        <div class="detail-actions">
          ${p.report ? `<button class="btn btn-sm btn-ghost" onclick="exportReport()">↓ Export</button>` : ''}
          <button class="btn btn-sm btn-danger-ghost" onclick="deleteProspect('${p.id}')">✕ Delete</button>
          <button class="btn btn-sm btn-primary" id="btn-gen-report" onclick="generateReport('${p.id}')">
            ${p.report ? '↺ Regenerate' : '✦ AI Report'}
          </button>
        </div>
      </div>
      <div id="gen-progress" style="display:none">
        <div class="loading-text" id="gen-step">● Analysing...</div>
        <div class="progress-bar"><div class="progress-fill" id="gen-fill" style="width:5%"></div></div>
      </div>
      <div id="gen-error" class="alert alert-error" style="display:none;margin-top:12px"></div>
    </div>

    <div class="detail-grid">
      <div>
        <div class="report-card">
          <div class="report-card-title">📋 Information</div>
          <div class="info-grid">
            <div class="info-item"><span class="info-label">Email</span><span>${p.email||'—'}</span></div>
            <div class="info-item"><span class="info-label">Source</span><span>${p.source||'—'}</span></div>
            <div class="info-item"><span class="info-label">Country</span><span>${p.country||'—'}</span></div>
            <div class="info-item"><span class="info-label">Sector</span><span>${p.companies?.sector||'—'}</span></div>
            ${p.linkedin_url?`<div class="info-item" style="grid-column:1/-1"><span class="info-label">LinkedIn</span><a href="${p.linkedin_url}" target="_blank" style="color:var(--green)">${p.linkedin_url}</a></div>`:''}
            ${p.notes?`<div class="info-item" style="grid-column:1/-1"><span class="info-label">Notes</span><span>${p.notes}</span></div>`:''}
          </div>
        </div>

        <div class="report-card">
          <div class="report-card-title" style="justify-content:space-between">
            📅 Activity Log
            <button class="btn btn-sm btn-primary" style="font-size:0.72rem;padding:4px 10px" onclick="openActivityModal('${p.id}')">+ Log</button>
          </div>
          <div id="activities-list">
            ${(acts||[]).length ? (acts||[]).map(a => `
              <div class="activity-item">
                <div class="activity-type">${activityIcon(a.type)}</div>
                <div class="activity-content">
                  <div class="activity-subject">${a.subject}</div>
                  ${a.body?`<div class="activity-body">${a.body}</div>`:''}
                  ${a.next_step?`<div class="activity-next">→ ${a.next_step}</div>`:''}
                  <div class="activity-meta">${new Date(a.occurred_at).toLocaleDateString('en-GB')} ${a.outcome?'· '+outcomeLabel(a.outcome):''}</div>
                </div>
              </div>`).join('') : '<div class="empty-sm">No activities logged yet</div>'}
          </div>
        </div>
      </div>

      <div>
        ${p.report ? renderReportHTML(p.report) : `
          <div class="report-card">
            <div class="empty" style="padding:40px 20px">
              <div class="empty-icon">✦</div>
              <div class="empty-title">No report generated</div>
              <div class="empty-desc">Click "AI Report" to generate a MEDDIC + SPIN brief with live web research.</div>
              <button class="btn btn-primary" onclick="generateReport('${p.id}')">✦ Generate Now</button>
            </div>
          </div>`}
      </div>
    </div>`

  showPage('prospect-detail')
  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'))
  document.getElementById('nav-prospects').classList.add('active')
}

function renderReportHTML(r) {
  const meddicItems = [
    {key:'metrics',          l:'M', label:'Metrics',           desc:'Key business KPIs',     bg:'#e8f5d0', c:'#5a8a1a'},
    {key:'economic_buyer',   l:'E', label:'Economic Buyer',    desc:'Budget decision-maker', bg:'#1a1a1a', c:'#8dc63f'},
    {key:'decision_criteria',l:'D', label:'Decision Criteria', desc:'Evaluation criteria',   bg:'#f0f0f0', c:'#444'},
    {key:'decision_process', l:'D', label:'Decision Process',  desc:'How they decide',       bg:'#f5f5f5', c:'#555'},
    {key:'identify_pain',    l:'I', label:'Identify Pain',     desc:'Key pain points',       bg:'#fee2e2', c:'#dc2626'},
    {key:'champion',         l:'C', label:'Champion',          desc:'Internal champion',     bg:'#e8f5d0', c:'#5a8a1a'},
  ]
  return `
    <div class="tabs">
      <button class="tab-btn active" onclick="switchTab('overview')">Overview</button>
      <button class="tab-btn" onclick="switchTab('meddic')">MEDDIC</button>
      <button class="tab-btn" onclick="switchTab('spin')">SPIN</button>
      <button class="tab-btn" onclick="switchTab('brief')">Brief</button>
    </div>
    <div class="tab-content active" id="tab-overview">
      <div class="report-card">
        <div class="report-card-title">🏢 Company Overview</div>
        <p class="report-summary">${r.company_summary||''}</p>
        <div class="metrics-grid">
          ${Object.entries(r.key_metrics||{}).filter(([,v])=>v).map(([k,v])=>`
            <div class="metric-item">
              <div class="metric-label">${{employees:'Employees',revenue:'Est. Revenue',growth:'Growth',market_position:'Market Position'}[k]||k}</div>
              <div class="metric-value">${v}</div>
            </div>`).join('')}
        </div>
      </div>
      <div class="report-card">
        <div class="report-card-title">📰 Recent News</div>
        ${(r.recent_news||[]).map(n=>`
          <div class="news-item">
            <div class="news-title">${n.title}</div>
            <div class="news-date">${n.date}</div>
            <div class="news-impact">${n.impact}</div>
          </div>`).join('')}
      </div>
    </div>
    <div class="tab-content" id="tab-meddic">
      <div class="report-card">
        <div class="report-card-title">🎯 MEDDIC Framework</div>
        ${meddicItems.map(item=>`
          <div class="meddic-item">
            <div class="meddic-letter" style="background:${item.bg};color:${item.c}">${item.l}</div>
            <div>
              <div class="meddic-key">${item.label} <span class="meddic-desc-label">— ${item.desc}</span></div>
              <div class="meddic-text">${(r.meddic||{})[item.key]||''}</div>
            </div>
          </div>`).join('')}
      </div>
    </div>
    <div class="tab-content" id="tab-spin">
      ${[
        {key:'situation',  label:'Situation',  desc:'Understand current context', border:'#8dc63f'},
        {key:'problem',    label:'Problem',    desc:'Identify key problems',      border:'#f59e0b'},
        {key:'implication',label:'Implication',desc:'Amplify consequences',       border:'#ef4444'},
        {key:'need_payoff',label:'Need-Payoff',desc:'Project solution value',     border:'#1a1a1a'},
      ].map(s=>`
        <div class="spin-item" style="border-left-color:${s.border}">
          <div class="spin-title">${s.label}</div>
          <div class="spin-desc">${s.desc}</div>
          ${((r.spin||{})[s.key]||[]).map((q,i)=>`
            <div class="spin-q"><span class="q-num">Q${i+1}</span>${q}</div>`).join('')}
        </div>`).join('')}
    </div>
    <div class="tab-content" id="tab-brief">
      <div class="report-card">
        <div class="report-card-title">⭐ Key Talking Points</div>
        ${(r.talking_points||[]).map((t,i)=>`
          <div class="talking-point"><div class="tp-num">${i+1}</div><div class="tp-text">${t}</div></div>`).join('')}
      </div>
      <div class="report-card">
        <div class="report-card-title">⚠ Watch Out</div>
        ${(r.risks||[]).map(x=>`<div class="risk-item"><span class="risk-dot">▲</span>${x}</div>`).join('')}
      </div>
    </div>`
}

// ── GENERATE REPORT ───────────────────────
async function generateReport(id) {
  const btn = document.getElementById('btn-gen-report')
  if (!btn) return
  btn.disabled = true; btn.textContent = '⏳ Analysing...'
  document.getElementById('gen-progress').style.display = 'block'
  document.getElementById('gen-error').style.display = 'none'

  const { data: p } = await sb.from('prospects').select('*, companies(name,sector,country)').eq('id', id).single()

  const steps = [
    `Researching ${p.companies?.name||p.first_name}...`,
    'Scanning recent news...',
    'Identifying business challenges...',
    'Building MEDDIC framework...',
    'Generating SPIN questions...',
    'Finalising report...',
  ]
  let si = 0
  const tick = () => {
    document.getElementById('gen-step').textContent   = '● ' + steps[Math.min(si, steps.length-1)]
    document.getElementById('gen-fill').style.width   = Math.round((si+1)/steps.length*88)+'%'
    si++
  }
  tick()
  const iv = setInterval(tick, 1600)

  try {
    const report = ANTHROPIC_KEY ? await callAnthropic(p) : await buildDemoReport(p)
    const { error } = await sb.from('prospects').update({ report, report_score: report.score||'medium' }).eq('id', id)
    if (error) throw new Error(error.message)
    clearInterval(iv)
    await loadProspects()
    await openProspectDetail(id)
  } catch(e) {
    clearInterval(iv)
    document.getElementById('gen-progress').style.display = 'none'
    document.getElementById('gen-error').textContent = 'Error: ' + e.message
    document.getElementById('gen-error').style.display = 'block'
    btn.disabled = false; btn.textContent = '✦ Retry'
  }
}

async function callAnthropic(p) {
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'Content-Type':'application/json', 'x-api-key':ANTHROPIC_KEY, 'anthropic-version':'2023-06-01', 'anthropic-beta':'web-search-2025-03-05' },
    body: JSON.stringify({
      model: 'claude-sonnet-4-20250514',
      max_tokens: 2000,
      tools: [{ type:'web_search_20250305', name:'web_search' }],
      messages: [{ role:'user', content:`You are a B2B sales expert at ENENSYS. Analyse this prospect and generate a sales intelligence report.
Prospect: ${p.first_name} ${p.last_name}, ${p.role} at ${p.companies?.name} (${p.companies?.sector}, ${p.companies?.country})
ENENSYS Vertical: ${p.vertical}
Search for information about ${p.companies?.name} then reply ONLY with valid JSON (no markdown, no backticks):
{"generated_at":"${new Date().toISOString()}","company_summary":"...","key_metrics":{"employees":"","revenue":"","growth":"","market_position":""},"recent_news":[{"title":"","date":"","impact":""}],"meddic":{"metrics":"","economic_buyer":"","decision_criteria":"","decision_process":"","identify_pain":"","champion":""},"spin":{"situation":["","",""],"problem":["","",""],"implication":["","",""],"need_payoff":["","",""]},"talking_points":["","",""],"risks":["",""],"score":"high"}` }]
    })
  })
  const d = await res.json()
  let t = ''; for (const b of d.content||[]) if (b.type==='text') t+=b.text
  const c = t.replace(/```json|```/g,'').trim()
  try { return JSON.parse(c) } catch { return JSON.parse(c.match(/\{[\s\S]*\}/)[0]) }
}

async function buildDemoReport(p) {
  await new Promise(r => setTimeout(r, 3000))
  const company  = p.companies?.name || p.first_name
  const vertical = p.vertical || 'this vertical'
  return {
    generated_at: new Date().toISOString(),
    company_summary: `${company} operates in the ${p.companies?.sector||'undisclosed'} sector (${p.companies?.country||''}). This is a demo report — add your ANTHROPIC_KEY in script.js to get real AI-powered analysis with live web search.`,
    key_metrics: { employees:'Demo mode', revenue:'Demo mode', growth:'Demo mode', market_position:'Demo mode' },
    recent_news: [{ title:'⚠ Demo mode active', date: new Date().toLocaleDateString('en-GB'), impact:`Add ANTHROPIC_KEY to get real-time analysis of ${company}.` }],
    meddic: {
      metrics:          `Critical KPIs for ${vertical}: network availability, coverage, QoS, bandwidth optimisation. (Demo)`,
      economic_buyer:   `${p.role||'Executive'} or CTO/CIO. Validate who controls capex budget. (Demo)`,
      decision_criteria:`Technical reliability, standards compliance (eMBMS, DVB...), support quality, TCO. (Demo)`,
      decision_process: `RFI → POC → RFP → decision. Typical cycle 6-18 months for critical projects. (Demo)`,
      identify_pain:    `TETRA to 4G/5G migration, bandwidth optimisation, network security & resilience. (Demo)`,
      champion:         `Network engineer or project manager — identify and engage early. (Demo)`,
    },
    spin: {
      situation:   [`How do you currently manage your ${vertical} infrastructure?`, `What equipment/solutions are you using today?`, `What are your network plans for the next 12-24 months?`],
      problem:     [`What capacity or coverage constraints are you facing?`, `Do you experience reliability or latency issues on your current network?`, `How do you handle peak traffic or emergency situations?`],
      implication: [`What is the operational impact of a network outage for you?`, `What does it cost if your capacity is insufficient?`, `What regulatory or compliance risks are you managing?`],
      need_payoff: [`If you could double your capacity at no extra cost, what would change?`, `What value does a certified, interoperable solution represent for you?`, `How would a successful migration impact your market position?`],
    },
    talking_points: [
      `Reference ENENSYS deployments in ${p.companies?.country||'the region'} for ${vertical}`,
      `Demonstrate technical superiority of eMBMS/5G Broadcast vs legacy solutions`,
      `Offer a lab trial or POC to validate the solution with minimal risk`,
    ],
    risks: [
      `Long decision cycle — maintain regular champion engagement`,
      `Competition (Qualcomm, Ericsson) — differentiate on broadcast expertise and support`,
    ],
    score: 'medium',
  }
}

// ── CRUD ──────────────────────────────────
async function createProspect() {
  const fn = document.getElementById('p-firstname').value.trim()
  const ln = document.getElementById('p-lastname').value.trim()
  if (!fn || !ln) { alert('First name and last name are required'); return }
  const btn = document.getElementById('btn-create-prospect')
  btn.disabled = true; btn.textContent = 'Creating...'
  const { data, error } = await sb.from('prospects').insert({
    first_name:   fn,
    last_name:    ln,
    role:         document.getElementById('p-role').value,
    email:        document.getElementById('p-email').value,
    company_id:   document.getElementById('p-company').value || null,
    country:      document.getElementById('p-country').value,
    vertical:     document.getElementById('p-vertical').value,
    source:       document.getElementById('p-source').value,
    linkedin_url: document.getElementById('p-linkedin').value || null,
    notes:        document.getElementById('p-notes').value,
    owner_id:     currentUser.id,
    status:       'new',
  }).select().single()
  btn.disabled = false; btn.textContent = '+ Create'
  if (error) { alert('Error: ' + error.message); return }
  closeModal('prospect')
  await loadProspects()
  openProspectDetail(data.id)
}

async function createCompany() {
  const name = document.getElementById('c-name').value.trim()
  if (!name) { alert('Company name is required'); return }
  const btn = document.getElementById('btn-create-company')
  btn.disabled = true; btn.textContent = 'Creating...'
  const { error } = await sb.from('companies').insert({
    name,
    country:  document.getElementById('c-country').value,
    region:   document.getElementById('c-region').value,
    sector:   document.getElementById('c-sector').value,
    size:     document.getElementById('c-size').value,
    website:  document.getElementById('c-website').value,
    notes:    document.getElementById('c-notes').value,
    owner_id: currentUser.id,
  })
  btn.disabled = false; btn.textContent = '+ Create'
  if (error) { alert('Error: ' + error.message); return }
  closeModal('company')
  await loadCompanies()
}

async function createOpportunity() {
  const name = document.getElementById('o-name').value.trim()
  if (!name) { alert('Opportunity name is required'); return }
  const btn = document.getElementById('btn-create-opp')
  btn.disabled = true; btn.textContent = 'Creating...'
  const { error } = await sb.from('opportunities').insert({
    name,
    company_id:     document.getElementById('o-company').value || null,
    prospect_id:    document.getElementById('o-prospect').value || null,
    vertical:       document.getElementById('o-vertical').value,
    stage:          document.getElementById('o-stage').value,
    amount:         parseFloat(document.getElementById('o-amount').value) || 0,
    expected_close: document.getElementById('o-close').value || null,
    notes:          document.getElementById('o-notes').value,
    owner_id:       currentUser.id,
    currency:       'EUR',
  })
  btn.disabled = false; btn.textContent = '+ Create'
  if (error) { alert('Error: ' + error.message); return }
  closeModal('opportunity')
  await loadOpportunities()
}

async function createActivity() {
  const subject = document.getElementById('a-subject').value.trim()
  if (!subject) { alert('Subject is required'); return }
  const btn = document.getElementById('btn-create-activity')
  btn.disabled = true; btn.textContent = 'Logging...'
  const dateVal = document.getElementById('a-date').value
  const { error } = await sb.from('activities').insert({
    prospect_id:  currentProspectId,
    owner_id:     currentUser.id,
    type:         document.getElementById('a-type').value,
    subject,
    body:         document.getElementById('a-body').value,
    occurred_at:  dateVal ? new Date(dateVal).toISOString() : new Date().toISOString(),
    outcome:      document.getElementById('a-outcome').value,
    duration_min: parseInt(document.getElementById('a-duration').value) || 0,
    next_step:    document.getElementById('a-next').value,
  })
  btn.disabled = false; btn.textContent = '+ Log Activity'
  if (error) { alert('Error: ' + error.message); return }
  closeModal('activity')
  openProspectDetail(currentProspectId)
}

async function deleteProspect(id) {
  if (!confirm('Delete this prospect?')) return
  await sb.from('activities').delete().eq('prospect_id', id)
  await sb.from('prospects').delete().eq('id', id)
  await loadProspects()
  showPage('prospects')
}

// ── EXPORT ────────────────────────────────
async function exportReport() {
  const { data: p } = await sb.from('prospects').select('*, companies(name)').eq('id', currentProspectId).single()
  if (!p?.report) return
  const r = p.report
  const lines = [
    'ENENSYS — SALES INTELLIGENCE REPORT', '='.repeat(52),
    `Contact  : ${p.first_name} ${p.last_name} — ${p.role} @ ${p.companies?.name}`,
    `Vertical : ${p.vertical}  |  Country: ${p.country}`,
    `Generated: ${new Date(r.generated_at).toLocaleDateString('en-GB')}`,
    '', '── COMPANY SUMMARY ──', r.company_summary,
    '', '── MEDDIC ──',
    ...Object.entries(r.meddic||{}).map(([k,v]) => `${k.toUpperCase().replace('_',' ')}:\n${v}`),
    '', '── SPIN ──',
    ...Object.entries(r.spin||{}).map(([k,qs]) => `${k.toUpperCase().replace('_',' ')}:\n${(qs||[]).map((q,i)=>`${i+1}. ${q}`).join('\n')}`),
    '', '── KEY TALKING POINTS ──', ...(r.talking_points||[]).map((t,i)=>`${i+1}. ${t}`),
    '', '── WATCH OUT ──', ...(r.risks||[]).map(x=>`• ${x}`),
  ]
  const a = Object.assign(document.createElement('a'), {
    href: URL.createObjectURL(new Blob([lines.join('\n')], { type:'text/plain;charset=utf-8' })),
    download: `ENENSYS_brief_${(p.companies?.name||p.last_name).replace(/\s+/g,'_')}.txt`
  })
  a.click()
}

// ── PROFILE ───────────────────────────────
function renderProfile() {
  if (!currentProfile) return
  document.getElementById('profile-content').innerHTML = `
    <div class="info-grid" style="max-width:500px">
      <div class="info-item"><span class="info-label">Name</span><span>${currentProfile.full_name}</span></div>
      <div class="info-item"><span class="info-label">Email</span><span>${currentProfile.email}</span></div>
      <div class="info-item"><span class="info-label">Role</span><span>${currentProfile.role}</span></div>
      <div class="info-item"><span class="info-label">Member Since</span><span>${new Date(currentProfile.created_at).toLocaleDateString('en-GB')}</span></div>
    </div>`
}

// ── MODALS ────────────────────────────────
function openModal(type) {
  document.getElementById('modal-'+type).classList.add('open')
  if (type==='prospect'||type==='opportunity') populateCompanySelects()
  if (type==='prospect') setTimeout(()=>document.getElementById('p-firstname').focus(), 100)
}
function closeModal(type) {
  document.getElementById('modal-'+type).classList.remove('open')
}
function openActivityModal(prospectId) {
  currentProspectId = prospectId
  const now = new Date(); now.setMinutes(now.getMinutes()-now.getTimezoneOffset())
  document.getElementById('a-date').value = now.toISOString().slice(0,16)
  openModal('activity')
}
document.querySelectorAll('.modal-overlay').forEach(overlay => {
  overlay.addEventListener('click', e => { if(e.target===overlay) overlay.classList.remove('open') })
})
function populateCompanySelects() {
  const opts = allCompanies.map(c=>`<option value="${c.id}">${c.name}</option>`).join('')
  const pOpts = allProspects.map(p=>`<option value="${p.id}">${p.first_name} ${p.last_name}</option>`).join('')
  ;['p-company','o-company'].forEach(id=>{ const el=document.getElementById(id); if(el) el.innerHTML='<option value="">Select...</option>'+opts })
  const op = document.getElementById('o-prospect'); if(op) op.innerHTML='<option value="">Select...</option>'+pOpts
}

// ── TABS ──────────────────────────────────
function switchTab(id) {
  const ids = ['overview','meddic','spin','brief']
  document.querySelectorAll('.tab-btn').forEach((b,i) => b.classList.toggle('active', ids[i]===id))
  document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'))
  const el = document.getElementById('tab-'+id); if(el) el.classList.add('active')
}

// ── HELPERS ───────────────────────────────
function initials(name)   { return (name||'').trim().split(' ').map(n=>n[0]).join('').toUpperCase().slice(0,2)||'?' }
function formatAmount(n)  { return n>=1000 ? (n/1000).toFixed(0)+'k' : (n||0).toString() }
function activityIcon(t)  { return {call:'📞',email:'📧',meeting:'🤝',demo:'🖥',event:'🎪',linkedin:'💼',note:'📝'}[t]||'📝' }
function outcomeLabel(o)  { return {positive:'✅ Positive',neutral:'⚪ Neutral',negative:'❌ Negative'}[o]||'' }

function statusBadge(s) {
  const m = { new:['badge-unanalyzed','New'], contacted:['badge-medium','Contacted'], qualified:['badge-high','Qualified'], opportunity:['badge-vertical','Opportunity'], customer:['badge-high','Customer'], lost:['badge-low','Lost'] }
  const [c,l] = m[s]||m.new
  return `<span class="badge ${c}">${l}</span>`
}
function stageBadge(s) {
  const m = { prospecting:'badge-unanalyzed', qualification:'badge-medium', demo:'badge-medium', proposal:'badge-vertical', negotiation:'badge-high', closed_won:'badge-high', closed_lost:'badge-low' }
  const l = { prospecting:'Prospecting', qualification:'Qualification', demo:'Demo', proposal:'Proposal', negotiation:'Negotiation', closed_won:'Won', closed_lost:'Lost' }
  return `<span class="badge ${m[s]||'badge-unanalyzed'}">${l[s]||s}</span>`
}
