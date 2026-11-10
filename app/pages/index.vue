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
  if (p.chain.realizable) return 'var(--crit)'
  if (k >= 70) return 'var(--ok)'
  if (p.findings.critical > 0) return 'var(--warn)'
  return 'var(--muted)'
}
function cardTag(p: any) {
  if (p.chain.realizable) return { cls: 'red', txt: t('tag.chainCritical') }
  if (p.findings.critical > 0) return { cls: 'amber', txt: t('tag.critDeps', { n: p.findings.critical }) }
  return { cls: 'green', txt: t('tag.ok', { n: p.completeness.passed }) }
}
function cpStatus(s: any) {
  if (!s.implemented) return 'none'
  return s.passed ? 'pass' : 'fail'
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
          <div class="st" :class="cpStatus(s)">{{ cpStatus(s) === 'pass' ? '✓' : cpStatus(s) === 'fail' ? '✕' : '·' }}</div>
        </div>
      </div>

      <div>
        <div class="panel" style="margin-bottom:16px">
          <h2>{{ t('chain.title') }}</h2>
          <div class="sub">{{ t('chain.sub', { name: t(sel.nameKey) }) }}</div>
          <div class="chain">
            <div class="ch-h">
              <div class="ch-t">{{ t('chain.name') }}</div>
              <span class="tag" :class="sel.chain.realizable ? 'red' : 'green'">
                {{ sel.chain.realizable ? t('chain.realizable') : t('chain.broken') }}
              </span>
            </div>
            <div class="links">
              <span v-for="(l, i) in links" :key="l" class="lk" :class="sel.chain.linkStates[l].value ? 'on' : 'off'">
                l{{ sub[i] }}
              </span>
            </div>
            <div class="expl">
              <b v-if="sel.chain.realizable">R = l₁ ∧ l₂ ∧ l₃ ∧ l₄ ∧ l₅ = {{ sel.chain.realizable }}.</b>
              {{ sel.chain.realizable ? t('chain.explReal') : t('chain.explBroken') }}
            </div>
          </div>
          <div class="finds">
            <div class="fc crit"><div class="n">{{ sel.findings.sca }}</div><div class="l">{{ t('finds.sca') }}</div></div>
            <div class="fc"><div class="n">{{ sel.findings.sast }}</div><div class="l">{{ t('finds.sast') }}</div></div>
            <div class="fc crit"><div class="n">{{ sel.findings.secrets }}</div><div class="l">{{ t('finds.secrets') }}</div></div>
          </div>
        </div>

        <div class="panel">
          <h2>{{ t('meter.title') }}</h2>
          <div class="sub">{{ t('meter.sub', { name: t(sel.nameKey) }) }}</div>
          <div class="trend">
            <div class="bar"><div class="bv">{{ sel.completeness.K }}%</div><div class="col" :class="{ zero: sel.completeness.K < 70 }" :style="{ height: Math.max(sel.completeness.K, 2) + '%' }"></div><div class="bl">{{ t('meter.cur') }}</div></div>
            <div class="bar"><div class="bv">70%</div><div class="col" :style="{ height: '70%', opacity: .5 }"></div><div class="bl">{{ t('meter.good') }}</div></div>
            <div class="bar"><div class="bv">100%</div><div class="col" style="height:100%;opacity:.35"></div><div class="bl">{{ t('meter.target') }}</div></div>
          </div>
        </div>
      </div>
    </div>
    <div class="foot">{{ t('footer') }}</div>
  </div>
</template>
