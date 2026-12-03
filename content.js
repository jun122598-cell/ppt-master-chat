/* Conversation prototype: the preview, manuscript and editable deck share one slide model. */
(() => {
  'use strict'

  const styles = { blue: '清爽蓝白', ink: '墨色商务' }
  const samples = {
    project: {
      prompt: '帮我做一份面向同事的 6 页项目进展汇报，讲清本周进展、卡点和下周安排。',
      answers: { topic: '项目进展汇报', audience: '项目同事', focus: '进展与下一步', style: 'blue', pages: 6, supplement: '' }
    },
    yiwu: {
      prompt: '请帮我做一份关于义乌小商品市场的 6 页 PPT，讲给第一次去义乌的采购伙伴。',
      answers: { topic: '初识义乌小商品市场', audience: '采购伙伴', focus: '市场与采购', style: 'ink', pages: 6, supplement: '' }
    }
  }
  const stages = ['理解汇报需求', '整理演示大纲', '撰写逐页文稿', '排版并生成 PPT']
  const el = (tag, cls, text) => {
    const node = document.createElement(tag)
    if (cls) node.className = cls
    if (text !== undefined) node.textContent = text
    return node
  }
  function button(label, cls, fn) {
    const node = el('button', cls, label)
    node.type = 'button'
    node.addEventListener('click', fn)
    return node
  }
  const slidespec = (kicker, title, lead, ...points) => ({ kicker, title, lead, points })
  const norm = v => String(v ?? '').trim()
  const pageNumber = v => {
    if (/^\d+$/.test(String(v))) return Number(v)
    const nums = '零一二三四五六七八九'
    const [ten, one] = String(v ?? '').split('十')
    if (one !== undefined) return (ten ? nums.indexOf(ten) : 1) * 10 + (one ? nums.indexOf(one) : 0)
    return nums.indexOf(ten)
  }
  function defaultTopic(prompt) {
    const quoted = prompt.match(/[《「“](.+?)[》」”]/u)?.[1]
    if (quoted) return quoted
    const named = prompt.match(/(?:关于|主题是|主题为|题目是|题目为)[\s「“《]*([^，。；、\n]{2,44}?)(?:的\s*(?:\d+\s*页\s*)?(?:PPT|演示|汇报|报告)|[，。；\n]|$)/i)
    if (named) return named[1]
    const short = prompt.split(/[，。,；\n]/)[0].replace(/^(?:(?:请|麻烦|帮我|给我|我想|想要|我要|为我|先|做|制作|写|准备|整理|生成|梳理|一个|一份|一次)\s*)+/, '')
      .replace(/(?:面向|给)(?:同事|客户|管理层|管理团队|合作伙伴)的?/, '').replace(/[0-9一二三四五六七八九十]+\s*页的?/g, '').trim()
    return (short || '项目汇报').slice(0, 75)
  }
  const isYiwu = (topic) => topic.includes('义乌')
  const isProduct = (topic) => /产品|解决方案|方案介绍/.test(topic)
  function directions(topic) {
    if (isYiwu(topic)) return [
      ['市场与采购', '从逛市场、选样到发货，串起第一次采购的流程。'],
      ['城市与商贸', '介绍街区、市场和跨境贸易怎样连接起来。'],
      ['参访与交流', '规划现场走访路线，并准备向商户提问的问题。']
    ]
    if (isProduct(topic)) return [
      ['场景与价值', '讲清谁会使用产品，以及它解决的实际问题。'],
      ['方案与实施', '说明实施步骤、交付边界与协作方式。'],
      ['演示与试用', '安排一次现场演示，约定试用后的评价标准。']
    ]
    return [
      ['进展与下一步', '同步当前进展、影响交付的卡点和下周安排。'],
      ['成果与复盘', '对照原定目标，梳理已经验证的做法和需要调整的环节。'],
      ['风险与决策', '交代影响范围、备选方案和需要当场确认的决定。']
    ]
  }
  function settings(prompt, answers = {}) {
    prompt = norm(prompt)
    const topic = norm(answers.topic) || defaultTopic(prompt)
    const rawPages = answers.pages || prompt.match(/([\d一二三四五六七八九十]+)\s*[页頁]/)?.[1]
    let audience = norm(answers.audience) || prompt.match(/(?:面向|讲给|汇报给|听众是)\s*([^，。；\n的]{2,16})(?:的|[，。；\n]|$)/)?.[1]
    if (audience === '同事') audience = '项目同事'
    return {
      prompt, topic, audience: audience || (isYiwu(topic) ? '采购伙伴' : '项目同事'),
      focus: norm(answers.focus) || directions(topic)[0][0],
      style: Object.hasOwn(styles, answers.style) ? answers.style : (/墨色|深色/.test(prompt) ? 'ink' : 'blue'),
      pages: Math.max(1, Math.min(50, pageNumber(rawPages) > 0 ? pageNumber(rawPages) : 6)),
      supplement: norm(answers.supplement)
    }
  }

  function projectPages() {
    return [
      slidespec('目标与范围', '先统一这一阶段的交付边界', '把任务落到一个可以验收的结果上，方便各环节按同一标准推进。',
        '范围先锁定核心流程，把延伸需求单独列入下一轮。', '交付时同时提供可演示的成果、验收条件和问题清单。'),
      slidespec('阶段进展', '用一张交付清单同步本周进展', '周会逐项对照范围、负责人和验证材料，填上本周的实际状态。',
        '需求梳理：核对已确认的范围，把未决定的问题单独标出。', '方案试跑：用一个代表性场景演示流程，记录中断位置。', '验收准备：将反馈分成上线前必改项与后续优化项。'),
      slidespec('风险与依赖', '优先讨论会影响交付日期的卡点', '把尚缺的输入、做决定的人和最迟回复时间放在同一行。',
        '上游资料延迟时，先确认替代样本，并标明受影响的验证项。', '对需要跨团队确认的问题，带着两个可行方案参加评审。'),
      slidespec('下一步安排', '把下周工作排成三个交接点', '每次交接都交付一个可检查的结果。',
        '周初：需求负责人锁定范围，发布验收条目。', '周中：执行同事演示首版，整理反馈与优先级。', '周末前：验收负责人复查关键路径，决定是否进入下一阶段。'),
      slidespec('成果复盘', '哪些做法值得在下一轮沿用', '选一个按时交付的环节和一个发生返工的环节，分别回溯一次。',
        '对照最初的验收条件，保留能够直接证明成果的记录。', '把返工原因写成可验证的假设，在下一轮安排一次小范围试验。'),
      slidespec('方案取舍', '保范围还是保时间，需要一次明确取舍', '评估两条路径对用户、协作方和发布日期的影响。',
        '路径一：先交付核心流程，把影响较小的扩展项拆到后续。', '路径二：保持完整范围，重新协商验收时间与投入。'),
      slidespec('协作接口', '把跨团队依赖拆成明确的请求', '每个请求写上输入格式、交付节点与确认人。',
        '交付前先让接收方用一个实例验证字段和格式。', '交接后由接收方记录验证结果，并反馈仍未满足的条件。')
    ]
  }
  function yiwuPages() {
    return [
      slidespec('市场全貌', '从一件小商品看懂义乌市场', '以一个收纳用品采购单为例，沿着询价、打样与履约三个环节展开。',
        '先确定目标客群、规格和销售渠道，再带着需求进入市场。', '面对同类档口时，记录材料、起订量与交付条件，方便回访对比。'),
      slidespec('选样与比价', '把同类商品放在同一张询价表里', '一张可比较的报价单应写清规格、数量、包装和交付地。',
        '选取几家可提供同规格样品的商户，记录档口与联络方式。', '分开记录单价、打样费、包装费与运费，计算到货成本。', '拍摄样品与标签，给照片和报价表使用相同编号。'),
      slidespec('打样与履约', '从满意的样品走到可验收的订单', '下单前把口头要求改写为双方能核对的样品与条款。',
        '留存封样，注明颜色、材质、尺寸和允许误差。', '向商户确认分批供货、装箱要求、验货节点和异常处理。'),
      slidespec('实地走访', '用半天走访验证一份采购假设', '上午集中比较同类档口，下午带着短名单做深入交流。',
        '第一站核对样品规格，第二站询问定制与起订量。', '离场前约定补充报价与寄样日期，回到同一张表汇总。'),
      slidespec('城市与商贸', '从市场档口延伸到供应链', '以商户日常工作为线索，观察供货、接单与物流怎样衔接。',
        '访谈商户如何补货、怎样接收采购商的改样要求。', '向物流服务点询问拼箱、装运和到货跟踪的操作环节。'),
      slidespec('参访与交流', '带着可核对的问题和商户交谈', '把笼统的价格咨询变成一组可以比较的条件。',
        '同款不同数量如何计价？打样后能否按约定时间补单？', '当质量或运输出现问题，由谁负责复核、补发和记录？'),
      slidespec('采购复盘', '采购决策要能回溯到样品和报价', '把样品实测结果、报价日期与订单条件放在同一份记录中。',
        '在候选档口中各选出一个优先方案和备选方案。', '给还不能决定的条目补上缺失信息与下一次沟通时间。')
    ]
  }
  function productPages() {
    return [
      slidespec('使用场景', '从使用者每天遇到的问题开始', '选择一次典型任务，说明使用者在哪里遇到阻碍。', '交代任务的发起人、发生场景和完成条件。', '展示原流程的等待、重复录入或信息缺失的位置。'),
      slidespec('核心价值', '让一次核心任务完整跑通', '沿着输入、处理与输出展示产品能带来的改变。', '准备一份贴近真实任务的示例输入。', '展示操作结果，邀请使用者对照自己的验收标准。'),
      slidespec('演示与试用', '用一次小范围试用验证价值', '约好使用场景、测试周期和判断是否继续的依据。', '让目标用户独立完成一个任务，观察需要协助的步骤。', '记录成功完成次数和主要障碍，在试用结束时一起复盘。'),
      slidespec('方案与实施', '把试点方案拆成可以交接的步骤', '先确认最小可行的试点范围，再讨论扩展条件。', '实施方提供样例配置，使用方准备试用数据。', '双方共同验证首个结果，记录开放问题与负责人。'),
      slidespec('使用边界', '明确适用条件和需要人工确认的环节', '用一组适用与例外场景说明结果应如何使用。', '标注依赖的数据质量、权限和协作角色。', '对关键决策保留人工复核，并给出问题反馈路径。')
    ]
  }
  function makeModel(prompt, answers = {}) {
    const m = settings(prompt, answers)
    const yiwu = isYiwu(m.topic), product = isProduct(m.topic)
    const bank = yiwu ? yiwuPages() : product ? productPages() : projectPages()
    const priority = { '成果与复盘': 4, '风险与决策': 2, '城市与商贸': 4, '参访与交流': 5, '方案与实施': 3, '演示与试用': 2 }[m.focus]
    if (priority !== undefined) bank.unshift(...bank.splice(priority, 1))
    const cover = slidespec('演示主题', m.topic, '面向' + m.audience + '，本次聚焦' + m.focus + '。', m.supplement || (yiwu ? '从市场现场出发，了解商户、采购与履约如何协作。' : product ? '结合使用场景，讨论产品能力与试用安排。' : '对齐交付目标，梳理本周进展与下一轮协作安排。'))
    const end = yiwu ? slidespec('交流与行动', '离开市场前，把下一次联系约好', '请' + m.audience + '带走一份可执行的走访记录。', '选定优先回访的档口，逐项补齐样品、报价与履约条件。', '约定复核人和回访时间，在同一份采购表里记录进展。')
      : product ? slidespec('交流与行动', '确认一个可以开始的试用场景', '请' + m.audience + '选定场景和负责人，共同确认试用目标。', '会后共享演示材料与试用入口。', '约定回访时间，使用一份共同认可的评价表复盘。')
      : slidespec('会议结论', '会后只留三件有负责人的事', '请' + m.audience + '确认本轮的交付范围与决策时间。', '锁定本周必须完成的一项交付，并明确验收人。', '为尚未解决的卡点指定牵头人，约定最迟回复时间。', '发出下次同步邀请，附上需要提前准备的材料。')
    const mPages = [cover]
    const focusKnown = directions(m.topic).some(([name]) => name === m.focus)
    if (!focusKnown) bank.unshift(slidespec('讨论重点', m.focus, '围绕「' + m.focus + '」组织本次讨论。', '请' + m.audience + '带一个相关案例，说明当前情况与期望结果。', '把共识写进行动清单，同时注明尚待求证的问题。'))
    if (m.supplement) end.points.push('补充要求：' + m.supplement)
    for (let i = 0; i < m.pages - 2; i++) {
      if (i < bank.length) mPages.push(bank[i])
      else {
        const n = i - bank.length
        const source = bank[n % bank.length]
        const focusPoint = source.points[Math.floor(n / bank.length) % source.points.length]
        const phase = ['准备', '执行', '记录', '验证', '复盘', '交接'][Math.floor(n / bank.length) % 6]
        mPages.push(slidespec(source.kicker + ' · ' + phase, phase + '｜' + focusPoint.replace(/[。？！]$/, ''), '结合「' + m.topic + '」，细化' + source.kicker + '环节。', '围绕「' + m.focus + '」选一个具体案例，记录' + phase + '所需的输入与完成条件。', '由' + m.audience + '确认责任分工、核对结果并收集遗留问题。'))
      }
    }
    if (m.pages > 1) mPages.push(end)
    return { ...m, slides: mPages }
  }

  function confirmText(a) {
    return [a.topic, '面向' + a.audience, a.pages + ' 页', styles[a.style], '重点是' + a.focus, a.supplement].filter(Boolean).join('，') + '。'
  }
  let serial = 0
  function mountQuestions(container, prompt, onAnswer, answers = {}) {
    const defaults = settings(prompt, answers)
    const card = el('section', 'ppt-question-card')
    const heading = el('h3', 'ppt-card-heading', '这份 PPT 想重点讲什么？')
    heading.id = 'ppt-q-' + (++serial)
    card.setAttribute('aria-labelledby', heading.id)
    const options = el('div', 'ppt-options')
    const choices = directions(defaults.topic)
    for (const [i, [title, hint]] of choices.entries()) {
      const row = button('', 'ppt-option', () => onAnswer(title))
      row.dataset.focus = title
      const number = el('span', 'ppt-option-number', String(i + 1))
      number.setAttribute('aria-hidden', 'true')
      const copy = el('span', 'ppt-option-copy')
      copy.append(el('span', 'ppt-option-title', title), el('span', 'ppt-option-hint', hint))
      const arrow = el('span', 'ppt-option-arrow')
      arrow.setAttribute('aria-hidden', 'true')
      arrow.innerHTML = '<svg viewBox="0 0 20 20" width="16" height="16" fill="none"><path d="m8 5 5 5-5 5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>'
      row.append(number, copy, arrow)
      options.append(row)
    }
    const other = el('div', 'ppt-other')
    const input = el('input', 'ppt-other-input')
    input.type = 'text'
    input.placeholder = '其他想法…'
    input.setAttribute('aria-label', '其他想法')
    if (!choices.some(([title]) => title === defaults.focus)) input.value = defaults.focus
    let composing = false
    let compositionEndedAt = -Infinity
    const submit = button('发送', 'ppt-other-send', () => {
      if (!composing && input.value.trim()) onAnswer(input.value.trim())
    })
    submit.setAttribute('aria-label', '发送其他想法')
    const updateSend = () => { submit.disabled = input.disabled || composing || !input.value.trim() }
    input.addEventListener('input', updateSend)
    input.addEventListener('compositionstart', () => { composing = true; updateSend() })
    input.addEventListener('compositionend', () => {
      composing = false
      compositionEndedAt = performance.now()
      updateSend()
    })
    input.addEventListener('keydown', event => {
      if (event.key !== 'Enter' || event.repeat || event.isComposing || composing || event.keyCode === 229) return
      event.preventDefault()
      if (performance.now() - compositionEndedAt >= 40) submit.click()
    })
    updateSend()
    other.append(input, submit)
    card.append(heading, options, other)
    container.replaceChildren(card)
    return {
      defaults,
      lock(focus) {
        card.dataset.answered = 'true'
        for (const row of options.children) {
          row.disabled = true
          row.classList.toggle('is-selected', row.dataset.focus === focus)
        }
        const custom = Boolean(focus) && !choices.some(([title]) => title === focus)
        other.classList.toggle('is-selected', custom)
        input.value = custom ? focus : ''
        input.disabled = submit.disabled = true
      }
    }
  }

  const words = page => [page.title, page.lead, ...page.points]
  const draftLength = m => m.slides.reduce((sum, page) => sum + words(page).reduce((n, line) => n + line.length, 0), 0)
  function mountDraft(container, m, limit = Infinity) {
    const root = el('div', 'ppt-draft')
    for (const [i, page] of m.slides.entries()) {
      if (limit <= 0) break
      const row = el('section', 'ppt-draft-page'), copy = el('div', 'ppt-page-copy')
      row.append(el('span', 'ppt-page-no', String(i + 1).padStart(2, '0')), copy)
      for (const [index, line] of words(page).entries()) {
        if (limit <= 0) break
        const tag = index === 0 ? 'h4' : 'p'
        const chunk = line.slice(0, limit)
        copy.append(el(tag, index < 2 ? 'ppt-draft-line' : 'ppt-draft-point', (index > 1 ? '· ' : '') + chunk))
        limit -= chunk.length
      }
      root.append(row)
    }
    container.replaceChildren(root)
  }
  function slideImages(m, index) {
    const page = (m.prompt + ' ' + m.supplement).match(/第\s*([\d一二三四五六七八九十]+)\s*页.{0,8}(?:放|插|加|展示).{0,6}(?:图|照片)|(?:图|照片).{0,10}(?:放|插|加).{0,4}第\s*([\d一二三四五六七八九十]+)\s*页/)
    const specified = page && Math.max(0, Math.min(m.pages - 1, pageNumber(page[1] || page[2]) - 1))
    return (m.referenceImages || []).filter((_, i) => (page ? specified : i % m.pages) === index)
  }
  async function preparePicture(ref) {
    const image = new Image()
    image.src = ref.url
    await image.decode()
    const scale = Math.min(1, 1920 / Math.max(image.naturalWidth, image.naturalHeight))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale))
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale))
    const ctx = canvas.getContext('2d')
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height)
    return { data: canvas.toDataURL('image/png'), ratio: canvas.width / canvas.height, name: ref.name }
  }
  function mountPreview(container, m) {
    const root = el('section', 'ppt-preview')
    const viewport = el('div', 'ppt-preview-body')
    const nav = el('div', 'ppt-preview-nav')
    let index = 0
    const indicator = el('span', 'ppt-preview-count')
    indicator.setAttribute('aria-live', 'polite')
    const prev = button('上一页', 'ppt-secondary', () => { index--; paint() })
    const next = button('下一页', 'ppt-secondary', () => { index++; paint() })
    function paint() {
      const page = m.slides[index], slide = el('article', 'ppt-slide')
      slide.dataset.style = m.style
      slide.dataset.cover = String(index === 0)
      slide.setAttribute('aria-label', '第 ' + (index + 1) + ' 页，' + page.title)
      slide.append(el('span', 'ppt-kicker', page.kicker), el('h3', 'ppt-slide-title', page.title), el('p', 'ppt-slide-lead', page.lead))
      const points = el('ul', 'ppt-points')
      page.points.forEach(p => points.append(el('li', '', p)))
      slide.append(points)
      const images = slideImages(m, index)
      if (images.length) {
        slide.classList.add('ppt-with-images')
        const media = el('div','ppt-slide-media')
        for (const image of images) {
          const pic = el('img')
          pic.src = image.url; pic.alt = image.name
          media.append(pic)
        }
        slide.append(media)
      }
      viewport.replaceChildren(slide)
      prev.disabled = index <= 0; next.disabled = index >= m.slides.length - 1
      indicator.textContent = (index + 1) + ' / ' + m.slides.length
    }
    nav.append(prev, indicator, next); root.append(viewport, nav); container.replaceChildren(root); paint()
    return root
  }
  function safeName(title) {
    return (String(title).replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ').trim() || '演示文稿').slice(0, 90) + '.pptx'
  }
  const deckBlobs = new WeakMap()

  async function buildDeckBlob(m) {
    const ppt = new window.PptxGenJS()
    ppt.layout = 'LAYOUT_WIDE'; ppt.author = 'AI PPT 大师'; ppt.subject = m.focus; ppt.title = m.topic
    ppt.theme = { headFontFace: 'PingFang SC', bodyFontFace: 'PingFang SC', lang: 'zh-CN' }
    const dark = m.style === 'ink'
    const palette = dark ? { bg:'1B2429', fg:'F4F1E8', secondary:'CBD2D0', accent:'BCE4C8', line:'42504F' }
      : { bg:'F6F9FF', fg:'16263F', secondary:'475C75', accent:'385FCD', line:'DBE4F1' }
    const pictures = new Map()
    for (const image of m.referenceImages || []) pictures.set(image.url, await preparePicture(image))
    m.slides.forEach((page, i) => {
      const images = slideImages(m, i)
      const slide = ppt.addSlide()
      slide.background = { color: palette.bg }
      const add = (txt, x, y, w, h, size, opts = {}) => slide.addText(txt, { x,y,w,h, fontFace:'PingFang SC', lang:'zh-CN', fontSize:size, color:palette.fg, margin:0, valign:'mid', fit:'shrink', breakLine:false, ...opts })
      slide.addShape(ppt.ShapeType.rect, { x:0.73, y:0.66, w:0.1, h:0.33, line:{transparency:100}, fill:{color:palette.accent} })
      add(page.kicker, 0.98,0.65,10.7,0.35,15,{bold:true,color:palette.accent})
      add(page.title, 0.74,1.2,11.85,1.05,i === 0 ? 40 : 33,{bold:true})
      add(page.lead, 0.77,2.45,11.8,0.85,21,{color:palette.secondary})
      slide.addShape(ppt.ShapeType.line, { x:0.77,y:3.53,w:11.77,h:0,line:{color:palette.line,width:1} })
      const step = Math.min(0.76,2.62 / page.points.length)
      page.points.forEach((p, j) => {
        const y = 3.76 + j * step
        add('•',0.8,y,0.24,step,18,{color:palette.accent})
        add(p,1.12,y,images.length ? 6.5 : 11.2,step,18,{color:palette.fg})
      })
      if (images.length) {
        const columns = Math.ceil(Math.sqrt(images.length))
        const rows = Math.ceil(images.length / columns)
        images.forEach((img, k) => {
          const picture = pictures.get(img.url)
          const cellW = 4.6 / columns, cellH = 2.8 / rows
          const w = Math.min(cellW * .94, cellH * .92 * picture.ratio), h = w / picture.ratio
          slide.addImage({ data: picture.data, altText: picture.name, x: 7.85 + (k % columns) * cellW + (cellW - w) / 2,
            y: 3.68 + Math.floor(k / columns) * cellH + (cellH - h) / 2, w, h })
        })
      }
      add(m.audience,0.77,6.75,7.6,0.27,11,{color:palette.secondary})
      add(String(i+1).padStart(2,'0') + ' / ' + String(m.pages).padStart(2,'0'),10.45,6.75,2.1,0.27,11,{align:'right',color:palette.secondary})
      slide.addNotes(words(page).join('\n'))
    })
    // Use the same compressed browser export path as PptxGenJS 4.0.1 writeFile.
    const archive = await ppt.exportPresentation({ compression: true })
    return archive.slice(0, archive.size, 'application/vnd.openxmlformats-officedocument.presentationml.presentation')
  }
  function getDeckBlob(model) {
    let pending = deckBlobs.get(model)
    if (!pending) {
      pending = buildDeckBlob(model).catch(error => {
        deckBlobs.delete(model)
        throw error
      })
      deckBlobs.set(model, pending)
    }
    return pending
  }
  async function download(model) {
    const blob = await getDeckBlob(model)
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = safeName(model.topic)
    document.body.append(link)
    link.click()
    link.remove()
    window.setTimeout(() => URL.revokeObjectURL(url), 30000)
    return blob
  }
  function showFileSize(card, blob) {
    const meta = card.querySelector('.ppt-file-meta')
    meta.textContent = 'PPTX · ' + (blob.size / 1024).toFixed(2) + 'KB'
  }
  function mountFile(container, model, onPreview) {
    const card = el('article', 'ppt-file-card'), icon = el('span','ppt-file-icon')
    icon.setAttribute('aria-hidden','true')
    icon.innerHTML = '<svg viewBox="0 0 20 24" fill="none" aria-hidden="true"><path d="M2.2.75h10.7l6.35 6.4V21.1a2.15 2.15 0 0 1-2.15 2.15H2.9A2.15 2.15 0 0 1 .75 21.1V2.9C.75 1.71 1.35.75 2.2.75Z" fill="#FA423A"/><path d="M12.9.75v4.8a1.6 1.6 0 0 0 1.6 1.6h4.75L12.9.75Z" fill="#FFC3BD"/><path fill="white" fill-rule="evenodd" d="M6.35 10.1h3.94c2.11 0 3.4 1.16 3.4 3.08 0 1.97-1.35 3.17-3.42 3.17H8.26v2.76H6.35V10.1Zm1.91 1.61v3.03h1.82c1.04 0 1.63-.53 1.63-1.52s-.58-1.51-1.63-1.51H8.26Z"/></svg>'
    const actions = el('div','ppt-file-actions'), embedded = el('div','ppt-file-preview')
    embedded.hidden = true
    const preview = button('', 'ppt-file-info ppt-file-preview-button', () => {
      if (onPreview) { onPreview(model); return }
      embedded.hidden = !embedded.hidden
      if (!embedded.hidden) mountPreview(embedded,model)
      preview.setAttribute('aria-expanded',String(!embedded.hidden))
    })
    preview.title = '预览 PPT'
    preview.setAttribute('aria-label', '预览 ' + safeName(model.topic))
    preview.append(el('strong','ppt-file-name',safeName(model.topic)), el('span','ppt-file-meta','PPTX'))
    const err = el('p','ppt-file-error'); err.hidden = true; err.setAttribute('role','alert')
    const save = button('下载 PPTX', 'ppt-primary', async () => {
      save.disabled = true; err.hidden = true
      try { showFileSize(card, await download(model)) }
      catch { err.textContent = '下载未完成，请重新下载。'; err.hidden = false }
      finally { save.disabled = false }
    })
    card.addEventListener('click', event => {
      if (!event.target.closest('button')) preview.click()
    })
    actions.append(save); card.append(icon, preview, actions)
    container.replaceChildren(card, embedded, err)
    getDeckBlob(model).then(blob => showFileSize(card, blob)).catch(() => {
      card.querySelector('.ppt-file-meta').textContent = 'PPTX'
    })
  }
  window.PPTContent = { samples, stages, makeModel, confirmText, mountQuestions, mountDraft, draftLength, mountFile, mountPreview, getDeckBlob, download }
})()
