import { type FormEvent, useEffect, useState } from 'react'
import {
  AlertCircle,
  CheckCircle2,
  Cpu,
  Database,
  FileText,
  LoaderCircle,
  MessageSquareText,
  RefreshCw,
  Settings2,
  ShieldCheck,
  Sparkles,
  UserPlus,
  Users,
} from 'lucide-react'
import { api } from '../lib/api'
import type { Member, Provider, Role, Stats, Workspace } from '../types'
import Button from '../components/ui/Button'
import Card from '../components/ui/Card'
import Badge from '../components/ui/Badge'
import Input from '../components/ui/Input'

type Tab = 'overview' | 'users' | 'settings'

export default function AdminPage({
  workspace,
  provider,
}: {
  workspace: Workspace
  provider: Provider | null
}) {
  const [tab, setTab] = useState<Tab>('overview')
  const [stats, setStats] = useState<Stats | null>(null)
  const [members, setMembers] = useState<Member[]>([])
  const [loading, setLoading] = useState(true)
  const [addingMember, setAddingMember] = useState(false)
  const [email, setEmail] = useState('')
  const [role, setRole] = useState<Role>('member')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const load = async () => {
    setLoading(true)
    try {
      const [summary, people] = await Promise.all([
        api.stats(workspace.id),
        api.members(workspace.id),
      ])
      setStats(summary)
      setMembers(people)
      setError('')
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : 'Unable to load administration data.'
      )
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
  }, [workspace.id]) // eslint-disable-line react-hooks/exhaustive-deps

  const addMember = async (event: FormEvent) => {
    event.preventDefault()
    setError('')
    setNotice('')
    setAddingMember(true)
    try {
      const added = await api.addMember(workspace.id, email.trim(), role)
      setMembers((items) => [...items, added])
      setEmail('')
      setNotice(`${added.name} was successfully invited to this workspace.`)
      await load()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to add member.')
    } finally {
      setAddingMember(false)
    }
  }

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <span className="eyebrow">Workspace Administration</span>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Admin Dashboard
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Monitor team access, inspect knowledge statistics, and manage system configuration.
          </p>
        </div>

        <Button
          variant="secondary"
          size="sm"
          onClick={load}
          leftIcon={<RefreshCw size={14} className={loading ? 'animate-spin' : ''} aria-hidden="true" />}
        >
          Refresh
        </Button>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-slate-200 dark:border-slate-800">
        {(['overview', 'users', 'settings'] as Tab[]).map((item) => (
          <button
            key={item}
            onClick={() => setTab(item)}
            className={`border-b-2 px-4 py-2.5 text-xs font-semibold capitalize transition-colors ${
              tab === item
                ? 'border-emerald-600 text-emerald-600 dark:border-emerald-400 dark:text-emerald-400'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            {item}
          </button>
        ))}
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-center gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs sm:text-sm text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-400"
        >
          <AlertCircle size={16} className="shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {notice && (
        <div
          role="status"
          className="flex items-center gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs sm:text-sm text-emerald-700 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-400"
        >
          <CheckCircle2 size={16} className="shrink-0" aria-hidden="true" />
          <span>{notice}</span>
        </div>
      )}

      {loading ? (
        <div className="grid h-64 place-items-center">
          <div className="flex flex-col items-center gap-2">
            <LoaderCircle className="h-6 w-6 animate-spin text-emerald-600" aria-hidden="true" />
            <span className="text-xs text-slate-400">Loading admin metrics...</span>
          </div>
        </div>
      ) : (
        <>
          {tab === 'overview' && stats && (
            <Overview stats={stats} workspace={workspace} provider={provider} />
          )}
          {tab === 'users' && (
            <UsersTab
              members={members}
              email={email}
              role={role}
              setEmail={setEmail}
              setRole={setRole}
              addMember={addMember}
              isAdding={addingMember}
            />
          )}
          {tab === 'settings' && <SettingsTab workspace={workspace} provider={provider} />}
        </>
      )}
    </div>
  )
}

function Overview({
  stats,
  workspace,
  provider,
}: {
  stats: Stats
  workspace: Workspace
  provider: Provider | null
}) {
  const cards = [
    { label: 'Registered Users', value: stats.users, desc: 'Team accounts in workspace', icon: Users, tone: 'teal' },
    { label: 'Active Users', value: stats.active_users, desc: 'Active contributors', icon: CheckCircle2, tone: 'green' },
    { label: 'Documents', value: stats.documents, desc: 'Indexed workspace sources', icon: FileText, tone: 'blue' },
    { label: 'Failed Documents', value: stats.failed_documents, desc: 'Needs re-indexing', icon: AlertCircle, tone: 'red' },
    { label: 'Conversations', value: stats.conversations, desc: 'Saved conversation threads', icon: MessageSquareText, tone: 'purple' },
    { label: 'Total Messages', value: stats.messages, desc: 'Grounded AI interactions', icon: Sparkles, tone: 'amber' },
  ]

  return (
    <div className="space-y-6">
      <div className="grid gap-3.5 sm:grid-cols-2 xl:grid-cols-3">
        {cards.map((c) => {
          const Icon = c.icon
          return (
            <Card key={c.label} variant="default">
              <div className="flex items-start justify-between">
                <div>
                  <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    {c.label}
                  </div>
                  <div className="mt-2 text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                    {c.value}
                  </div>
                  <div className="mt-1 text-[11px] text-slate-400 dark:text-slate-500">
                    {c.desc}
                  </div>
                </div>
                <span className="grid h-9 w-9 place-items-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400">
                  <Icon size={17} aria-hidden="true" />
                </span>
              </div>
            </Card>
          )
        })}
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card variant="default">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
            <ShieldCheck className="text-emerald-600 dark:text-emerald-400" size={17} aria-hidden="true" />
            <span>Workspace Security & Access</span>
          </div>
          <dl className="mt-4 space-y-2.5 text-xs">
            <Row label="Workspace Type" value={workspace.is_personal ? 'Personal Workspace' : 'Organization'} />
            <Row label="Current User Role" value={workspace.role} />
            <Row
              label="Allowed Domain"
              value={workspace.allowed_domain ? `@${workspace.allowed_domain}` : 'No restriction (open)'}
            />
          </dl>
        </Card>

        <Card variant="default">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
            <Cpu className="text-emerald-600 dark:text-emerald-400" size={17} aria-hidden="true" />
            <span>Active Inference Engine</span>
          </div>
          <dl className="mt-4 space-y-2.5 text-xs">
            <Row label="Chat Model" value={`${provider?.provider || '—'} / ${provider?.model || '—'}`} />
            <Row
              label="Embedding Model"
              value={`${provider?.embedding_provider || '—'} / ${provider?.embedding_model || '—'}`}
            />
            <Row
              label="Engine Status"
              value={provider?.configured ? 'Connected & Ready' : 'Needs API key / Setup'}
            />
          </dl>
        </Card>
      </div>
    </div>
  )
}

function UsersTab({
  members,
  email,
  role,
  setEmail,
  setRole,
  addMember,
  isAdding,
}: {
  members: Member[]
  email: string
  role: Role
  setEmail: (value: string) => void
  setRole: (value: Role) => void
  addMember: (event: FormEvent) => void
  isAdding: boolean
}) {
  return (
    <div className="grid gap-6 xl:grid-cols-[1fr_360px]">
      <Card variant="default" className="p-0 overflow-hidden">
        <div className="border-b border-slate-200/80 p-4 dark:border-slate-800/80">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            Team Members ({members.length})
          </h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="border-b border-slate-200/80 bg-slate-50/50 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:border-slate-800/80 dark:bg-slate-900/30 dark:text-slate-400">
                <th className="px-4 py-3">Member</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 text-xs">
              {members.map((member) => (
                <tr key={member.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/40">
                  <td className="px-4 py-3.5">
                    <div className="flex items-center gap-3">
                      <span className="grid h-8 w-8 place-items-center rounded-full bg-emerald-50 text-xs font-semibold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400">
                        {member.name.charAt(0).toUpperCase()}
                      </span>
                      <div>
                        <div className="font-medium text-slate-900 dark:text-slate-100">
                          {member.name}
                        </div>
                        <div className="mt-0.5 text-slate-400 dark:text-slate-500">{member.email}</div>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3.5">
                    <Badge variant={member.role === 'admin' || member.role === 'owner' ? 'purple' : 'outline'} size="sm">
                      {member.role}
                    </Badge>
                  </td>
                  <td className="px-4 py-3.5">
                    <Badge variant="success" size="sm">
                      Active
                    </Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card variant="default" className="h-fit">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
          <UserPlus size={16} className="text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
          <span>Add Registered Member</span>
        </div>
        <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
          User must have an existing account matching the workspace domain policy.
        </p>

        <form onSubmit={addMember} className="mt-4 space-y-4">
          <Input
            label="Email address"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="member@company.com"
            disabled={isAdding}
          />

          <div>
            <label htmlFor="member-role" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Workspace Role
            </label>
            <select
              id="member-role"
              value={role}
              onChange={(e) => setRole(e.target.value as Role)}
              disabled={isAdding}
              className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs text-slate-900 outline-none focus:border-emerald-500 dark:border-slate-800 dark:bg-[#0d1117] dark:text-slate-100"
            >
              <option value="member">Member (Read & Query documents)</option>
              <option value="admin">Admin (Manage members & workspace)</option>
            </select>
          </div>

          <Button
            type="submit"
            variant="primary"
            size="md"
            className="w-full mt-2"
            isLoading={isAdding}
          >
            Add member
          </Button>
        </form>
      </Card>
    </div>
  )
}

function SettingsTab({
  workspace,
  provider,
}: {
  workspace: Workspace
  provider: Provider | null
}) {
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <Card variant="default">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
          <Settings2 size={16} className="text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
          <span>Workspace Information</span>
        </div>
        <div className="mt-4 space-y-4">
          <Input label="Workspace name" value={workspace.name} readOnly disabled />
          <Input
            label="Allowed registration domain"
            value={workspace.allowed_domain || 'None (No domain restriction)'}
            readOnly
            disabled
          />
          <p className="text-xs text-slate-400 dark:text-slate-500">
            Workspace configuration is constrained to administrators to ensure security and auditing standards.
          </p>
        </div>
      </Card>

      <Card variant="default">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
          <Database size={16} className="text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
          <span>Active Provider & Embeddings</span>
        </div>
        <div className="mt-4 space-y-2.5 text-xs">
          <Row label="LLM Provider" value={provider?.provider || '—'} />
          <Row label="Generation Model" value={provider?.model || '—'} />
          <Row label="Embedding Provider" value={provider?.embedding_provider || '—'} />
          <Row label="Embedding Model" value={provider?.embedding_model || '—'} />
        </div>
        <div className="mt-5 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 text-xs leading-relaxed text-slate-600 dark:border-slate-800 dark:bg-slate-900/40 dark:text-slate-300">
          To switch models or connect AI providers like OpenAI (ChatGPT), Anthropic (Claude), Google Gemini, or Groq, visit the{' '}
          <strong className="text-emerald-600 dark:text-emerald-400">AI Models & Providers</strong> page in the sidebar.
        </div>
      </Card>
    </div>
  )
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-4 border-b border-slate-100 pb-2.5 last:border-0 dark:border-slate-800/80">
      <dt className="text-slate-500 dark:text-slate-400">{label}</dt>
      <dd className="truncate font-medium text-slate-800 dark:text-slate-200">{value}</dd>
    </div>
  )
}
