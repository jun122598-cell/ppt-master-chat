(() => {
  function initializeChat() {
    const byId = id => document.getElementById(id)
    const form = byId('composer')
    const prompt = byId('prompt')
    const historyList = byId('history')
    const attachments = byId('attachments')
    const messages = byId('messages')
    const imageInput = byId('image-input')
    const menu = byId('menu-toggle')
    const send = byId('send')
    const sendIcon = send.innerHTML
    const content = window.PPTContent
    const stages = ['processing', 'long', 'questions', 'writing', 'complete', 'activity']
    const activity = window.PPTActivity
    const issueTypes = ['send-failed', 'network-error', 'unavailable']
    const contextCapacity = 1049000
    const sampleStartingTokens = Math.round(contextCapacity * .7)
    const networked = /^(https?):$/.test(location.protocol)
    let online = !networked || navigator.onLine
    let failedNetworkCheck = false
    let pendingRefresh = null
    const newDraft = () => ({ text: '', images: [] })
    let emptyDraft = newDraft()
    let active = null
    let sequence = 0
    let compositionEndedAt = -Infinity
    let follow = true
    let scrollFrame = 0
    let previewKey = ''
    let imageDemo = ''
    let imageDraft = newDraft()
    const conversations = []
    const examples = new Map()

    function element(tag, cls, text) {
      const node = document.createElement(tag)
      node.className = cls
      if (text !== undefined) node.textContent = text
      return node
    }

    function button(cls, label, action) {
      const node = element('button', cls, label)
      node.type = 'button'
      node.addEventListener('click', action)
      return node
    }

    const icons = {
      copy: '<rect x="8" y="8" width="12" height="13" rx="2"/><path d="M15 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/>',
      edit: '<path d="m4 15-1 6 6-1L20 9l-5-5L4 15Zm8-8 5 5"/>',
      retry: '<path d="M20 10a8 8 0 1 0-2 8M20 4v6h-6"/>',
      check: '<path d="m4 12 5 5L20 6"/>',
      stop: '<rect x="6" y="6" width="12" height="12" rx="2.5" fill="currentColor" stroke="none"/>'
    }
    function icon(key) {
      return '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">' + icons[key] + '</svg>'
    }

    function actionButton(key, label, action) {
      const node = button('message-action', '', action)
      node.innerHTML = icon(key)
      node.title = label
      node.setAttribute('aria-label', label)
      return node
    }

    function createConversation(title, isExample = false) {
      return { id: 'chat-' + ++sequence, title, stage: 'long', messages: [], draft: newDraft(), job: null, issue: null, model: null, preview: false, scrollTop: null, initialUsageEstimate: isExample ? null : 0 }
    }
    const draft = () => active?.draft || (imageDemo === 'images-draft' ? imageDraft : emptyDraft)
    const generating = c => Boolean(c?.job && !c.job.paused && !c.issue)
    function add(c, kind, fields = {}) {
      const msg = { kind, ...fields }
      if (kind !== 'user') msg.replyGroup = msg.replyOwner?.replyGroup || c.id + '-reply-' + (c.messages.length + 1)
      c.messages.push(msg)
      return msg
    }
    function setSidebar(open) {
      document.body.classList.toggle('sidebar-open', open)
      menu?.setAttribute('aria-expanded', String(open))
    }
    function updateComposer() {
      const text = prompt.value
      const busy = generating(active)
      form.classList.toggle('has-text', text.length > 0)
      form.classList.toggle('has-content', Boolean(text || draft().images.length))
      if (send.classList.contains('is-stop') !== busy) {
        send.classList.toggle('is-stop', busy)
        send.innerHTML = busy ? icon('stop') : sendIcon
      }
      send.setAttribute('aria-label', busy ? '停止生成' : '发送')
      send.title = busy ? '停止生成' : '发送'
      send.disabled = Boolean(active?.issue) || !busy && ((!text.trim() && !draft().images.length) || draft().images.some(image => image.pending))
    }
    function renderAttachments() {
      attachments.replaceChildren()
      const images = draft().images
      attachments.hidden = !images.length
      for (const image of images) {
        const item = element('div', 'attachment')
        const preview = element('img', 'attachment-image')
        preview.src = image.url
        preview.alt = image.name
        const open = button('attachment-open', '', () => window.PPTImages?.open(images, images.indexOf(image), open))
        open.setAttribute('aria-label', '查看图片 ' + image.name)
        open.append(preview)
        const remove = button('remove-attachment', '', () => {
          const index = images.indexOf(image)
          if (index < 0) return
          images.splice(index, 1)
          // A reused image can still belong to a message in this conversation.
          if (!conversations.some(c => c.messages.some(m => m.images?.includes(image)))) URL.revokeObjectURL(image.url)
          renderAttachments()
          updateComposer()
          const next = attachments.children[Math.min(index, images.length - 1)]
          const focusTarget = next?.querySelector('.attachment-open') || prompt
          focusTarget.focus({ preventScroll: true })
        })
        remove.innerHTML = '<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="m4 4 8 8m0-8-8 8" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>'
        remove.setAttribute('aria-label', '移除图片 ' + image.name)
        item.append(open, remove)
        attachments.append(item)
      }
    }
    function setDraftText(value) {
      prompt.value = value
      prompt.dispatchEvent(new Event('input', { bubbles: true }))
    }
    function scrollLatest(force = false) {
      if (force) follow = true
      if (!follow) return
      cancelAnimationFrame(scrollFrame)
      scrollFrame = requestAnimationFrame(() => {
        if (follow) messages.scrollTop = messages.scrollHeight
        updateBackButton()
      })
    }
    function nearBottom() {
      return messages.scrollHeight - messages.clientHeight - messages.scrollTop < 58
    }
    function updateBackButton() {
      const back = byId('back-to-latest')
      if (back) back.hidden = !active || nearBottom()
    }
    messages.addEventListener('scroll', () => {
      follow = nearBottom()
      if (active) active.scrollTop = messages.scrollTop
      updateBackButton()
    }, { passive: true })
    byId('back-to-latest')?.addEventListener('click', () => scrollLatest(true))

    function usage(c) {
      let chars = 0
      for (const message of c?.messages || []) {
        const value = message.text || (message.kind === 'writing' ? '' : message.node?.querySelector('.assistant-content')?.innerText) || ''
        chars += value.length
        if (message.kind === 'writing') chars += message.limit || 0
      }
      const estimate = Math.ceil(chars * 0.85)
      // Preloaded messages are already included in the example's starting usage.
      if (c) c.initialUsageEstimate ??= estimate
      const tokens = sampleStartingTokens + estimate - (c?.initialUsageEstimate ?? 0)
      const percentage = tokens / contextCapacity * 100
      if (byId('usage')) byId('usage').textContent = percentage > 0 && percentage < 1 ? '<1%' : Math.min(100, Math.round(percentage)) + '%'
      if (byId('used-tokens')) byId('used-tokens').textContent = tokens.toLocaleString('en-US')
      if (byId('message-count')) byId('message-count').textContent = String((c?.messages || []).length)
      byId('usage-button')?.style.setProperty('--usage-percent', Math.min(100, percentage) + '%')
    }

    function renderHistory() {
      historyList.replaceChildren()
      for (const c of conversations) {
        const row = button('history-item', '', () => select(c))
        row.dataset.id = c.id
        row.classList.toggle('active', active === c)
        if (active === c) row.setAttribute('aria-current', 'true')
        row.append(element('span', 'history-title', c.title))
        if (generating(c)) {
          const indicator = element('span', 'progress-indicator')
          indicator.setAttribute('role', 'img')
          indicator.setAttribute('aria-label', '正在生成')
          row.append(indicator)
        }
        historyList.append(row)
      }
    }

    function renderPreview(force = false) {
      const panel = byId('preview-panel')
      const visible = Boolean(active?.preview && active.model && panel)
      document.body.classList.toggle('has-preview', visible)
      if (!panel) return
      panel.hidden = !visible
      if (!visible) { previewKey = ''; return }
      const c = active
      const key = c.id + '-' + c.modelVersion
      if (!force && previewKey === key) return
      previewKey = key
      const header = element('div', 'preview-heading')
      const close = button('preview-close', '×', () => {
        c.preview = false
        renderPreview()
        const open = messages.querySelector('.preview-open, .ppt-file-preview')
        open?.focus({ preventScroll: true })
      })
      close.id = 'close-preview'
      close.title = '收起预览'
      close.setAttribute('aria-label', '收起预览')
      header.append(element('span', 'preview-label', '文稿预览'), close)
      const body = element('div', 'preview-body')
      panel.replaceChildren(header, body)
      content.mountPreview(body, c.model)
    }
    function openPreview(c, model) {
      c.preview = true
      if (c.model !== model) { c.model = model; c.modelVersion = (c.modelVersion || 0) + 1 }
      renderPreview(true)
    }

    function renderNotice() {
      const notice = byId('conversation-notice')
      if (!notice) return
      const kind = active?.issue?.kind || (!online ? 'network-error' : '')
      const action = byId('issue-action')
      const labels = { 'send-failed': '消息发送失败', unavailable: '服务暂时不可用', 'network-error': '无网络，请检查连接' }
      if (!kind) {
        notice.hidden = true
        delete notice.dataset.issue
        action.hidden = true
        return
      }
      notice.dataset.issue = kind
      const connectionHint = online ? '连接未恢复，请稍后刷新' : '仍无网络，请检查连接'
      byId('issue-copy').textContent = failedNetworkCheck ? connectionHint : labels[kind]
      action.textContent = kind === 'network-error' ? '刷新' : '重试'
      action.hidden = false
      action.disabled = kind === 'network-error' && pendingRefresh?.conversation === active
      notice.hidden = false
    }
    function chrome() {
      document.body.dataset.stage = (imageDemo === 'images-draft' && !active) || (imageDemo === 'images-sent' && active?.stage === 'processing') ? imageDemo : active?.stage || 'home'
      if (active?.issue) document.body.dataset.stage = active.issue.kind
      document.body.classList.toggle('has-conversation', Boolean(active))
      document.body.classList.toggle('is-generating', generating(active))
      byId('intro').hidden = Boolean(active)
      messages.hidden = !active
      if (byId('conversation-title')) byId('conversation-title').textContent = active?.title || ''
      renderPreview()
      renderNotice()
      updateComposer()
      usage(active)
    }

    function copyText(text, node) {
      const done = () => {
        node.innerHTML = icon('check')
        node.setAttribute('aria-label', '已复制')
        setTimeout(() => { node.innerHTML = icon('copy'); node.setAttribute('aria-label', '复制') }, 1200)
      }
      function fallback() {
        const field = document.createElement('textarea')
        field.value = text
        field.style.cssText = 'position:fixed;left:-10000px;top:0'
        document.body.append(field)
        field.select()
        const ok = document.execCommand('copy')
        field.remove()
        node.focus({ preventScroll: true })
        if (ok) done()
      }
      if (navigator.clipboard?.writeText) navigator.clipboard.writeText(text).then(done, fallback)
      else fallback()
    }

    function addActions(c, m, node, body) {
      const actions = element('div', 'message-actions')
      if (m.kind !== 'user' || m.text) {
        const copy = actionButton('copy', '复制', () => copyText(m.text || body.innerText, copy))
        actions.append(copy)
      }
      if (m.kind === 'user') actions.append(actionButton('edit', '修改并重新发送', () => {
        c.draft.images = [...(m.images || [])]
        setDraftText(m.text)
        renderAttachments()
        prompt.focus()
      }))
      if (m.kind === 'file') actions.append(actionButton('retry', '重新生成', () => {
        if (c !== active || c.issue || c.job) return
        dispatch(c, () => startWriting(c, m.model))
      }))
      node.append(actions)
    }
    function syncAvatar(c, m) {
      const owner = m.replyOwner || m
      const avatar = owner.node?.querySelector(':scope > .assistant-avatar')
      if (!avatar) return
      const current = c.job?.message
      const running = generating(c) && (current.replyOwner || current) === owner
      avatar.classList.toggle('is-thinking', running && current.kind === 'processing')
      avatar.classList.toggle('is-writing', running && current.kind === 'writing')
    }
    function renderMessage(c, m, rebuild = false) {
      if (m.node && !rebuild) return m.node
      const isUser = m.kind === 'user'
      const interrupted = Boolean(c.issue && c.job?.message === m)
      const working = !m.done && !m.paused && !interrupted
      const node = m.node || element('article', 'message ' + (isUser ? 'message-user' : 'message-assistant'))
      node.dataset.kind = m.kind
      if (m.replyGroup) node.dataset.replyGroup = m.replyGroup
      node.classList.toggle('message-continuation', Boolean(m.replyOwner))
      if (m.phase) node.dataset.phase = m.phase
      if (m.kind === 'processing' && m.activityView) {
        syncAvatar(c, m)
        m.activityView.update(interrupted)
        m.resumeButton.hidden = !m.paused || interrupted || c.job?.message !== m
        return node
      }
      node.replaceChildren()
      m.node = node
      if (!isUser && !m.replyOwner) {
        const avatar = element('span', 'assistant-avatar')
        const image = element('img', 'assistant-avatar-image')
        image.src = './ppt-icon.png'
        image.alt = 'AI PPT 大师'
        avatar.append(image)
        node.append(avatar)
      }
      if (!isUser) syncAvatar(c, m)
      const body = element('div', isUser ? 'user-content' : 'assistant-content')
      node.append(body)
      if (m.kind === 'user' || m.kind === 'text') {
        if (m.images?.length) {
          const gallery = element('div', 'user-media')
          for (const [index, image] of m.images.entries()) {
            const tile = button('media-tile', '', () => window.PPTImages?.open(m.images, index, tile))
            tile.setAttribute('aria-label', '查看图片 ' + image.name)
            const preview = element('img', 'message-image')
            preview.src = image.url; preview.alt = image.name
            preview.addEventListener('load', () => { if (active === c) scrollLatest() }, { once: true })
            tile.append(preview)
            gallery.append(tile)
          }
          body.append(gallery)
        }
        if (m.text) {
          const text = element('div', 'message-text')
          if (isUser) text.textContent = m.text
          else {
            for (const block of m.text.split('\n\n')) {
              if (block.startsWith('## ')) text.append(element('h3', 'reply-heading', block.slice(3)))
              else text.append(element('p', 'reply-paragraph', block))
            }
          }
          body.append(text)
        }
        addActions(c, m, node, body)
      } else if (m.kind === 'processing') {
        if (m.acknowledgement) body.append(element('p', 'thinking-copy', m.acknowledgement))
        else if (!m.historyOnly) {
          const intro = m.imageCount ? '收到 ' + m.imageCount + ' 张参考图' + (m.hasNote ? '和你的说明' : '') + '。我会先整理演示要求，再和你确认内容方向。' : '我会先梳理汇报目标，再整理每一页的重点。'
          body.append(element('p', 'thinking-copy', intro))
        }
        m.activityView = activity.mount(body, m)
        m.activityView.update(interrupted)
        m.resumeButton = button('continue-action', m.phase === 'generation' ? '继续生成' : '继续处理', () => resume(c))
        m.resumeButton.hidden = !m.paused || interrupted || c.job?.message !== m
        body.append(m.resumeButton)
      } else if (m.kind === 'questions') {
        m.questionCard = content.mountQuestions(body, m.subject, text => answerQuestion(c, m, text), m.answers || {})
        if (m.answered) m.questionCard.lock(m.answerText ?? m.answers.focus)
      } else if (m.kind === 'writing') {
        const card = element('div', 'draft-card')
        const head = element('div', 'draft-heading')
        head.append(element('span', 'draft-label', (m.done || interrupted) ? '演示文稿正文' : m.paused ? '已暂停生成' : '正在撰写演示文稿'),
          button('preview-open', '预览', () => openPreview(c, m.model)))
        card.append(head)
        m.output = element('div', 'draft-output')
        card.append(m.output)
        content.mountDraft(m.output, m.model, m.limit)
        if (working) card.append(element('span', 'stream-caret'))
        if (m.paused && !interrupted && c.job?.message === m) card.append(button('continue-action', '继续生成', () => resume(c)))
        body.append(card)
        if (m.done) addActions(c, m, node, body)
      } else if (m.kind === 'file') {
        const summary = element('div', 'completion-copy')
        summary.append(element('p', 'completion-text', '《' + m.model.topic + '》已完成，共 ' + m.model.pages + ' 页。文稿围绕“' + m.model.focus + '”展开，主要内容如下。'))
        const outline = element('ol', 'completion-outline')
        const slides = m.model.slides
        const summarySlides = slides.length > 6 ? [...slides.slice(0, 4), slides[slides.length - 1]] : slides
        for (const slide of summarySlides) outline.append(element('li', 'completion-item', slide.title))
        summary.append(outline)
        const file = element('div', 'file-result')
        content.mountFile(file, m.model, () => openPreview(c, m.model))
        body.append(summary, file)
        addActions(c, m, node, body)
      }
      return node
    }

    function display(c, forceLatest = false) {
      if (c !== active) return
      const readingPosition = messages.scrollTop
      const nodes = (c?.messages || []).map(m => renderMessage(c, m))
      const existing = Array.from(messages.children)
      if (existing.every((node, index) => node === nodes[index])) {
        messages.append(...nodes.slice(existing.length))
      } else messages.replaceChildren(...nodes)
      chrome()
      if (!follow && !forceLatest) messages.scrollTop = readingPosition
      if (forceLatest) scrollLatest(true)
      else scrollLatest()
    }
    function select(c, keepHash = false) {
      cancelAnimationFrame(scrollFrame)
      if (active) active.scrollTop = messages.scrollTop
      if (active !== c) failedNetworkCheck = false
      active = c
      if (!keepHash) {
        imageDemo = ''
        if (location.hash) window.history.replaceState(null, '', location.pathname + location.search)
      }
      setSidebar(false)
      if (c?.job && !online && !c.job.paused && !c.issue) interruptJob(c)
      if (c?.job?.awaitingView && !c.issue) {
        const job = c.job
        job.awaitingView = false
        job.timer = setTimeout(() => { if (c.job === job && !job.paused) schedule(c) }, 12000)
      }
      setDraftText(draft().text)
      renderAttachments()
      follow = c?.scrollTop == null
      renderHistory()
      display(c)
      if (c?.scrollTop != null) {
        messages.scrollTop = c.scrollTop
        follow = nearBottom()
      }
      updateBackButton()
    }

    function recordIssue(c, kind, run) {
      if (c.issue) return
      c.issue = { kind, run }
      if (c === active) failedNetworkCheck = false
      if (c.job?.message.node) renderMessage(c, c.job.message, true)
      renderHistory()
      display(c)
    }
    function dispatch(c, run) {
      if (c !== active || c.issue || generating(c)) return
      if (networked && !navigator.onLine) disconnect()
      if (online) run()
      else recordIssue(c, 'send-failed', run)
    }
    function interruptJob(c) {
      if (!c.job || c.issue) return
      clearTimeout(c.job.timer)
      activity.freeze(c.job.message)
      c.job.awaitingView = false
      recordIssue(c, 'network-error', () => {
        renderMessage(c, c.job.message, true)
        schedule(c)
      })
    }
    function recover(c) {
      const issue = c?.issue
      if (!issue || !online) return
      c.issue = null
      clearTimeout(issue.simulationTimer)
      issue.run()
      renderHistory()
      display(c)
    }
    function disconnect() {
      if (!networked || !online) return
      online = false
      failedNetworkCheck = false
      for (const c of conversations) {
        if (generating(c) && (!c.job.awaitingView || c === active)) interruptJob(c)
      }
      renderNotice()
    }
    function reconnect() {
      online = true
      failedNetworkCheck = false
      for (const c of conversations) if (c.issue?.kind === 'network-error' && c.job && !c.job.paused) recover(c)
      renderNotice()
    }
    async function refreshConnection() {
      const c = active
      const issue = c?.issue
      if (pendingRefresh?.conversation === c) return
      pendingRefresh?.controller.abort()
      if (issue?.simulationTimer) {
        clearTimeout(issue.simulationTimer)
        issue.simulationTimer = null
      }
      const controller = new AbortController()
      const request = { conversation: c, controller }
      pendingRefresh = request
      renderNotice()
      const timeout = setTimeout(() => controller.abort(), 5000)
      let reachable = !networked
      try {
        if (networked && navigator.onLine) {
          // Keep the conversation in place while checking that the LAN page responds.
          const response = await fetch(location.href, { method: 'HEAD', cache: 'no-store', signal: controller.signal })
          reachable = response.ok
        }
      } catch {
        reachable = false
      } finally {
        clearTimeout(timeout)
      }
      if (pendingRefresh !== request) return
      pendingRefresh = null
      if (active === c && c?.issue === issue) {
        failedNetworkCheck = !reachable || (networked && !navigator.onLine)
        if (!failedNetworkCheck) {
          if (!online) reconnect()
          if (issue && c.issue === issue) recover(c)
          else display(c)
        }
      }
      renderNotice()
    }
    byId('issue-action')?.addEventListener('click', () => {
      if (byId('conversation-notice').dataset.issue === 'network-error') {
        refreshConnection()
        return
      }
      const c = active
      const issue = c?.issue
      if (networked && !navigator.onLine) {
        if (online) disconnect()
        failedNetworkCheck = true
        renderNotice()
        return
      }
      if (!online) reconnect()
      if (issue && c.issue === issue) recover(c)
      else renderNotice()
    })
    window.addEventListener('offline', disconnect)
    window.addEventListener('online', () => { if (networked) reconnect() })

    function createJob(c, kind, message, snapshot) {
      if (c.job) clearTimeout(c.job.timer)
      c.job = { kind, message, paused: false, timer: 0, awaitingView: snapshot }
      c.stage = message.phase === 'generation' ? 'writing' : kind
      if (!snapshot) schedule(c)
    }
    function schedule(c) {
      const j = c.job
      if (!j || j.paused || c.issue) return
      if (!online) { interruptJob(c); return }
      clearTimeout(j.timer)
      const delay = j.kind === 'processing' ? activity.begin(j.message) : 115
      j.timer = setTimeout(() => {
        if (c.job !== j || j.paused || c.issue) return
        if (!online) { interruptJob(c); return }
        const m = j.message
        if (j.kind === 'processing') {
          activity.freeze(m)
          m.step++
          if (m.step >= activity.count) {
            c.job = null
            m.done = true
            renderMessage(c, m, true)
            if (m.phase === 'generation') {
              beginDraft(c, m.model, false, m)
              return
            }
            c.stage = 'questions'
            add(c, 'questions', { subject: m.subject, answers: m.defaults, replyOwner: m })
            renderHistory()
            display(c)
            return
          }
          if (m.node) renderMessage(c, m, true)
        } else {
          m.limit = Math.min(m.total, m.limit + Math.max(12, Math.ceil(m.total / 60)))
          if (m.output) content.mountDraft(m.output, m.model, m.limit)
          if (m.limit >= m.total) {
            c.job = null
            c.stage = 'complete'
            m.done = true
            renderMessage(c, m, true)
            add(c, 'file', { model: m.model, replyOwner: m.replyOwner || m })
            renderHistory()
            display(c)
            return
          }
        }
        if (active === c) { scrollLatest(); usage(c) }
        schedule(c)
      }, delay)
    }
    function pause(c) {
      if (!c?.job || c.job.paused || c.issue) return
      clearTimeout(c.job.timer)
      activity.freeze(c.job.message)
      c.job.paused = c.job.message.paused = true
      renderMessage(c, c.job.message, true)
      renderHistory()
      chrome()
      scrollLatest()
    }
    function resume(c) {
      if (!c.job?.paused || c.issue || c !== active) return
      c.job.paused = c.job.message.paused = false
      if (!online) { interruptJob(c); return }
      renderMessage(c, c.job.message, true)
      renderHistory()
      chrome()
      schedule(c)
    }
    function abandon(c) {
      if (!c?.job) return
      const m = c.job.message
      clearTimeout(c.job.timer)
      activity.freeze(m)
      c.job = null
      m.paused = true
      if (m.node) renderMessage(c, m, true)
    }
    function makeModel(c, subject, answers) {
      const model = content.makeModel(subject, answers)
      const userMessages = c.messages.filter(m => m.kind === 'user')
      const instructions = [subject, ...userMessages.map(m => m.text), answers.supplement || ''].filter(Boolean)
      let embed = false
      for (const instruction of instructions) {
        for (const phrase of instruction.split(/[，。；,;\n]/)) {
          const image = /图|照片|素材|附件/.test(phrase)
          const insert = /插入|插图|嵌入|放[进入到在]|加[进到入]|作为.{0,8}(封面|配图|插图|背景)|用.{0,5}(作|做).{0,6}(封面|配图|插图|背景)/.test(phrase)
          if (image && insert) embed = !/(?:别|不要|不用|无需|不必|不需要|不应|禁止)/.test(phrase)
          if (image && /仅供参考|只(?:用)?作(?:为)?参考/.test(phrase)) embed = false
        }
      }
      if (embed) {
        const files = userMessages.flatMap(m => m.images || [])
        model.referenceImages = [...new Map(files.map(image => [image.url, image])).values()].map(({url, name}) => ({url, name}))
      }
      return model
    }
    function answerQuestion(c, question, text, images = []) {
      if (c !== active || c.job || c.issue || question.answered) return
      const defaults = question.questionCard.defaults
      const answers = { ...defaults, focus: text || defaults.focus }
      question.answered = true
      question.answers = answers
      question.answerText = text
      question.questionCard.lock(text)
      add(c, 'user', { text, images })
      const model = makeModel(c, question.subject, answers)
      const acknowledgement = images.length ? '收到 ' + images.length + ' 张参考图' + (text ? '和你的说明' : '') + '，我会按已确认的方向整理文稿。' : ''
      dispatch(c, () => startWriting(c, model, false, acknowledgement))
      prompt.focus({ preventScroll: true })
    }
    function generationRecord(c, model, step, snapshot, done = false) {
      const images = c.messages.filter(m => m.kind === 'user').flatMap(m => m.images || [])
      return add(c, 'processing', {
        phase: 'generation', model, subject: model.prompt, defaults: model, step, done,
        imageCount: new Set(images.map(image => image.url)).size, hasNote: true,
        historyOnly: true, clock: activity.timing(step, snapshot)
      })
    }
    function startWriting(c, model, snapshot = false, acknowledgement = '') {
      abandon(c)
      c.preview = false
      c.model = model
      c.modelVersion = (c.modelVersion || 0) + 1
      const record = generationRecord(c, model, snapshot ? 1 : 0, snapshot)
      record.acknowledgement = acknowledgement
      createJob(c, 'processing', record, snapshot)
      if (active === c) { renderHistory(); display(c, true) }
    }
    function beginDraft(c, model, snapshot = false, replyOwner = null) {
      const total = content.draftLength(model)
      const m = add(c, 'writing', { replyOwner, model, total, limit: snapshot ? Math.round(total * .28) : 0 })
      createJob(c, 'writing', m, snapshot)
      if (active === c) { renderHistory(); display(c) }
    }
    function startProcessing(c, subject, snapshot = false, defaults) {
      c.preview = false
      const user = c.messages.findLast(m => m.kind === 'user')
      const step = snapshot ? 1 : 0
      const m = add(c, 'processing', { subject, defaults, imageCount: user?.images?.length || 0, hasNote: Boolean(user?.text), step, clock: activity.timing(step, snapshot) })
      createJob(c, 'processing', m, snapshot)
    }
    function addImages(files) {
      const images = draft().images
      let skipped = 0
      for (const file of files) {
        if (!file.type.startsWith('image/')) { skipped++; continue }
        const image = { url: URL.createObjectURL(file), name: file.name || '图片', pending: true }
        images.push(image)
        const check = new Image()
        check.onload = () => { image.pending = false; if (draft().images === images) updateComposer() }
        check.onerror = () => {
          const at = images.indexOf(image)
          if (at === -1) return
          images.splice(at, 1)
          URL.revokeObjectURL(image.url)
          if (draft().images === images) {
            renderAttachments(); updateComposer()
            window.PPTImages?.notify('这张图片无法预览，请尝试 PNG 或 JPEG 格式。')
          }
        }
        check.src = image.url
      }
      if (skipped) window.PPTImages?.notify(skipped === files.length ? '仅支持添加图片。' : '已添加图片，其他文件已跳过。')
      renderAttachments()
      updateComposer()
    }

    byId('new-chat').addEventListener('click', () => {
      if (!active) {
        for (const image of emptyDraft.images) URL.revokeObjectURL(image.url)
        emptyDraft = newDraft()
      }
      select(null)
      prompt.focus({ preventScroll: true })
    })
    prompt.addEventListener('input', () => { draft().text = prompt.value; updateComposer() })
    prompt.addEventListener('compositionend', () => { compositionEndedAt = performance.now() })
    prompt.addEventListener('keydown', e => {
      if (e.key !== 'Enter' || e.shiftKey || e.isComposing || e.keyCode === 229 || performance.now() - compositionEndedAt < 40) return
      e.preventDefault()
      if (!e.repeat && !generating(active)) form.requestSubmit()
    })
    byId('add-image').addEventListener('click', () => imageInput.click())
    imageInput.addEventListener('change', () => { addImages(imageInput.files); imageInput.value = ''; prompt.focus({ preventScroll: true }) })
    form.addEventListener('paste', e => {
      if (e.clipboardData?.files.length) { e.preventDefault(); addImages(e.clipboardData.files) }
    })
    let dragDepth = 0
    function clearDrag() { dragDepth = 0; form.classList.remove('is-dragging') }
    form.addEventListener('dragenter', e => {
      if (!e.dataTransfer.types.includes('Files')) return
      e.preventDefault()
      dragDepth++
      form.classList.add('is-dragging')
    })
    form.addEventListener('dragover', e => {
      if (!e.dataTransfer.types.includes('Files')) return
      e.preventDefault()
      e.dataTransfer.dropEffect = 'copy'
      form.classList.add('is-dragging')
    })
    form.addEventListener('dragleave', () => {
      dragDepth = Math.max(0, dragDepth - 1)
      if (!dragDepth) clearDrag()
    })
    document.addEventListener('dragend', clearDrag)
    form.addEventListener('drop', e => {
      clearDrag()
      if (e.dataTransfer.files.length) { e.preventDefault(); addImages(e.dataTransfer.files) }
    })
    send.addEventListener('click', e => { if (e.detail > 1) e.preventDefault() })
    form.addEventListener('submit', e => {
      e.preventDefault()
      if (active?.issue) return
      if (generating(active)) { pause(active); return }
      const text = prompt.value.trim()
      const images = draft().images
      if ((!text && !images.length) || images.some(image => image.pending)) return
      imageDemo = ''
      if (!active) {
        active = createConversation(text.split('\n')[0] || images[0].name)
        conversations.unshift(active)
        emptyDraft = newDraft()
      }
      const c = active
      abandon(c)
      const previous = c.messages.findLast(m => m.kind === 'questions' && !m.answered)
      c.draft = newDraft()
      setDraftText('')
      renderAttachments()
      if (previous) {
        answerQuestion(c, previous, text, images)
        return
      }
      add(c, 'user', { text, images })
      dispatch(c, () => {
        const subject = text || '根据参考图片制作演示文稿'
        const context = c.model || c.brief
        if (context) {
          const pages = text.match(/([0-9一二三四五六七八九十]+)\s*页/)?.[1]
          const defaults = { topic: context.topic, audience: context.audience, focus: context.focus, style: context.style, pages: pages || context.pages, supplement: text }
          startProcessing(c, context.prompt + '\n补充要求：' + subject, false, defaults)
        } else startProcessing(c, subject)
        renderHistory()
        display(c, true)
      })
      prompt.focus({ preventScroll: true })
    })

    for (const suggestion of document.querySelectorAll('[data-prompt]')) suggestion.addEventListener('click', () => {
      setDraftText(suggestion.dataset.prompt || suggestion.textContent.trim())
      prompt.focus({ preventScroll: true })
    })
    menu?.addEventListener('click', () => setSidebar(!document.body.classList.contains('sidebar-open')))
    byId('sidebar-backdrop')?.addEventListener('click', () => { setSidebar(false); menu?.focus() })
    document.addEventListener('keydown', e => {
      if (e.key !== 'Escape') return
      if (document.body.classList.contains('sidebar-open')) { setSidebar(false); menu?.focus() }
      else if (active?.preview) { active.preview = false; renderPreview() }
    })

    function longConversation(c) {
      c.brief = { ...content.samples.project.answers, topic: '项目试点扩围决策', audience: '管理团队', focus: '风险与决策', prompt: '为管理层梳理项目试点结果、扩围条件和下一步决策。' }
      const turns = [
        ['user', '我要向管理层汇报项目进展，怎么组织这次汇报？'],
        ['text', '建议先说清楚需要管理层做的决定，再倒推需要哪些证据。可以先用一句话写下项目目标、目前的进展，以及今天希望敲定的事项。'],
        ['user', '我们已经完成第一轮试点，接下来要决定是否扩大范围。怎么让汇报更有说服力？'],
        ['text', '把试点的发现分成三层。第一层是已经观察到的变化，第二层是这些变化和试点措施的关系，第三层是扩大范围前仍然要验证的条件。这样管理层能看出哪些判断已有依据。\n\n## 先交代试点边界\n\n说明参与团队、试点周期和业务场景。把对照条件放在同一页，读者才能判断数据是否具有可比性。\n\n## 用一页解释结果\n\n选择最能反映目标的一个主指标，辅以一个质量指标。展示起点、当前值和数据来源；如果覆盖范围有限，就在图下写清样本。\n\n## 说清扩大的条件\n\n列出新团队要满足的前置条件、接入成本与负责人员。把它们与试点阶段出现的阻碍逐一对应。'],
        ['user', '把最后的决策建议拆得再具体一些，尤其是风险和下一步。'],
        ['text', '可以把最后三页分别留给扩围范围、风险应对和本次决策。每页只回答一个问题。\n\n## 01　下一轮扩大到哪里\n\n从与试点条件最接近的团队开始。说明选择它的理由、需要投入的人员、可承接的业务量，以及与首轮试点不同的约束。对条件差异较大的团队，单独安排验证。\n\n## 02　出现什么情况需要暂停\n\n选择少量能在一周内观察到的风险信号，例如交付积压、质量波动或团队无法及时接手。为每个信号写明观察人、复核时间和可执行的应对动作。\n\n## 03　请管理层确认什么\n\n把需要确认的扩围范围、可投入的资源和复盘日期写成三行。每一行都对应一个负责人，并列出批准后可以立即启动的第一项工作。\n\n结尾可以这样说：“本次请确认下一轮试点范围与负责人。执行团队将在首周复核关键指标，并在约定日期带回扩围建议。”']
      ]
      for (const [kind, text] of turns) add(c, kind, { text, images: [] })
    }
    function seed(stage, title) {
      const c = createConversation(title, true)
      c.stage = stage
      if (stage === 'long') longConversation(c)
      else {
        const sample = ['processing', 'activity', 'questions'].includes(stage) ? content.samples.project : content.samples.yiwu
        add(c, 'user', { text: sample.prompt, images: [] })
        if (stage === 'processing') startProcessing(c, sample.prompt, true)
        if (['activity', 'questions', 'writing', 'complete'].includes(stage)) {
          const preparation = add(c, 'processing', {
            subject: sample.prompt, step: activity.count, done: true, historyOnly: true,
            showActivity: stage === 'activity', clock: activity.timing(activity.count, true)
          })
          if (stage !== 'activity') {
            add(c, 'questions', { replyOwner: preparation, subject: sample.prompt, answers: sample.answers, answered: stage !== 'questions' })
          }
        }
        if (stage === 'writing' || stage === 'complete') {
          add(c, 'user', { text: sample.answers.focus, images: [] })
          const model = content.makeModel(sample.prompt, sample.answers)
          if (stage === 'writing') startWriting(c, model, true)
          else {
            c.model = model
            c.modelVersion = 1
            const prepared = generationRecord(c, model, activity.count, true, true)
            add(c, 'file', { model, replyOwner: prepared })
          }
        }
      }
      examples.set(stage, c)
      return c
    }
    const names = { activity:'项目进展汇报', processing:'项目进展汇报大纲', long:'完善汇报结构', questions:'确认演示需求', writing:'撰写演示文稿', complete:'生成ppt吧' }
    conversations.push(seed('complete', names.complete), seed('processing', names.processing), seed('long', names.long))
    function route() {
      const routeName = location.hash.slice(1)
      const stage = { 'usage-70': 'long', 'thinking-detail': 'complete' }[routeName] || routeName
      imageDemo = ''
      if (issueTypes.includes(stage)) {
        let c = examples.get(stage)
        if (!c || c.issue?.kind !== stage) {
          const sample = content.samples.project
          c = createConversation('项目进展汇报', true)
          const images = stage === 'send-failed' ? [{ name: '版式参考.png', url: './demo-layout.png' }] : []
          add(c, 'user', { text: sample.prompt, images })
          if (stage === 'network-error') {
            c.model = content.makeModel(sample.prompt, sample.answers)
            c.modelVersion = 1
            beginDraft(c, c.model, true)
            interruptJob(c)
          } else recordIssue(c, stage, () => startProcessing(c, sample.prompt))
          conversations.unshift(c)
          examples.set(stage, c)
        }
        select(c, true)
        if (stage === 'network-error') {
          const issue = c.issue
          if (!issue.simulationTimer) {
            issue.simulationTimer = setTimeout(() => {
              if (online && c.issue === issue) recover(c)
            }, 11000)
          }
        }
        return
      }
      if (stage === 'images-draft' || stage === 'images-sent') {
        const images = [{ name: '封面参考.png', url: './demo-cover.png' }, { name: '版式参考.png', url: './demo-layout.png' }]
        const text = '请参考这两张图，帮我做一份项目进展汇报。'
        imageDemo = stage
        if (stage === 'images-draft') {
          imageDraft = { text, images }
          select(null, true)
        } else {
          let c = examples.get(stage)
          if (!c || c.stage !== 'processing' || c.job?.paused) {
            c = createConversation('项目进展汇报参考图', true)
            add(c, 'user', { text, images })
            startProcessing(c, text, true)
            conversations.unshift(c)
            examples.set(stage, c)
          }
          select(c, true)
        }
        return
      }
      if (!stages.includes(stage)) { select(null, true); return }
      let c = examples.get(stage)
      if (!c || c.stage !== stage || c.job?.paused) {
        c = seed(stage, names[stage])
        conversations.unshift(c)
      }
      select(c, true)
      if (routeName === 'thinking-detail') {
        const log = messages.querySelector('.activity-log[data-phase="generation"]')
        const skill = log.querySelector('.activity-step[data-kind="skill"]')
        log.open = skill.open = true
        requestAnimationFrame(() => skill.scrollIntoView({ block: 'center' }))
      }
    }
    window.addEventListener('hashchange', route)
    route()
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initializeChat, { once: true })
  else initializeChat()
})()
