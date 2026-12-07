const source = document.querySelector('#source')
const summary = document.querySelector('#summary')
const rows = document.querySelector('#rows')
const levelFilter = document.querySelector('#level')
const statusFilter = document.querySelector('#status')
const search = document.querySelector('#search')
const shown = document.querySelector('#shown')
const anonymous = document.querySelector('#anonymous')
const copyButton = document.querySelector('#copy')
const copyStatus = document.querySelector('#copy-status')
let logs = []

const sampleLogs = `[2026-12-03 09:14:02] INFO 192.168.1.15 GET /api/users 200 34ms "User list loaded"
[2026-12-03 09:14:18] WARN 10.0.0.42 POST /api/login?token=abc987xyz 401 120ms "Invalid password for admin@site.ru"
[2026-12-03 09:15:01] ERROR 192.168.1.15 GET /api/orders/99 500 845ms "Database timeout"
--- server worker restarted manually ---
[2026-12-03 09:15:33] INFO 172.16.0.8 POST /api/orders 201 62ms "Order created by user@mail.ru"
[2026-12-03 09:16:10] WARN 192.168.1.15 DELETE /api/users/5 403 18ms "Access denied"
[2026-12-03 09:16:45] INFO 10.0.0.42 GET /api/products?api_key=SECRET_KEY_42 200 29ms "Catalog fetched"
[2026-12-03 09:17:02] ERROR 192.168.1.15 GET /api/payments 502 1520ms "Upstream gateway error"
BROKEN LINE WITHOUT FORMAT
[2026-12-03 09:17:40] INFO 172.16.0.8 GET /api/health 200 5ms "OK"
[2026-12-03 09:18:11] WARN 85.140.12.99 GET /admin 404 11ms "Route not found"
[2026-12-03 09:18:55] ERROR 10.0.0.42 POST /api/export 500 910ms "Out of memory"`

function parseLogs(rawText) {
  const regex = /^\[(?<timestamp>\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2})\][ \t]+(?<level>INFO|WARN|ERROR)[ \t]+(?<ip>(?:(?:25[0-5]|2[0-4]\d|1\d{2}|[1-9]?\d)\.){3}(?:25[0-5]|2[0-4]\d|1\d{2}|[1-9]?\d))[ \t]+(?<method>GET|POST|PUT|PATCH|DELETE)[ \t]+(?<path>\/[^\s"]*)[ \t]+(?<status>\d{3})[ \t]+(?<duration>\d+)ms[ \t]+"(?<message>[^"\r\n]*)"[ \t]*\r?$/gm
  return [...rawText.matchAll(regex)].map(match => ({
    ...match.groups,
    status: Number(match.groups.status),
    duration: Number(match.groups.duration)
  }))
}

function getStatistics(rawText, entries) {
  const totalLines = rawText.split(/\r?\n/).filter(line => /\S/.test(line)).length
  const errors = entries.filter(log => log.status >= 400).length
  const ipCounts = new Map()
  let totalDuration = 0
  let maxDuration = 0

  for (const log of entries) {
    totalDuration += log.duration
    maxDuration = Math.max(maxDuration, log.duration)
    ipCounts.set(log.ip, (ipCounts.get(log.ip) || 0) + 1)
  }

  return {
    totalLines,
    recognized: entries.length,
    unrecognized: totalLines - entries.length,
    errors,
    errorPercent: entries.length ? errors / entries.length * 100 : 0,
    average: entries.length ? totalDuration / entries.length : 0,
    maxDuration,
    topIps: [...ipCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3)
  }
}

function renderStatistics(stats) {
  const top = stats.topIps.map(([ip, amount]) => `${ip} — ${amount}`).join('; ') || 'Нет данных'
  summary.textContent = `Всего непустых строк: ${stats.totalLines}. Распознано: ${stats.recognized}. Не распознано: ${stats.unrecognized}.
Всего запросов: ${stats.recognized}. Ошибок 4xx/5xx: ${stats.errors} (${stats.errorPercent.toFixed(1)}%).
Среднее время: ${stats.average.toFixed(1)} ms. Максимальное время: ${stats.maxDuration} ms.
Топ-3 IP: ${top}`
}

function filterLogs(entries, level, status, query) {
  const text = query.trim().toLowerCase()
  return entries.filter(log =>
    (!level || log.level === level) &&
    (!status || Math.floor(log.status / 100) === Number(status)) &&
    (!text || [log.ip, log.path, log.message].some(value => value.toLowerCase().includes(text)))
  )
}

function renderTable() {
  const filtered = filterLogs(logs, levelFilter.value, statusFilter.value, search.value)
  rows.replaceChildren()
  shown.textContent = `Показано записей: ${filtered.length}`

  for (const log of filtered) {
    const row = document.createElement('tr')
    row.className = log.level.toLowerCase()
    for (const field of ['timestamp', 'level', 'ip', 'method', 'path', 'status', 'duration', 'message']) {
      const cell = document.createElement('td')
      cell.textContent = log[field]
      row.append(cell)
    }
    rows.append(row)
  }
}

function anonymizeLogs(rawText) {
  return rawText
    .replace(/\b((?:\d{1,3}\.){3})\d{1,3}\b/g, '$1xxx')
    .replace(/(\b(?:token|api_key|password)=)[^&\s"#]*/gi, '$1***')
    .replace(/\b([a-z0-9])[a-z0-9._%+-]*(@[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,})/gi, '$1***$2')
}

function resetResults() {
  logs = []
  summary.textContent = 'Логи ещё не разобраны'
  anonymous.textContent = ''
  copyButton.disabled = true
  copyStatus.textContent = ''
  renderTable()
}

document.querySelector('#sample').addEventListener('click', () => {
  source.value = sampleLogs
  resetResults()
})

document.querySelector('#parse').addEventListener('click', () => {
  logs = parseLogs(source.value)
  renderStatistics(getStatistics(source.value, logs))
  renderTable()
})

document.querySelector('#anonymize').addEventListener('click', () => {
  anonymous.textContent = anonymizeLogs(source.value)
  copyButton.disabled = !anonymous.textContent
  copyStatus.textContent = ''
})

copyButton.addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(anonymous.textContent)
    copyStatus.textContent = 'Скопировано'
  } catch {
    copyStatus.textContent = 'Не удалось скопировать. Выделите текст и скопируйте вручную.'
  }
})

source.addEventListener('input', resetResults)
levelFilter.addEventListener('change', renderTable)
statusFilter.addEventListener('change', renderTable)
search.addEventListener('input', renderTable)
