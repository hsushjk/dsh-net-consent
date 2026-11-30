window.__ModuleLoader__.load({
  id: 'dsh-net-consent',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useState, useEffect, useCallback } = React

    const STATE_URL = '/api/net-consent/state'

    const store = {
      value: null,
      error: null,
      listeners: new Set(),
      emit() { for (const fn of this.listeners) fn(this.value) },
      subscribe(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn) },
      async load() {
        try {
          const res = await fetch(STATE_URL, { headers: { accept: 'application/json' } })
          if (!res.ok) throw new Error('HTTP ' + res.status)
          this.value = await res.json()
          this.error = null
        } catch (error) { this.error = String(error && error.message || error) }
        this.emit()
      },
      async patch(patch) {
        const previous = this.value
        this.value = { ...(this.value || {}), ...patch }
        this.emit()
        try {
          const res = await fetch(STATE_URL, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify(patch),
          })
          if (!res.ok) throw new Error('HTTP ' + res.status)
          this.value = await res.json()
          this.error = null
        } catch (error) {
          this.value = previous
          this.error = String(error && error.message || error)
        }
        this.emit()
      },
    }
    store.load()
    setInterval(() => store.load(), 5000)

    function useStore() {
      const [value, setValue] = useState(store.value)
      useEffect(() => {
        const off = store.subscribe(next => setValue(next))
        if (!store.value) store.load()
        return off
      }, [])
      return [value, store.error]
    }

    const POLICY = [['allow', '放行'], ['ask', '每次询问'], ['deny', '拒绝']]
    const policyOf = value => (value === 'allow' || value === 'deny' ? value : 'ask')
    const labelOf = value => (POLICY.find(([key]) => key === policyOf(value)) ?? POLICY[1])[1]

    const TIMEOUTS = [
      ['15000', '15 秒'], ['30000', '30 秒'], ['60000', '1 分钟'],
      ['180000', '3 分钟'], ['600000', '10 分钟'],
    ]
    const TIMEOUT_ACTIONS = [['deny', '自动拒绝'], ['allow', '自动放行']]
    const RETENTIONS = [['7', '7 天'], ['30', '30 天'], ['90', '90 天'], ['0', '永久保留']]

    // Pill tones: allow = green, ask = blue, deny = red.
    const TONE = {
      allow: { border: 'rgba(103,194,58,0.55)', bg: 'rgba(103,194,58,0.14)', fg: 'rgb(103,194,58)', word: '放行' },
      ask: { border: 'rgba(64,158,255,0.55)', bg: 'rgba(64,158,255,0.14)', fg: 'rgb(64,158,255)', word: '询问' },
      deny: { border: 'rgba(245,108,108,0.6)', bg: 'rgba(245,108,108,0.16)', fg: 'rgb(245,108,108)', word: '拒绝' },
    }
    const toneFor = (mode, shellMode) => {
      if (mode === 'deny' || shellMode === 'deny') return 'deny'
      if (mode === 'ask' || shellMode === 'ask') return 'ask'
      return 'allow'
    }
    const pillStyle = (tone) => {
      const t = TONE[tone]
      return {
        display: 'inline-flex', alignItems: 'center', gap: 6,
        height: 28, padding: '0 10px', borderRadius: 14, cursor: 'pointer',
        border: '1px solid ' + t.border,
        background: t.bg,
        color: t.fg,
        fontSize: 12, lineHeight: '26px', whiteSpace: 'nowrap', userSelect: 'none',
        fontFamily: 'inherit',
      }
    }

    const S = {
      dot: (tone) => ({
        width: 7, height: 7, borderRadius: 4,
        background: TONE[tone] ? TONE[tone].fg : 'rgba(128,128,128,0.6)',
      }),
      page: { padding: '24px 28px', maxWidth: 680, fontSize: 13, lineHeight: 1.6 },
      h1: { fontSize: 16, fontWeight: 600, margin: '0 0 4px' },
      lead: { opacity: 0.65, margin: '0 0 20px' },
      group: { margin: '0 0 22px' },
      groupTitle: { fontSize: 12, fontWeight: 600, opacity: 0.55, letterSpacing: '0.04em', margin: '0 0 8px' },
      row: {
        display: 'flex', alignItems: 'flex-start', gap: 10,
        padding: '9px 0', borderTop: '1px solid rgba(128,128,128,0.16)',
      },
      rowText: { flex: 1, minWidth: 0 },
      rowName: { fontSize: 13 },
      rowHint: { fontSize: 12, opacity: 0.55, marginTop: 2 },
      select: {
        fontSize: 12, padding: '3px 6px', borderRadius: 6, fontFamily: 'inherit',
        border: '1px solid rgba(128,128,128,0.35)', background: 'transparent', color: 'inherit',
      },
      textarea: {
        fontSize: 12, padding: '6px 8px', borderRadius: 6, fontFamily: 'inherit',
        border: '1px solid rgba(128,128,128,0.35)', background: 'transparent', color: 'inherit',
        width: '100%', minHeight: 88, resize: 'vertical', lineHeight: 1.6,
      },
      footer: {
        display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 12,
        fontSize: 12, opacity: 0.55, marginTop: 26,
      },
      warn: { fontSize: 12, color: 'rgb(230,160,60)', marginTop: 8 },
    }

    function ConsentToggle(props) {
      const [value, error] = useStore()
      // session scope: the renderer injects sessionId for session-scoped slots.
      const sessionId = props?.sessionId
      const override = value?.sessionOverrides?.[String(sessionId)]
      const scoped = override != null
      const mode = policyOf(override?.mode ?? value?.mode)
      const shellMode = policyOf(override?.shellMode ?? value?.shellMode)
      const tone = toneFor(mode, shellMode)
      const title = value
        ? (scoped
          ? `本会话覆盖：工具 ${labelOf(mode)} · 命令行 ${labelOf(shellMode)}。点击循环切换，双击恢复跟随默认。`
          : `跟随默认：工具 ${labelOf(mode)} · 命令行 ${labelOf(shellMode)}；本次已询问 ${value?.stats?.asked ?? 0} 次。点击固定为本会话询问。`)
        : (error || '正在读取联网审查状态…')
      const cycle = useCallback(() => {
        if (sessionId === undefined || sessionId === null) {
          // No session context (should not happen): fall back to the global toggle.
          const next = tone === 'allow' ? 'ask' : 'allow'
          store.patch({ mode: next, shellMode: next })
          return
        }
        const id = String(sessionId)
        // Cycle per session: follow default → ask → allow → deny → follow default.
        // Position is decided by whether an override EXISTS (and what it pins),
        // never by comparing override values with the global default — when the
        // global default already equals the override, value-comparison would pin
        // the toggle on that step forever (e.g. global ask + override ask).
        if (!scoped) {
          store.patch({ sessionId: id, override: { mode: 'ask', shellMode: 'ask' } })
        } else if (mode !== 'allow') {
          store.patch({ sessionId: id, override: { mode: 'allow', shellMode: 'allow' } })
        } else if (mode !== 'deny') {
          store.patch({ sessionId: id, override: { mode: 'deny', shellMode: 'deny' } })
        } else {
          store.patch({ sessionId: id, override: null })
        }
      }, [value, scoped, mode, sessionId])
      const reset = useCallback(() => {
        if (sessionId === undefined || sessionId === null) return
        store.patch({ sessionId: String(sessionId), override: null })
      }, [sessionId])
      return h('button', {
        type: 'button',
        onClick: cycle,
        onDoubleClick: reset,
        title,
        style: pillStyle(tone),
        'aria-pressed': scoped,
      },
        h('span', { style: S.dot(tone) }),
        h('span', null, '联网审查'),
        h('span', { style: { opacity: 0.85 } }, `${TONE[tone].word}${scoped ? '·会话' : ''}`),
      )
    }

    function Row({ name, hint, children }) {
      return h('div', { style: S.row },
        h('div', { style: S.rowText },
          h('div', { style: S.rowName }, name),
          hint ? h('div', { style: S.rowHint }, hint) : null,
        ),
        h('div', { style: { flex: 'none', paddingTop: 1 } }, children),
      )
    }

    function Select({ value, options, onChange }) {
      return h('select', {
        style: S.select,
        value,
        onChange: event => onChange(event.target.value),
      }, options.map(([key, label]) => h('option', { key, value: key }, label)))
    }

    function Check({ value, onChange }) {
      return h('input', {
        type: 'checkbox',
        checked: !!value,
        onChange: event => onChange(event.target.checked),
      })
    }

    function PolicySelect({ value, onChange }) {
      return h(Select, { value: policyOf(value), options: POLICY, onChange })
    }

    function NetConsentSection() {
      const [value, error] = useStore()
      if (!value) {
        return h('div', { style: S.page },
          h('div', { style: S.h1 }, '联网审查'),
          h('div', { style: S.lead }, error ? '读不到状态：' + error : '正在读取…'),
        )
      }
      const set = patch => store.patch(patch)
      const stats = value.stats ?? {}
      const overrides = value.sessionOverrides ?? {}
      return h('div', { style: S.page },
        h('div', { style: S.h1 }, '联网审查'),

        h('div', { style: S.group },
          h('div', { style: S.groupTitle }, '联网动作'),
          h('div', null,
            h(Row, { name: '工具', hint: 'web_fetch、web_search、浏览器工具、带 URL 的第三方工具' },
              h(PolicySelect, { value: value.mode, onChange: next => set({ mode: next }) })),
            h(Row, { name: '命令行', hint: 'curl、wget、git clone、pnpm install 等' },
              h(PolicySelect, { value: value.shellMode, onChange: next => set({ shellMode: next }) })),
            h(Row, { name: '本机与局域网地址免询问', hint: '127.0.0.1、192.168.x 等' },
              h(Check, { value: value.allowLocal !== false, onChange: next => set({ allowLocal: next }) })),
          )),

        h('div', { style: S.group },
          h('div', { style: S.groupTitle }, '白名单'),
          h('div', null,
            h(Row, { name: '免问条目', hint: '一行一条：工具名、命令名、域名或 IP。例：web_fetch、curl、example.com、*.example.com、8.8.8.8' },
              h('textarea', {
                defaultValue: (value.allowlist || []).join('\n'),
                placeholder: 'web_fetch\ncurl\nexample.com\n*.example.com\n8.8.8.8',
                onBlur: event => set({
                  allowlist: event.target.value.split(/[\n,，]/).map(s => s.trim()).filter(Boolean),
                }),
                style: S.textarea,
              })),
          )),

        h('div', { style: S.group },
          h('div', { style: S.groupTitle }, '本会话覆盖'),
          h('div', null,
            h(Row, {
              name: '会话覆盖列表',
              hint: '在会话输入框旁点击「联网审查」开关可为本会话单独设置；这里是全部覆盖，删除后该会话恢复使用上面的默认配置。',
            },
              h('div', { style: { display: 'flex', flexDirection: 'column', gap: 6, alignItems: 'stretch' } },
                Object.keys(overrides).length === 0
                  ? h('div', { style: { fontSize: 12, opacity: 0.55 } }, '没有会话覆盖。')
                  : Object.entries(overrides).map(([id, ov]) => h('div', {
                    key: id,
                    style: { display: 'flex', alignItems: 'center', gap: 8, fontSize: 12 },
                  },
                    h('span', { style: { flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }, title: id },
                      id.slice(0, 12) + '…：工具 ' + labelOf(ov.mode) + ' · 命令行 ' + labelOf(ov.shellMode)),
                    h('button', {
                      type: 'button', style: S.select, onClick: () => set({ sessionId: id, override: null }),
                    }, '删除'),
                  )))),
          )),

        h('div', { style: S.group },
          h('div', { style: S.groupTitle }, '审批卡片'),
          h('div', null,
            h(Row, { name: '等待时间', hint: '卡片上写明本次时限' },
              h(Select, {
                value: String(value.askTimeoutMs ?? 30000),
                options: TIMEOUTS,
                onChange: next => set({ askTimeoutMs: Number(next) }),
              })),
            h(Row, { name: '超时后', hint: '倒计时结束仍未选择时执行' },
              h(Select, {
                value: value.onTimeout === 'allow' ? 'allow' : 'deny',
                options: TIMEOUT_ACTIONS,
                onChange: next => set({ onTimeout: next }),
              })),
            h(Row, { name: '显示 AI 用途自述', hint: '卡片展示模型联网前的说明' },
              h(Check, { value: value.purposes !== false, onChange: next => set({ purposes: next }) })),
          )),

        h('div', { style: S.group },
          h('div', { style: S.groupTitle }, '审计'),
          h('div', null,
            h(Row, { name: '记录审计日志', hint: '~/.dsh/net-consent/audit/，按天分文件' },
              h(Check, { value: value.audit !== false, onChange: next => set({ audit: next }) })),
            h(Row, { name: '保留天数', hint: '过期文件自动清理' },
              h(Select, {
                value: String(value.auditRetentionDays ?? 30),
                options: RETENTIONS,
                onChange: next => set({ auditRetentionDays: Number(next) }),
              })),
          )),

        error ? h('div', { style: S.warn }, '上次保存失败：' + error) : null,

        h('div', { style: S.footer },
          h('span', null,
            `本次运行：询问 ${stats.asked ?? 0} 次，放行 ${stats.allowed ?? 0} 次，拒绝 ${stats.denied ?? 0} 次。`),
          h('span', null, value.version ? 'v' + value.version : ''),
        ),
      )
    }

    return {
      inject: ['slots'],
      apply(ctx) {
        ctx.slots.inject('conversation.input.right', () => ctx.slots.register(
          { name: 'conversation.input.right', id: 'net-consent-toggle', order: 10 },
          ConsentToggle,
        ))
        ctx.slots.inject('settings.section', () => ctx.slots.register(
          { name: 'settings.section', id: 'net-consent', order: 50, label: '联网审查' },
          NetConsentSection,
        ))
      },
    }
  },
})
