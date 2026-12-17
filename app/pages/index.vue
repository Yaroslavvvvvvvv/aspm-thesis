<script setup lang="ts">
const { t, plural, toggle } = useLang()
const { confirm } = useConfirm()
const { data, refresh } = await useFetch('/api/dashboard')

const projects = computed<any[]>(() => (data.value as any[]) || [])
const selected = ref('project-b')
const sel = computed<any>(() => projects.value.find((p) => p.slug === selected.value) || projects.value[0])

// ---- керування проєктами (додавання / видалення) ----
const showAdd = ref(false)
const form = reactive({ name: '' })
const busy = ref(false)
const err = ref('')

// Валідація назви: латиниця, цифри, пробіли та . _ - (як ім'я репозиторію).
const NAME_RE = /^[A-Za-z0-9][A-Za-z0-9 ._-]*$/
const nameError = computed(() => {
  const v = form.name.trim()
  if (!v) return ''
  return NAME_RE.test(v) ? '' : t('manage.nameRule')
})
const canAdd = computed(() => !!form.name.trim() && !nameError.value && !busy.value)

async function addProj() {
  err.value = ''
  const name = form.name.trim()
  if (!name) { err.value = t('manage.errName'); return }
  if (!NAME_RE.test(name)) { err.value = t('manage.nameRule'); return }
  busy.value = true
  try {
    const r: any = await $fetch('/api/projects', { method: 'POST', body: { name } })
    await refresh()
    selected.value = r.slug
    form.name = ''; showAdd.value = false
  } catch (e: any) {
    const sm = e?.statusMessage || e?.data?.statusMessage
    err.value = sm === 'project with this slug already exists' ? t('manage.errDup')
      : sm === 'invalid name format' ? t('manage.nameRule')
      : t('manage.errAdd')
  } finally { busy.value = false }
}

async function delProj(p: any) {
  const ok = await confirm({
    title: t('manage.confirmTitle'),
    message: t('manage.confirmDel', { name: t(p.nameKey) }),
    confirmText: t('manage.confirmBtn'),
    cancelText: t('manage.cancel'),
    danger: true,
  })
  if (!ok) return
  busy.value = true
  try {
    await $fetch(`/api/projects/${encodeURIComponent(p.slug)}`, { method: 'DELETE' })
    await refresh()
    if (selected.value === p.slug) selected.value = projects.value[0]?.slug || ''
  } catch { err.value = t('manage.errDel') } finally { busy.value = false }
}

const R = 22
const C = 2 * Math.PI * R
function ringFill(k: number) { return (C * Math.max(k, 2)) / 100 }
function ringColor(p: any) {
  const k = p.completeness.K
  if (p.chainStatus === 'confirmed') return 'var(--crit)'
  if (p.chainStatus === 'assumed') return 'var(--warn)'
  if (k >= 70) return 'var(--ok)'
  if (p.findings.critical > 0) return 'var(--warn)'
  return 'var(--muted)'
}
function cardTag(p: any) {
  if (p.chainStatus === 'unscanned') return { cls: 'gray', txt: t('tag.unscanned') }
  if (p.chainStatus === 'confirmed') return { cls: 'red', txt: t('tag.chainCritical') }
  if (p.chainStatus === 'assumed') return { cls: 'amber', txt: t('tag.chainAssumed') }
  if (p.findings.critical > 0) return { cls: 'amber', txt: t('tag.critDeps', { n: p.findings.critical }) }
  return { cls: 'green', txt: t('tag.ok', { n: p.completeness.passed }) }
}
const CHAIN_CLS: Record<string, string> = { unscanned: 'gray', broken: 'green', confirmed: 'red', assumed: 'amber' }
function cpStatus(s: any) {
  if (!s.implemented) return 'none'
  return s.passed ? 'pass' : 'fail'
}
// ---- ручні контрольні точки: фіксація статусу відповідальним ----
const NEXT: Record<string, string> = { none: 'pass', pass: 'fail', fail: 'none' }
async function cycleCp(s: any) {
  if (s.mode !== 'manual' || busy.value || !sel.value) return
  err.value = ''
  busy.value = true
  try {
    await $fetch(`/api/projects/${encodeURIComponent(sel.value.slug)}/checkpoint`, {
      method: 'POST', body: { code: s.code, status: NEXT[cpStatus(s)] },
    })
    await refresh()
  } catch { err.value = t('cp.errSet') } finally { busy.value = false }
}

// ---- історія метрики K (останні записи) ----
const hist = computed<any[]>(() => (sel.value?.history || []).slice(-10))
function histDate(at: string) {
  const d = new Date(at)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${p(d.getDate())}.${p(d.getMonth() + 1)} ${p(d.getHours())}:${p(d.getMinutes())}`
}
const links = ['l1', 'l2', 'l3', 'l4', 'l5']
const sub = ['₁', '₂', '₃', '₄', '₅']
</script>

<template>
  <div class="wrap">
    <div class="top">
      <div class="brand">
        <div class="logo">A</div>
        <div><h1>{{ t('app.title') }}</h1><p>{{ t('app.subtitle') }}</p></div>
      </div>
      <div class="righttop">
        <div class="env">
          <span><span class="dot"></span>{{ plural('header.projects', projects.length) }}</span>
          <span>{{ t('header.scanners') }}</span>
        </div>
        <button class="lang" @click="toggle">{{ t('lang') }}</button>
      </div>
    </div>

    <div class="manage" v-if="projects.length">
      <button class="mbtn" @click="showAdd = !showAdd">{{ showAdd ? t('manage.cancel') : t('manage.add') }}</button>
      <form v-if="showAdd" class="addf" @submit.prevent="addProj">
        <div class="fcol">
          <input v-model="form.name" :placeholder="t('manage.name')" :disabled="busy" :class="{ bad: nameError }" />
          <div class="hint" :class="{ merr: nameError }">{{ nameError || t('manage.nameHint') }}</div>
        </div>
        <button type="submit" class="mbtn primary" :disabled="!canAdd">{{ t('manage.create') }}</button>
      </form>
      <span v-if="err && projects.length" class="merr">{{ err }}</span>
    </div>

    <div class="projects">
      <div v-for="p in projects" :key="p.slug" class="pcard" :class="{ sel: p.slug === selected }" @click="selected = p.slug">
        <button class="del" :title="t('manage.del')" :disabled="busy" @click.stop="delProj(p)">×</button>
        <div class="pn">{{ t(p.nameKey) }}<template v-if="t(p.stackKey)"> · {{ t(p.stackKey) }}</template></div>
        <div class="ring">
          <svg width="56" height="56" viewBox="0 0 56 56">
            <circle cx="28" cy="28" r="22" fill="none" stroke="#2a3550" stroke-width="6" />
            <circle cx="28" cy="28" r="22" fill="none" :stroke="ringColor(p)" stroke-width="6" stroke-linecap="round"
              :stroke-dasharray="`${ringFill(p.completeness.K)} ${C}`" transform="rotate(-90 28 28)" />
          </svg>
          <div>
            <div class="kv">{{ p.completeness.K }}%</div>
            <div class="kl">{{ t('k.label') }}</div>
            <div style="margin-top:7px"><span class="tag" :class="cardTag(p).cls">{{ cardTag(p).txt }}</span></div>
          </div>
        </div>
      </div>
    </div>

    <div v-if="!projects.length" class="empty">
      <div class="empty-i">⊘</div>
      <div class="empty-t">{{ t('manage.emptyTitle') }}</div>
      <div class="empty-d">{{ t('manage.emptyDesc') }}</div>
      <button v-if="!showAdd" class="mbtn primary" @click="showAdd = true">{{ t('manage.add') }}</button>
      <form v-else class="addf" style="justify-content:center;align-items:flex-start" @submit.prevent="addProj">
        <div class="fcol" style="text-align:left">
          <input v-model="form.name" :placeholder="t('manage.name')" :disabled="busy" :class="{ bad: nameError }" />
          <div class="hint" :class="{ merr: nameError }">{{ nameError || t('manage.nameHint') }}</div>
        </div>
        <button type="submit" class="mbtn primary" :disabled="!canAdd">{{ t('manage.create') }}</button>
        <button type="button" class="mbtn" :disabled="busy" @click="showAdd = false">{{ t('manage.cancel') }}</button>
      </form>
      <div v-if="err" class="merr" style="margin-top:12px">{{ err }}</div>
    </div>

    <div class="grid" v-if="sel">
      <div class="panel">
        <h2>{{ t('cp.title') }}</h2>
        <div class="sub">{{ t('cp.sub', { name: t(sel.nameKey), k: sel.completeness.K }) }}</div>
        <div class="cp" v-for="s in sel.states" :key="s.code">
          <div class="num">{{ s.ord }}</div>
          <div class="mn">
            <div class="t">{{ t('cp.' + s.code + '.t') }}</div>
            <div class="d">{{ t('cp.' + s.code + '.d') }}</div>
          </div>
          <span class="mode">{{ t('cp.mode.' + s.mode) }}</span>
          <button v-if="s.mode === 'manual'" class="st stbtn" :class="cpStatus(s)" :title="t('cp.set')" :disabled="busy" @click="cycleCp(s)">{{ cpStatus(s) === 'pass' ? '✓' : cpStatus(s) === 'fail' ? '✕' : '·' }}</button>
          <div v-else class="st" :class="cpStatus(s)">{{ cpStatus(s) === 'pass' ? '✓' : cpStatus(s) === 'fail' ? '✕' : '·' }}</div>
        </div>
        <div class="hintline">{{ t('cp.manualHint') }}</div>
      </div>

      <div>
        <div class="panel" style="margin-bottom:16px">
          <h2>{{ t('chain.title') }}</h2>
          <div class="sub">{{ t('chain.sub', { name: t(sel.nameKey) }) }}</div>
          <div class="chain">
            <div class="ch-h">
              <div class="ch-t">{{ t('chain.name') }}</div>
              <span class="tag" :class="CHAIN_CLS[sel.chainStatus]">{{ t('chain.status.' + sel.chainStatus) }}</span>
            </div>
            <div class="links">
              <span v-for="(l, i) in links" :key="l" class="lk" :class="[sel.chainStatus === 'unscanned' ? 'unk' : sel.chain.linkStates[l].value ? 'on' : 'off', { assumed: !sel.chain.linkStates[l].known }]">
                l{{ sub[i] }}
              </span>
            </div>
            <div class="expl" v-if="sel.chainStatus === 'unscanned'">{{ t('chain.explUnscanned') }}</div>
            <template v-else>
              <div class="expl">
                <b v-if="sel.chain.realizable">R = l₁ ∧ l₂ ∧ l₃ ∧ l₄ ∧ l₅ = {{ sel.chain.realizable }}.</b>
                {{ t('chain.expl.' + sel.chainStatus) }}
              </div>
              <div class="expl" v-if="links.some((l) => !sel.chain.linkStates[l].known)" style="margin-top:6px">{{ t('chain.assumed') }}</div>
            </template>
          </div>
          <div class="finds">
            <div class="fc crit"><div class="n">{{ sel.findings.sca }}</div><div class="l">{{ t('finds.sca') }}</div></div>
            <div class="fc"><div class="n">{{ sel.findings.sast }}</div><div class="l">{{ t('finds.sast') }}</div></div>
            <div class="fc crit"><div class="n">{{ sel.findings.secrets }}</div><div class="l">{{ t('finds.secrets') }}</div></div>
          </div>
          <div style="margin-top:12px"><a class="mbtn" :href="`/api/projects/${encodeURIComponent(sel.slug)}/sarif`" style="text-decoration:none;display:inline-block">{{ t('chain.sarif') }}</a></div>
        </div>

        <div class="panel">
          <h2>{{ t('meter.title') }}</h2>
          <div class="sub">{{ t('meter.sub', { name: t(sel.nameKey) }) }}</div>
          <div v-if="!hist.length" class="expl">{{ t('meter.empty') }}</div>
          <div v-else class="trend">
            <div class="bar" v-for="(h, i) in hist" :key="i" :title="`${histDate(h.at)} · ${t('meter.' + h.source)} · ${h.passed}/${h.total}`">
              <div class="bv">{{ h.K }}%</div>
              <div class="col" :class="{ zero: h.K < 70, risk: h.realizable && sel.chainStatus !== 'unscanned' }" :style="{ height: Math.max(h.K, 2) + '%' }"></div>
              <div class="bl">{{ histDate(h.at) }}</div>
            </div>
            <div class="bar"><div class="bv">100%</div><div class="col" style="height:100%;opacity:.3"></div><div class="bl">{{ t('meter.target') }}</div></div>
          </div>
        </div>
      </div>
    </div>
    <div class="foot">{{ t('footer') }}</div>
  </div>
</template>
