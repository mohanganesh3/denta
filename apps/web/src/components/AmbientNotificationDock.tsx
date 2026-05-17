/**
 * AmbientNotificationDock.tsx — dock for ambient notifications.
 *
 * Shows non-intrusive notifications at the bottom of the screen.
 * Used for voice status updates, system messages, and other ambient feedback.
 */

import { useEffect, useState } from 'react'
import { X, CheckCircle2, AlertTriangle, Info } from 'lucide-react'
import { cx } from '@/lib/util'
import type { Notification, NotificationType } from '@/lib/types'

interface AmbientNotificationDockProps {
  notifications: Notification[]
  onDismiss: (id: string) => void
}

export function AmbientNotificationDock({ notifications, onDismiss }: AmbientNotificationDockProps) {
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    setVisible(notifications.length > 0)
  }, [notifications.length])

  if (!visible) return null

  const getIcon = (type: NotificationType) => {
    switch (type) {
      case 'success':
        return <CheckCircle2 className="w-5 h-5 text-green-600" />
      case 'warning':
        return <AlertTriangle className="w-5 h-5 text-amber-600" />
      case 'error':
        return <AlertTriangle className="w-5 h-5 text-red-600" />
      case 'info':
      default:
        return <Info className="w-5 h-5 text-blue-600" />
    }
  }

  const getColors = (type: NotificationType) => {
    switch (type) {
      case 'success':
        return 'bg-green-50 border-green-200 text-green-900'
      case 'warning':
        return 'bg-amber-50 border-amber-200 text-amber-900'
      case 'error':
        return 'bg-red-50 border-red-200 text-red-900'
      case 'info':
      default:
        return 'bg-blue-50 border-blue-200 text-blue-900'
    }
  }

  return (
    <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 flex flex-col gap-2 w-full max-w-2xl px-4">
      {notifications.map((notification) => (
        <NotificationItem
          key={notification.id}
          notification={notification}
          onDismiss={onDismiss}
          getIcon={getIcon}
          getColors={getColors}
        />
      ))}
    </div>
  )
}

function NotificationItem({
  notification,
  onDismiss,
  getIcon,
  getColors,
}: {
  notification: Notification
  onDismiss: (id: string) => void
  getIcon: (type: NotificationType) => React.ReactNode
  getColors: (type: NotificationType) => string
}) {
  useEffect(() => {
    if (notification.duration && notification.duration > 0) {
      const timer = setTimeout(() => {
        onDismiss(notification.id)
      }, notification.duration)
      return () => clearTimeout(timer)
    }
  }, [notification.id, notification.duration, onDismiss])

  return (
    <div
      className={cx(
        'flex items-start gap-3 p-4 rounded-lg border shadow-lg animate-slide-up',
        getColors(notification.type)
      )}
    >
      <div className="flex-shrink-0 mt-0.5">{getIcon(notification.type)}</div>
      <div className="flex-1 min-w-0">
        <div className="font-medium text-sm">{notification.title}</div>
        {notification.message && (
          <div className="text-sm mt-1 opacity-90">{notification.message}</div>
        )}
      </div>
      <button
        onClick={() => onDismiss(notification.id)}
        className="flex-shrink-0 p-1 rounded hover:bg-black/5 transition-colors"
        aria-label="Dismiss notification"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  )
}
