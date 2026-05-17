/**
 * VoiceOverlay.tsx — overlay for voice input/output states.
 *
 * Shows when voice recording is active or when TTS playback is happening.
 * Provides visual feedback for voice interactions with the agent.
 */

import { Mic, MicOff, Volume2, Loader2 } from 'lucide-react'
import { cx } from '@/lib/util'

interface VoiceOverlayProps {
  state: 'idle' | 'recording' | 'processing' | 'speaking' | 'error'
  errorMessage?: string
  onClose?: () => void
}

export function VoiceOverlay({ state, errorMessage, onClose }: VoiceOverlayProps) {
  if (state === 'idle') return null

  const getStateInfo = () => {
    switch (state) {
      case 'recording':
        return {
          icon: <Mic className="w-8 h-8 text-red-500 animate-pulse" />,
          title: 'Listening...',
          description: 'Speak your question or command',
          bgColor: 'bg-red-50',
          borderColor: 'border-red-200',
        }
      case 'processing':
        return {
          icon: <Loader2 className="w-8 h-8 text-blue-500 animate-spin" />,
          title: 'Processing...',
          description: 'Transcribing your voice input',
          bgColor: 'bg-blue-50',
          borderColor: 'border-blue-200',
        }
      case 'speaking':
        return {
          icon: <Volume2 className="w-8 h-8 text-green-500 animate-pulse" />,
          title: 'Speaking...',
          description: 'Agent is responding',
          bgColor: 'bg-green-50',
          borderColor: 'border-green-200',
        }
      case 'error':
        return {
          icon: <MicOff className="w-8 h-8 text-gray-500" />,
          title: 'Voice Error',
          description: errorMessage || 'Something went wrong',
          bgColor: 'bg-gray-50',
          borderColor: 'border-gray-200',
        }
      default:
        return null
    }
  }

  const stateInfo = getStateInfo()
  if (!stateInfo) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 backdrop-blur-sm">
      <div
        className={cx(
          'bg-white rounded-2xl shadow-2xl p-8 max-w-md w-full mx-4 border-2',
          stateInfo.bgColor,
          stateInfo.borderColor
        )}
      >
        <div className="flex flex-col items-center text-center">
          <div className="mb-4">{stateInfo.icon}</div>
          <h2 className="text-xl font-semibold text-gray-900 mb-2">
            {stateInfo.title}
          </h2>
          <p className="text-gray-600 mb-6">{stateInfo.description}</p>

          {state === 'error' && onClose && (
            <button
              onClick={onClose}
              className="px-6 py-2 bg-gray-900 text-white rounded-lg hover:bg-gray-800 transition-colors"
            >
              Dismiss
            </button>
          )}

          {state === 'recording' && onClose && (
            <button
              onClick={onClose}
              className="px-6 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors"
            >
              Stop Recording
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
