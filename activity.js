/* The activity log describes the three local stages of this browser prototype. */
(() => {
  const duration = 1050
  const steps = [
    { kind: 'summary', name: '思考摘要', icon: '<path d="M5 4h10v11H7l-3 3V5a1 1 0 0 1 1-1Z"/><path d="M7 7h5m-5 3h4"/>' },
    { kind: 'skill', name: '梳理演示大纲', type: 'Skill', icon: '<rect x="3" y="3" width="13" height="14" rx="2"/><path d="M6 7h7M6 10h5m-5 3h4"/>' },
    { kind: 'mcp', name: '读取页面版式', type: 'MCP · 模板库', icon: '<rect x="2" y="4" width="16" height="12" rx="2"/><path d="M3 8h14m-9 0v7"/>' }
  ]
  const generationNames = ['思考摘要', '编排逐页内容', '匹配幻灯片版式']
  const chevron = '<path d="m7 4 6 6-6 6"/>'

  function node(tag, cls, text) {
    const element = document.createElement(tag)
    element.className = cls
    if (text !== undefined) element.textContent = text
    return element
  }
  function glyph(cls, paths) {
    const span = node('span', cls)
    span.setAttribute('aria-hidden', 'true')
    span.innerHTML = '<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round">' + paths + '</svg>'
    return span
  }

  function brief(message) {
    const source = message.subject
    const model = window.PPTContent.makeModel(source, message.defaults || {})
    const pages = message.defaults?.pages || source.match(/([0-9一二三四五六七八九十]+)\s*[页頁]/u)?.[1]
    const audience = message.defaults?.audience || source.match(/(?:面向|听众是|汇报给|讲给)([^的，。；\n]{1,18})/u)?.[1]?.trim()
    const conditions = []
    if (audience) conditions.push('面向' + audience)
    conditions.push(pages ? pages + ' 页' : '页数待确认')
    if (message.imageCount) conditions.push(message.imageCount + ' 张参考图')
    const imageOnly = Boolean(message.imageCount && !message.hasNote)
    return { model, imageOnly, topic: imageOnly ? '主题待确认' : model.topic, conditions: conditions.join(' · ') }
  }
  function buildOutline(context) {
    if (context.imageOnly) return '确认演示主题、整理参考图用途、补充内容重点'
    const model = context.model
    if (!/项目|进展|汇报|义乌|市场|产品|方案/.test(model.topic)) {
      return model.topic + '的背景、关键问题与行动建议'
    }
    const sections = [...new Set(model.slides.map(slide => slide.kicker))]
    return sections.length <= 5 ? sections.join('、') : sections.slice(0, 4).join('、') + '…'
  }
  function readLayouts(message, model) {
    const candidates = ['封面']
    if (model.pages > 1) candidates.push(message.imageCount ? '图文对照' : '要点列表')
    if (model.pages > 2) candidates.push('行动总结')
    return candidates.join('、')
  }
  function sectionLabel(model, index) {
    return '第 ' + (index + 1) + ' 页「' + model.slides[index].kicker + '」'
  }
  function composePagePlan(model) {
    return model.slides.map((slide, i) => (i + 1) + '. ' + slide.title).join('\n')
  }
  function matchSlideLayouts(model) {
    const theme = model.style === 'ink' ? '墨色商务' : '清爽蓝白'
    const parts = [theme + ' · 16:9 宽屏', '封面突出主题']
    if (model.slides.length > 1) parts.push('正文以标题、导语和要点分层')
    if (model.referenceImages?.length) parts.push('保留 ' + model.referenceImages.length + ' 张插图')
    return parts.join('，') + '。'
  }
  function generationDetails(model) {
    const count = model.slides.length
    const agenda = [sectionLabel(model, 0) + '点明主题']
    if (count > 2) agenda.push(sectionLabel(model, 1) + '展开主要内容')
    if (count > 1) agenda.push(sectionLabel(model, count - 1) + '收束讨论')
    const purpose = '为' + model.audience + '准备 ' + count + ' 页「' + model.topic + '」，重点讲清「' + model.focus + '」。'
    const summary = [['演示目标', purpose], ['页面安排', agenda.join('，') + '。']]
    if (model.supplement) summary.push(['补充要求', model.supplement])
    return [
      summary,
      [['输入', model.topic + ' · ' + model.focus + ' · ' + count + ' 页'], ['逐页标题', ''], ['技术详情', '本地模拟 · composePagePlan']],
      [['输入', '根据 ' + count + ' 页内容和已选模板安排页面。'], ['版式方案', ''], ['技术详情', '本地模拟 · matchSlideLayouts']]
    ]
  }
  function prepare(message) {
    const clock = message.clock
    if (message.phase === 'generation') {
      if (message.step >= 1 && !clock.outputs[1]) clock.outputs[1] = composePagePlan(message.model)
      if (message.step >= 2 && !clock.outputs[2]) clock.outputs[2] = matchSlideLayouts(message.model)
      return
    }
    if (!clock.brief) clock.brief = brief(message)
    const model = clock.brief.model
    if (message.step >= 1 && !clock.outputs[1]) clock.outputs[1] = buildOutline(clock.brief)
    if (message.step >= 2 && !clock.outputs[2]) clock.outputs[2] = readLayouts(message, model)
  }
  function detailsFor(message) {
    if (message.phase === 'generation') return generationDetails(message.model)
    const { topic, conditions, imageOnly } = message.clock.brief
    return [
      [['目标', imageOnly ? '结合参考图准备演示文稿，主题待确认。' : '围绕「' + topic + '」准备演示文稿。'], ['已知条件', conditions]],
      [['输入', topic + ' · ' + conditions], ['大纲草案', ''], ['技术详情', '本地模拟 · buildOutline']],
      [['输入', '根据大纲' + (message.imageCount ? '和参考图' : '') + '匹配候选版式。'], ['候选版式', ''], ['技术详情', '本地模拟 · readLayouts']]
    ]
  }

  // Elapsed time counts only the time a stage is running. Opening a replay,
  // waiting for a connection or pausing a task never starts a stopwatch.
  function timing(step = 0, replay = false) {
    return {
      elapsed: steps.map((_, i) => (i < step ? duration : 0)),
      runningAt: null, runningStep: null, ticker: 0, view: null, outputs: {}, brief: null, replay
    }
  }
  function elapsed(clock, i) {
    return clock.elapsed[i] + (clock.runningStep === i ? Math.max(0, performance.now() - clock.runningAt) : 0)
  }
  function freeze(message) {
    const clock = message.clock
    if (!clock || clock.runningStep === null) return
    clock.elapsed[clock.runningStep] = elapsed(clock, clock.runningStep)
    clock.runningStep = clock.runningAt = null
    clearInterval(clock.ticker)
    clock.ticker = 0
  }
  function begin(message) {
    prepare(message)
    const clock = message.clock
    freeze(message)
    clock.runningStep = message.step
    clock.runningAt = performance.now()
    clock.ticker = setInterval(() => {
      if (!document.hidden && clock.view?.root.isConnected) clock.view.paintTime()
    }, 200)
    return Math.max(0, duration - clock.elapsed[message.step])
  }
  function rowState(message, index, interrupted) {
    if (message.done || index < message.step) return 'done'
    if (index > message.step) return 'pending'
    return message.paused || interrupted ? 'paused' : 'running'
  }
  const detailRefresh = new WeakMap()
  const pendingDetails = new Set()
  let detailFrame = 0
  let detailId = 0

  function queueDetail(content) {
    pendingDetails.add(content)
    if (detailFrame) return
    detailFrame = requestAnimationFrame(() => {
      detailFrame = 0
      for (const item of pendingDetails) detailRefresh.get(item)?.()
      pendingDetails.clear()
    })
  }
  const detailObserver = new ResizeObserver(entries => {
    for (const entry of entries) queueDetail(entry.target)
  })
  function refreshVisibleDetails() {
    for (const item of document.querySelectorAll('.activity-log[open] .activity-step[open] .activity-detail-content')) queueDetail(item)
  }
  document.fonts?.ready.then(refreshVisibleDetails)
  document.fonts?.addEventListener('loadingdone', refreshVisibleDetails)

  function limitDetail(root, row, detail, content) {
    const viewport = node('div', 'activity-detail-viewport')
    viewport.id = 'activity-detail-' + (++detailId)
    const toggle = node('button', 'activity-detail-toggle', '展开')
    toggle.type = 'button'
    toggle.hidden = true
    toggle.setAttribute('aria-controls', viewport.id)
    toggle.setAttribute('aria-expanded', 'false')
    let expanded = false
    let cutoff = 0

    function syncToggle() {
      viewport.style.maxHeight = cutoff && !expanded ? cutoff + 'px' : ''
      toggle.textContent = expanded ? '收起' : '展开'
      toggle.setAttribute('aria-expanded', String(expanded))
    }
    function measure() {
      if (!content.isConnected || !root.open || !row.open) return
      const natural = content.getBoundingClientRect()
      if (!natural.width || !natural.height) return
      let lines = 0
      let fifthBottom = 0
      for (const line of content.children) {
        const box = line.getBoundingClientRect()
        const lineHeight = parseFloat(getComputedStyle(line).lineHeight)
        // Each grid row contains plain text in two baseline-aligned columns.
        // Its natural block height records the wrapped line boxes of the taller one.
        const count = Math.max(1, Math.round(box.height / lineHeight))
        if (lines < 5 && lines + count >= 5) {
          fifthBottom = box.top - natural.top + box.height * (5 - lines) / count
        }
        lines += count
        if (lines > 5) break
      }
      cutoff = lines > 5 ? fifthBottom : 0
      if (!cutoff && document.activeElement === toggle) {
        row.querySelector(':scope > summary').focus({ preventScroll: true })
      }
      toggle.hidden = !cutoff
      syncToggle()
    }
    toggle.addEventListener('click', () => {
      expanded = !expanded
      syncToggle()
    })
    viewport.append(content)
    detail.append(viewport, toggle)
    detailRefresh.set(content, measure)
    detailObserver.observe(content)
    const queue = () => queueDetail(content)
    root.addEventListener('toggle', queue)
    row.addEventListener('toggle', queue)
    queue()
    return queue
  }
  function mount(container, message) {
    const generation = message.phase === 'generation'
    const root = node('details', 'activity-log')
    if (generation) root.dataset.phase = 'generation'
    root.open = !message.done || Boolean(message.showActivity)
    const summary = node('summary', 'activity-summary')
    const meta = node('span', 'activity-meta')
    const heading = node('span', 'activity-heading', generation ? '正在思考' : '处理记录')
    summary.append(heading, meta, glyph('activity-chevron', chevron))
    const rail = node('div', 'activity-rail')
    prepare(message)
    const info = detailsFor(message)
    const rows = steps.map((step, index) => {
      const row = node('details', 'activity-step')
      row.dataset.kind = step.kind
      row.open = generation ? index === 0 : Boolean(message.showActivity && index !== 1)
      const label = node('summary', 'activity-step-summary')
      const state = node('span', 'activity-state')
      const time = node('span', 'activity-time')
      label.append(glyph('activity-icon', step.icon), node('span', 'activity-name', generation ? generationNames[index] : step.name))
      if (step.type) label.append(node('span', 'activity-type', step.type))
      label.append(state, time, glyph('activity-chevron', chevron))
      const details = node('div', 'activity-detail')
      const content = node('div', 'activity-detail-content')
      const lines = info[index].map(([key, value]) => {
        const line = node('div', 'activity-detail-row')
        const output = node('span', 'activity-detail-value', value)
        line.append(node('span', 'activity-detail-label', key), output)
        content.append(line)
        return output
      })
      const refreshDetail = limitDetail(root, row, details, content)
      row.append(label, details); rail.append(row)
      return { row, state, time, lines, refreshDetail }
    })
    root.append(summary, rail); container.append(root)
    const clock = message.clock
    let wasDone = Boolean(message.done)
    const formatDuration = n => (n / 1000).toFixed(1) + ' 秒'
    function paintTime() {
      let total = 0
      const calls = Object.keys(clock.outputs).length
      for (const [index, item] of rows.entries()) {
        const hasStarted = item.row.dataset.state !== 'pending'
        const ms = elapsed(clock, index)
        total += ms
        item.time.textContent = hasStarted ? formatDuration(ms) : ''
      }
      meta.textContent = calls + ' 次调用 · ' + formatDuration(total)
    }
    const view = {
      root, paintTime,
      update(interrupted) {
        prepare(message)
        if (generation) {
          heading.textContent = message.done ? '思考已完成' : message.paused || interrupted ? '思考已暂停' : '正在思考'
          root.dataset.state = message.done ? 'done' : message.paused || interrupted ? 'paused' : 'running'
        }
        for (const [i, item] of rows.entries()) {
          const state = rowState(message, i, interrupted)
          item.row.dataset.state = state
          item.state.textContent = { pending: '等待', running: '进行中', done: '已完成', paused: '已暂停' }[state]
          if (i > 0) {
            const output = state === 'done' ? clock.outputs[i] : state === 'running' ? '正在准备结果…' : '尚无结果'
            const technical = info[i][2][1] + (clock.replay ? ' · 示例计时' : ' · 仅累计运行时长')
            if (item.lines[1].textContent !== output || item.lines[2].textContent !== technical) {
              item.lines[1].textContent = output
              item.lines[2].textContent = technical
              item.refreshDetail()
            }
          }
        }
        if (!wasDone && message.done && !message.showActivity) {
          const focusInside = root.contains(document.activeElement)
          root.open = false
          if (focusInside) summary.focus({ preventScroll: true })
        }
        wasDone = Boolean(message.done)
        paintTime()
      }
    }
    clock.view = view
    return view
  }
  window.PPTActivity = { count: steps.length, timing, begin, freeze, mount }
})()
