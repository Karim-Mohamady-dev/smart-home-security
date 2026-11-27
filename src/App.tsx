import { useEffect, useMemo, useState } from 'react'
import {
  ArrowClockwise,
  BatteryFull,
  BatteryLow,
  BatteryMedium,
  BellRinging,
  CheckCircle,
  Door,
  Fire,
  FrameCorners,
  Lock,
  LockOpen,
  Package,
  Scan,
  Shield,
  ShieldCheck,
  User,
  VideoCamera,
  XCircle,
} from '@phosphor-icons/react'
import { detectLang, useDict, type Lang } from './i18n.ts'

/* ------------------------------------------------------------------ types */

type AlarmMode = 'home' | 'away' | 'night'
type SensorKind = 'door' | 'window' | 'motion' | 'smoke'
type EventType = 'motion' | 'person' | 'package' | 'doorbell'

interface Camera {
  id: string
  on: boolean
  snapshotAt: string // ISO timestamp of the last snapshot
}

interface LockItem {
  id: string
  locked: boolean
}

interface LockLogEntry {
  id: string
  time: string
  lockId: string
  action: 'locked' | 'unlocked'
}

interface Sensor {
  id: string
  kind: SensorKind
  armed: boolean
  battery: number // percent
}

interface MotionEvent {
  id: string
  time: string
  cameraId: string
  type: EventType
  labelKey: string
}

interface DoorbellEvent {
  id: string
  time: string
  personKey: string
  status: 'pending' | 'answered' | 'ignored'
}

interface SecurityState {
  mode: AlarmMode
  cameras: Camera[]
  locks: LockItem[]
  lockLog: LockLogEntry[]
  sensors: Sensor[]
  events: MotionEvent[]
  doorbell: DoorbellEvent[]
}

const STATE_KEY = 'smart-home-security-state-v1'

const nowIso = (minutesAgo: number) => new Date(Date.now() - minutesAgo * 60_000).toISOString()

const DEFAULT_STATE: SecurityState = {
  mode: 'home',
  cameras: [
    { id: 'frontDoor', on: true, snapshotAt: nowIso(2) },
    { id: 'backyard', on: true, snapshotAt: nowIso(6) },
    { id: 'garage', on: true, snapshotAt: nowIso(11) },
    { id: 'livingRoom', on: false, snapshotAt: nowIso(64) },
  ],
  locks: [
    { id: 'frontDoor', locked: true },
    { id: 'backDoor', locked: true },
    { id: 'garageDoor', locked: false },
    { id: 'sideGate', locked: true },
  ],
  lockLog: [
    { id: 'l1', time: '07:58', lockId: 'frontDoor', action: 'locked' },
    { id: 'l2', time: '07:55', lockId: 'backDoor', action: 'locked' },
    { id: 'l3', time: '07:30', lockId: 'garageDoor', action: 'unlocked' },
    { id: 'l4', time: '22:14', lockId: 'sideGate', action: 'locked' },
  ],
  sensors: [
    { id: 'frontDoorSensor', kind: 'door', armed: true, battery: 92 },
    { id: 'backDoorSensor', kind: 'door', armed: true, battery: 87 },
    { id: 'livingWindow', kind: 'window', armed: true, battery: 76 },
    { id: 'bedroomWindow', kind: 'window', armed: true, battery: 64 },
    { id: 'hallwayMotion', kind: 'motion', armed: false, battery: 58 },
    { id: 'livingMotion', kind: 'motion', armed: false, battery: 81 },
    { id: 'garageMotion', kind: 'motion', armed: false, battery: 18 },
    { id: 'smokeDetector', kind: 'smoke', armed: true, battery: 95 },
  ],
  events: [
    { id: 'e1', time: '14:02', cameraId: 'frontDoor', type: 'person', labelKey: 'events.e1' },
    { id: 'e2', time: '13:47', cameraId: 'backyard', type: 'motion', labelKey: 'events.e2' },
    { id: 'e3', time: '13:20', cameraId: 'frontDoor', type: 'package', labelKey: 'events.e3' },
    { id: 'e4', time: '12:58', cameraId: 'garage', type: 'motion', labelKey: 'events.e4' },
    { id: 'e5', time: '12:31', cameraId: 'livingRoom', type: 'motion', labelKey: 'events.e5' },
    { id: 'e6', time: '11:45', cameraId: 'frontDoor', type: 'doorbell', labelKey: 'events.e6' },
    { id: 'e7', time: '10:12', cameraId: 'backyard', type: 'person', labelKey: 'events.e7' },
    { id: 'e8', time: '09:30', cameraId: 'frontDoor', type: 'motion', labelKey: 'events.e8' },
  ],
  doorbell: [
    { id: 'd1', time: '11:45', personKey: 'doorbell.visitor', status: 'pending' },
    { id: 'd2', time: '08:15', personKey: 'doorbell.courier', status: 'answered' },
    { id: 'd3', time: '19:20', personKey: 'doorbell.neighbor', status: 'ignored' },
  ],
}

function loadState(): SecurityState {
  try {
    const raw = localStorage.getItem(STATE_KEY)
    if (!raw) return DEFAULT_STATE
    const parsed = JSON.parse(raw) as SecurityState
    if (!parsed.cameras || !parsed.locks || !parsed.sensors || !parsed.events || !parsed.doorbell) {
      return DEFAULT_STATE
    }
    return parsed
  } catch {
    return DEFAULT_STATE
  }
}

/* Arming rules per alarm mode. Smoke is always armed. */
function armedForMode(mode: AlarmMode, kind: SensorKind): boolean {
  if (kind === 'smoke') return true
  if (mode === 'away') return true
  if (mode === 'home') return kind === 'door' || kind === 'window'
  return true // night: perimeter + motion
}

const CAMERA_GRADIENTS: Record<string, string> = {
  frontDoor: 'from-amber-900/80 via-orange-950/70 to-slate-950',
  backyard: 'from-emerald-950/80 via-teal-950/70 to-slate-950',
  garage: 'from-slate-700/80 via-blue-950/70 to-slate-950',
  livingRoom: 'from-violet-950/80 via-purple-950/70 to-slate-950',
}

const SENSOR_ICONS: Record<SensorKind, typeof Door> = {
  door: Door,
  window: FrameCorners,
  motion: Scan,
  smoke: Fire,
}

const EVENT_ICONS: Record<EventType, typeof Scan> = {
  motion: Scan,
  person: User,
  package: Package,
  doorbell: BellRinging,
}

const MODES: AlarmMode[] = ['home', 'away', 'night']

/* --------------------------------------------------------------- small UI */

function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={() => onChange(!on)}
      className={`relative h-7 w-12 shrink-0 rounded-full transition-colors duration-200 ${
        on ? 'bg-red-500' : 'bg-white/15'
      }`}
    >
      <span
        className={`absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-all duration-200 ${
          on ? 'start-5' : 'start-0.5'
        }`}
      />
    </button>
  )
}

function Card({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return (
    <section
      className={`rounded-3xl border border-white/10 bg-white/[0.05] p-5 shadow-[0_8px_32px_rgba(0,0,0,0.35)] backdrop-blur-xl ${className}`}
    >
      {children}
    </section>
  )
}

function SectionTitle({ title, hint }: { title: string; hint?: string }) {
  return (
    <div className="mb-4">
      <h2 className="text-base font-extrabold tracking-tight text-slate-100">{title}</h2>
      {hint && <p className="mt-0.5 text-xs text-slate-400">{hint}</p>}
    </div>
  )
}

/* ------------------------------------------------------------------- app */

export default function App() {
  const [lang, setLang] = useState<Lang>(() => detectLang())
  const { t } = useDict(lang)
  const [state, setState] = useState<SecurityState>(() => loadState())
  const [now, setNow] = useState(() => new Date())
  const [eventFilter, setEventFilter] = useState<EventType | 'all'>('all')

  useEffect(() => {
    document.documentElement.lang = lang
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr'
    try {
      localStorage.setItem('smart-home-security-lang', lang)
    } catch {
      // storage unavailable
    }
  }, [lang])

  useEffect(() => {
    try {
      localStorage.setItem(STATE_KEY, JSON.stringify(state))
    } catch {
      // storage unavailable
    }
  }, [state])

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000)
    return () => window.clearInterval(id)
  }, [])

  const setMode = (mode: AlarmMode) =>
    setState((s) => ({
      ...s,
      mode,
      sensors: s.sensors.map((sensor) => ({ ...sensor, armed: armedForMode(mode, sensor.kind) })),
    }))

  const toggleLock = (id: string) => {
    const lock = state.locks.find((l) => l.id === id)
    if (!lock) return
    const action: 'locked' | 'unlocked' = lock.locked ? 'unlocked' : 'locked'
    const time = new Intl.DateTimeFormat(lang === 'ar' ? 'ar-EG' : 'en-GB', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(new Date())
    setState((s) => ({
      ...s,
      locks: s.locks.map((l) => (l.id === id ? { ...l, locked: !l.locked } : l)),
      lockLog: [{ id: `l${Date.now()}`, time, lockId: id, action }, ...s.lockLog].slice(0, 8),
    }))
  }

  const camerasOnline = state.cameras.filter((c) => c.on).length
  const doorsLocked = state.locks.filter((l) => l.locked).length
  const sensorsArmed = state.sensors.filter((s) => s.armed).length
  const filteredEvents = eventFilter === 'all' ? state.events : state.events.filter((e) => e.type === eventFilter)

  const timeStr = new Intl.DateTimeFormat(lang === 'ar' ? 'ar-EG' : 'en-US', {
    hour: '2-digit',
    minute: '2-digit',
  }).format(now)
  const dateStr = new Intl.DateTimeFormat(lang === 'ar' ? 'ar-EG' : 'en-US', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(now)

  const formatSnapshot = (iso: string) => {
    const d = new Date(iso)
    const mins = Math.max(0, Math.round((Date.now() - d.getTime()) / 60_000))
    if (mins < 1) return t('cameras.snapshotJustNow')
    return `${new Intl.DateTimeFormat(lang === 'ar' ? 'ar-EG' : 'en-US', {
      hour: '2-digit',
      minute: '2-digit',
    }).format(d)} · ${mins}m`
  }

  return (
    <div className="min-h-screen bg-[#070b14] bg-[radial-gradient(1000px_500px_at_85%_-10%,rgba(239,68,68,0.12),transparent),radial-gradient(800px_500px_at_0%_110%,rgba(59,130,246,0.10),transparent)] text-slate-100">
      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        {/* ---------------------------------------------------------- header */}
        <header className="mb-6 flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-red-500 to-rose-700 shadow-lg shadow-red-500/30">
              <ShieldCheck size={24} weight="fill" className="text-white" />
            </span>
            <div>
              <p className="text-xl font-extrabold tracking-tight">Sentra</p>
              <p className="text-xs text-slate-400">{t('header.subtitle')}</p>
            </div>
          </div>
          <div className="ms-auto flex items-center gap-4">
            <div className="text-end">
              <p className="text-lg font-bold leading-none tabular-nums">{timeStr}</p>
              <p className="mt-1 text-xs text-slate-400">{dateStr}</p>
            </div>
            <button
              type="button"
              onClick={() => setLang(lang === 'en' ? 'ar' : 'en')}
              aria-label={t('header.languageLabel')}
              className="rounded-full border border-white/10 bg-white/[0.06] px-4 py-2 text-sm font-bold backdrop-blur-xl transition hover:border-red-400/60 hover:text-red-300"
            >
              {t('header.language')}
            </button>
            <button
              type="button"
              onClick={() => setState(DEFAULT_STATE)}
              aria-label={t('common.reset')}
              className="flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.06] px-3 py-2 text-sm font-bold backdrop-blur-xl transition hover:border-red-400/60 hover:text-red-300"
            >
              <ArrowClockwise size={16} /> {t('common.reset')}
            </button>
          </div>
        </header>

        <h1 className="mb-5 text-3xl font-extrabold tracking-tight sm:text-4xl">{t('header.title')}</h1>

        {/* --------------------------------------------------- alarm modes */}
        <Card className="mb-5 border-red-500/20 bg-red-500/[0.06]">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-red-500/15 text-red-400 ring-1 ring-red-500/30">
                <Shield size={26} weight="fill" />
              </span>
              <div>
                <h2 className="text-base font-extrabold">{t('alarm.title')}</h2>
                <p className="text-xs text-slate-400">
                  {t('alarm.armedSensors')}:{' '}
                  <span className="font-bold text-slate-200 tabular-nums">
                    {sensorsArmed} / {state.sensors.length}
                  </span>
                  {' · '}
                  {t(`alarm.${state.mode}Desc`)}
                </p>
              </div>
            </div>
            <div
              className="flex rounded-full border border-white/10 bg-black/30 p-1"
              role="group"
              aria-label={t('alarm.title')}
            >
              {MODES.map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setMode(mode)}
                  aria-pressed={state.mode === mode}
                  className={`rounded-full px-5 py-2.5 text-sm font-bold transition ${
                    state.mode === mode
                      ? 'bg-red-500 text-white shadow-lg shadow-red-500/40'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {t(`alarm.${mode}`)}
                </button>
              ))}
            </div>
          </div>
        </Card>

        {/* ------------------------------------------------------- stat row */}
        <div className="mb-5 grid grid-cols-2 gap-4 lg:grid-cols-4">
          {[
            { label: t('stats.camerasOnline'), value: `${camerasOnline} / ${state.cameras.length}` },
            { label: t('stats.doorsLocked'), value: `${doorsLocked} / ${state.locks.length}` },
            { label: t('stats.sensorsArmed'), value: `${sensorsArmed} / ${state.sensors.length}` },
            { label: t('stats.eventsToday'), value: String(state.events.length) },
          ].map((stat) => (
            <div
              key={stat.label}
              className="rounded-3xl border border-white/10 bg-white/[0.05] p-4 backdrop-blur-xl"
            >
              <p className="text-xs font-bold uppercase tracking-wider text-slate-400">{stat.label}</p>
              <p className="mt-1 text-3xl font-extrabold tabular-nums">{stat.value}</p>
            </div>
          ))}
        </div>

        <div className="grid gap-5 lg:grid-cols-3">
          {/* -------------------------------------------------- cameras */}
          <Card className="lg:col-span-2">
            <SectionTitle title={t('cameras.title')} hint={t('cameras.hint')} />
            <div className="grid gap-4 sm:grid-cols-2">
              {state.cameras.map((cam) => (
                <article
                  key={cam.id}
                  className={`relative overflow-hidden rounded-2xl border bg-gradient-to-br p-4 ${
                    CAMERA_GRADIENTS[cam.id] ?? 'from-slate-800 to-slate-950'
                  } ${cam.on ? 'border-white/15' : 'border-white/5 opacity-70'}`}
                >
                  <div
                    className="pointer-events-none absolute inset-0 opacity-20 [background-image:repeating-linear-gradient(0deg,transparent_0_3px,rgba(255,255,255,0.06)_3px_4px)]"
                    aria-hidden="true"
                  />
                  <div className="relative">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-black/40 text-slate-200 ring-1 ring-white/15">
                          <VideoCamera size={22} />
                        </span>
                        <div>
                          <h3 className="text-sm font-bold">{t(`cameraNames.${cam.id}`)}</h3>
                          <p className="text-[11px] text-slate-400">
                            {t('cameras.snapshot')}: {formatSnapshot(cam.snapshotAt)}
                          </p>
                        </div>
                      </div>
                      {cam.on ? (
                        <span className="flex items-center gap-1.5 rounded-full bg-red-500/20 px-2.5 py-1 text-[11px] font-bold text-red-300 ring-1 ring-red-400/40">
                          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-red-400" />
                          {t('cameras.live')}
                        </span>
                      ) : (
                        <span className="rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-bold text-slate-400 ring-1 ring-white/10">
                          {t('cameras.offline')}
                        </span>
                      )}
                    </div>

                    <div className="mt-8 flex h-24 items-end justify-between">
                      <span className="text-5xl font-extrabold text-white/10" aria-hidden="true">
                        {cam.on ? '● REC' : '○'}
                      </span>
                      {cam.on && (
                        <span className="flex items-center gap-1.5 rounded-full bg-black/50 px-2.5 py-1 text-[11px] font-bold text-red-300 ring-1 ring-red-400/30">
                          <span className="h-2 w-2 animate-pulse rounded-full bg-red-500" />
                          {t('cameras.rec')}
                        </span>
                      )}
                    </div>

                    <div className="mt-4 flex items-center gap-2">
                      <Toggle
                        on={cam.on}
                        onChange={(v) =>
                          setState((s) => ({
                            ...s,
                            cameras: s.cameras.map((c) => (c.id === cam.id ? { ...c, on: v } : c)),
                          }))
                        }
                        label={t(`cameraNames.${cam.id}`)}
                      />
                      <button
                        type="button"
                        disabled={!cam.on}
                        onClick={() =>
                          setState((s) => ({
                            ...s,
                            cameras: s.cameras.map((c) =>
                              c.id === cam.id ? { ...c, snapshotAt: new Date().toISOString() } : c,
                            ),
                          }))
                        }
                        className={`rounded-full px-3.5 py-2 text-xs font-bold transition ${
                          cam.on
                            ? 'bg-white/10 text-slate-100 ring-1 ring-white/15 hover:bg-white/20'
                            : 'cursor-not-allowed bg-white/5 text-slate-500'
                        }`}
                      >
                        {t('cameras.snapshot')}
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </Card>

          {/* ------------------------------------------- locks + doorbell */}
          <div className="space-y-5">
            <Card>
              <SectionTitle title={t('locks.title')} hint={t('locks.hint')} />
              <ul className="space-y-2.5">
                {state.locks.map((lock) => (
                  <li
                    key={lock.id}
                    className="flex items-center justify-between gap-2 rounded-2xl bg-white/5 px-3.5 py-3"
                  >
                    <span className="flex items-center gap-2.5 text-sm font-semibold">
                      {lock.locked ? (
                        <Lock size={18} className="text-emerald-300" />
                      ) : (
                        <LockOpen size={18} className="text-amber-300" />
                      )}
                      {t(`lockNames.${lock.id}`)}
                    </span>
                    <button
                      type="button"
                      onClick={() => toggleLock(lock.id)}
                      className={`rounded-full px-3 py-1.5 text-xs font-bold transition ${
                        lock.locked
                          ? 'bg-emerald-400/15 text-emerald-300 ring-1 ring-emerald-400/30'
                          : 'bg-amber-400/15 text-amber-300 ring-1 ring-amber-400/30'
                      }`}
                    >
                      {lock.locked ? t('locks.locked') : t('locks.unlocked')}
                    </button>
                  </li>
                ))}
              </ul>
              <h3 className="mb-2 mt-5 text-xs font-bold uppercase tracking-wider text-slate-400">
                {t('locks.historyTitle')}
              </h3>
              <ul className="space-y-1.5 text-xs">
                {state.lockLog.map((entry) => (
                  <li key={entry.id} className="flex items-center justify-between gap-2 rounded-xl bg-white/[0.03] px-3 py-2">
                    <span className="font-semibold">
                      {t(`lockNames.${entry.lockId}`)} —{' '}
                      <span className={entry.action === 'locked' ? 'text-emerald-300' : 'text-amber-300'}>
                        {entry.action === 'locked' ? t('locks.locked') : t('locks.unlocked')}
                      </span>
                    </span>
                    <span className="text-slate-400 tabular-nums">{entry.time}</span>
                  </li>
                ))}
              </ul>
            </Card>

            <Card>
              <SectionTitle title={t('doorbell.title')} hint={t('doorbell.hint')} />
              <ul className="space-y-2.5">
                {state.doorbell.map((ring) => (
                  <li key={ring.id} className="rounded-2xl bg-white/5 px-3.5 py-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-2.5 text-sm font-semibold">
                        <BellRinging size={18} className="text-red-300" />
                        {t(ring.personKey)}
                      </span>
                      <span className="text-xs text-slate-400 tabular-nums">{ring.time}</span>
                    </div>
                    {ring.status === 'pending' ? (
                      <div className="mt-2.5 flex gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setState((s) => ({
                              ...s,
                              doorbell: s.doorbell.map((d) =>
                                d.id === ring.id ? { ...d, status: 'answered' } : d,
                              ),
                            }))
                          }
                          className="flex-1 rounded-full bg-emerald-500 px-3 py-2 text-xs font-bold text-white transition hover:bg-emerald-400"
                        >
                          {t('doorbell.answer')}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setState((s) => ({
                              ...s,
                              doorbell: s.doorbell.map((d) =>
                                d.id === ring.id ? { ...d, status: 'ignored' } : d,
                              ),
                            }))
                          }
                          className="flex-1 rounded-full bg-white/10 px-3 py-2 text-xs font-bold text-slate-200 ring-1 ring-white/15 transition hover:bg-white/20"
                        >
                          {t('doorbell.ignore')}
                        </button>
                      </div>
                    ) : (
                      <p className="mt-2 flex items-center gap-1.5 text-xs font-bold">
                        {ring.status === 'answered' ? (
                          <>
                            <CheckCircle size={15} weight="fill" className="text-emerald-300" />
                            <span className="text-emerald-300">{t('doorbell.answered')}</span>
                          </>
                        ) : (
                          <>
                            <XCircle size={15} weight="fill" className="text-slate-400" />
                            <span className="text-slate-400">{t('doorbell.ignored')}</span>
                          </>
                        )}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            </Card>
          </div>
        </div>

        <div className="mt-5 grid gap-5 lg:grid-cols-2">
          {/* -------------------------------------------- motion timeline */}
          <Card>
            <SectionTitle title={t('events.title')} hint={t('events.hint')} />
            <div className="mb-4 flex flex-wrap items-center gap-2">
              {(['all', 'motion', 'person', 'package', 'doorbell'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setEventFilter(f)}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                    eventFilter === f
                      ? 'bg-red-500 text-white'
                      : 'bg-white/5 text-slate-300 ring-1 ring-white/10 hover:bg-white/10'
                  }`}
                >
                  {f === 'all' ? t('events.all') : t(`events.type${f[0].toUpperCase()}${f.slice(1)}`)}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setState((s) => ({ ...s, events: [] }))}
                className="ms-auto rounded-full px-3.5 py-1.5 text-xs font-bold text-slate-400 ring-1 ring-white/10 transition hover:bg-white/10 hover:text-white"
              >
                {t('events.clear')}
              </button>
            </div>
            {filteredEvents.length === 0 ? (
              <p className="py-8 text-center text-sm text-slate-400">{t('events.empty')}</p>
            ) : (
              <ul className="space-y-2.5">
                {filteredEvents.map((event) => {
                  const Icon = EVENT_ICONS[event.type]
                  return (
                    <li
                      key={event.id}
                      className="flex items-center gap-3 rounded-2xl bg-white/5 px-3.5 py-3"
                    >
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-red-500/15 text-red-300 ring-1 ring-red-500/25">
                        <Icon size={18} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-bold">{t(event.labelKey)}</p>
                        <p className="text-xs text-slate-400">
                          {t(`cameraNames.${event.cameraId}`)} ·{' '}
                          {t(`events.type${event.type[0].toUpperCase()}${event.type.slice(1)}`)}
                        </p>
                      </div>
                      <span className="shrink-0 text-xs font-semibold text-slate-400 tabular-nums">
                        {event.time}
                      </span>
                    </li>
                  )
                })}
              </ul>
            )}
          </Card>

          {/* ---------------------------------------------------- sensors */}
          <Card>
            <SectionTitle title={t('sensors.title')} hint={t('sensors.hint')} />
            <ul className="space-y-2.5">
              {state.sensors.map((sensor) => {
                const Icon = SENSOR_ICONS[sensor.kind]
                const BatteryIcon =
                  sensor.battery >= 50 ? BatteryFull : sensor.battery >= 25 ? BatteryMedium : BatteryLow
                const lowBattery = sensor.battery < 20
                return (
                  <li
                    key={sensor.id}
                    className={`rounded-2xl px-3.5 py-3 ${
                      lowBattery ? 'bg-amber-400/10 ring-1 ring-amber-400/30' : 'bg-white/5'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-2.5 text-sm font-semibold">
                        <Icon size={18} className={sensor.armed ? 'text-red-300' : 'text-slate-500'} />
                        {t(`sensorNames.${sensor.id}`)}
                        <span className="rounded-full bg-white/5 px-2 py-0.5 text-[11px] font-bold text-slate-400">
                          {t(`sensors.type${sensor.kind[0].toUpperCase()}${sensor.kind.slice(1)}`)}
                        </span>
                      </span>
                      <Toggle
                        on={sensor.armed}
                        onChange={(v) =>
                          setState((s) => ({
                            ...s,
                            sensors: s.sensors.map((sn) =>
                              sn.id === sensor.id ? { ...sn, armed: v } : sn,
                            ),
                          }))
                        }
                        label={t(`sensorNames.${sensor.id}`)}
                      />
                    </div>
                    <div className="mt-2.5 flex items-center gap-2 text-xs">
                      <BatteryIcon size={18} className={lowBattery ? 'text-amber-300' : 'text-slate-400'} />
                      <div className="h-2 flex-1 overflow-hidden rounded-full bg-white/10">
                        <div
                          className={`h-full rounded-full ${lowBattery ? 'bg-amber-400' : 'bg-emerald-400'}`}
                          style={{ width: `${sensor.battery}%` }}
                        />
                      </div>
                      <span className="font-bold tabular-nums">{sensor.battery}%</span>
                      {lowBattery && (
                        <span className="font-bold text-amber-300">{t('sensors.lowBattery')}</span>
                      )}
                      <span className={sensor.armed ? 'font-bold text-red-300' : 'text-slate-400'}>
                        {sensor.armed ? t('sensors.armed') : t('sensors.disarmed')}
                      </span>
                    </div>
                  </li>
                )
              })}
            </ul>
          </Card>
        </div>

        <footer className="mt-8 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-5 text-xs text-slate-500">
          <p>{t('footer.tagline')}</p>
          <p className="rounded-full bg-white/5 px-3 py-1 font-semibold text-slate-400">{t('footer.demo')}</p>
        </footer>
      </div>
    </div>
  )
}
