import { type ClassValue, clsx } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function formatDate(date: Date | string): string {
  const d = new Date(date)
  return d.toLocaleDateString('en-IN', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  })
}

export function truncate(str: string, length: number): string {
  if (str.length <= length) return str
  return str.slice(0, length) + '...'
}

export function getInitials(name: string): string {
  return name
    .split(' ')
    .map(n => n[0])
    .join('')
    .toUpperCase()
    .slice(0, 2)
}

export function formatNumber(num: number): string {
  if (num >= 1e9) return (num / 1e9).toFixed(1) + 'B'
  if (num >= 1e6) return (num / 1e6).toFixed(1) + 'M'
  if (num >= 1e3) return (num / 1e3).toFixed(1) + 'K'
  return num.toString()
}

export function getStageColor(stage: string): string {
  const colors: Record<string, string> = {
    'Pre-Seed': 'bg-gray-100 text-gray-700',
    'Seed': 'bg-green-100 text-green-700',
    'Series A': 'bg-blue-100 text-blue-700',
    'Series B': 'bg-purple-100 text-purple-700',
    'Series C': 'bg-indigo-100 text-indigo-700',
    'Unicorn': 'bg-yellow-100 text-yellow-700',
    'Bootstrapped': 'bg-gray-100 text-gray-700',
  }
  return colors[stage] || 'bg-gray-100 text-gray-700'
}

export function getStatusColor(status: string): string {
  const colors: Record<string, string> = {
    DRAFT: 'bg-gray-100 text-gray-700',
    SENT: 'bg-blue-100 text-blue-700',
    OPENED: 'bg-green-100 text-green-700',
    REPLIED: 'bg-purple-100 text-purple-700',
    MEETING_BOOKED: 'bg-yellow-100 text-yellow-700',
  }
  return colors[status] || 'bg-gray-100 text-gray-700'
}

export function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms))
}