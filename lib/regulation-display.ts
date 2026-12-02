const dateFormat = new Intl.DateTimeFormat('ja-JP', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Tokyo' })

export function versionSummary(message: string) {
  const summary = message.split('\n')[0].replace(/^REG-[0-9]+\s+/, '').trim()
  if (/^Create REG-[0-9]+\.md$/i.test(summary)) return '規程を作成'
  if (/^Update REG-[0-9]+\.md$/i.test(summary)) return '規程を更新'
  return summary || '規程を更新'
}
export function versionDate(date: string) {
  return date && Number.isFinite(Date.parse(date)) ? dateFormat.format(new Date(date)) : '日時不明'
}
