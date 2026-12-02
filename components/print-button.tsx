'use client'
import { Printer } from 'lucide-react'

export default function PrintButton() {
  return <button className="button" onClick={() => window.print()}><Printer size={16} />PDF 出力</button>
}
