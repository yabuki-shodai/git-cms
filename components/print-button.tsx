'use client'
import { Printer } from 'lucide-react'

export default function PrintButton() {
  return <button className="detail-action" onClick={() => window.print()}><Printer size={16} aria-hidden="true" />PDF 出力</button>
}
