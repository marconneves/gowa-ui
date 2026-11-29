import { create } from 'zustand'
import {
  answerCall,
  connectCallMedia,
  rejectLiveCall,
  endCall,
  getActiveCall,
  getCall,
  setCallVideo,
  startCall,
  type CallInfo,
} from '@/api/call'
import { resolveCallIce, useCallIce } from './ice-settings'
import { toApiError } from '@/lib/api-error'

/**
 * The device's live call and this browser's media for it. gowa bridges the call to
 * the browser over WebRTC: microphone (G.722) and camera (H.264) go up, the contact's
 * audio and video come down. Only one live call per device; a later offer from another
 * tab or a reload takes the media over.
 */

export interface BrowserStats {
  rttMs?: number
  jitterMs?: number
  packetsLost?: number
  /** Selected ICE path of this browser: host, srflx, prflx or relay (TURN). */
  path?: string
}

interface LiveCallState {
  deviceId: string | null
  call: CallInfo | null
  /** This browser holds the call's media. */
  joined: boolean
  busy: boolean
  muted: boolean
  cameraOn: boolean
  error: string | null
  localStream: MediaStream | null
  remoteStream: MediaStream | null
  browserStats: BrowserStats
  /** Panel visibility (the dock opens itself when a call starts). */
  open: boolean

  setOpen: (open: boolean) => void
  start: (deviceId: string, phone: string, video: boolean) => Promise<void>
  join: () => Promise<void>
  hangUp: () => Promise<void>
  toggleMute: () => void
  toggleCamera: () => Promise<void>
  /** Picks up a call already in progress for the device (reload, API/MCP start). */
  resume: (deviceId: string) => Promise<void>
  /** Answers a ringing incoming call from this browser (camera too when video). */
  answer: (video: boolean) => Promise<void>
  decline: () => Promise<void>
  dismiss: () => void
}

const POLL_MS = 1000

let pc: RTCPeerConnection | null = null
let mic: MediaStream | null = null
let camera: MediaStream | null = null
let videoSender: RTCRtpSender | null = null
let pollTimer: ReturnType<typeof setInterval> | null = null
let statsTimer: ReturnType<typeof setInterval> | null = null
let remoteAudio: HTMLAudioElement | null = null

function errorMessage(error: unknown): string {
  if (error instanceof DOMException && error.name === 'NotAllowedError') {
    return 'Microphone or camera permission was denied'
  }
  if (error instanceof DOMException && error.name === 'NotFoundError') {
    return 'No microphone or camera was found'
  }
  return toApiError(error).message
}

async function getMicrophone(): Promise<MediaStream> {
  return navigator.mediaDevices.getUserMedia({
    audio: {
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true,
      channelCount: 1,
    },
  })
}

async function getCamera(): Promise<MediaStream> {
  if (!camera) {
    camera = await navigator.mediaDevices.getUserMedia({
      video: { width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 15, max: 24 } },
    })
  }
  return camera
}

function stopMedia() {
  if (pollTimer) clearInterval(pollTimer)
  if (statsTimer) clearInterval(statsTimer)
  pollTimer = statsTimer = null
  pc?.close()
  for (const stream of [mic, camera]) stream?.getTracks().forEach((track) => track.stop())
  if (remoteAudio) remoteAudio.srcObject = null
  pc = mic = camera = videoSender = null
}

export const useLiveCall = create<LiveCallState>()((set, get) => {
  const update = (call: CallInfo) => {
    set({ call })
    if (!call.live) {
      stopMedia()
      set({ joined: false, muted: false, cameraOn: false, localStream: null, remoteStream: null })
    }
  }

  const poll = () => {
    if (pollTimer) clearInterval(pollTimer)
    pollTimer = setInterval(async () => {
      const { deviceId, call } = get()
      if (!deviceId || !call) return
      try {
        update(await getCall(deviceId, call.call_id))
      } catch (error) {
        if (toApiError(error).code === 'CALL_NOT_FOUND')
          update({ ...call, live: false, state: 'ended' })
      }
    }, POLL_MS)
  }

  const collectStats = async () => {
    if (!pc) return
    const report = await pc.getStats()
    const stats: BrowserStats = {}
    report.forEach((entry) => {
      if (entry.type === 'candidate-pair' && entry.nominated) {
        if (entry.currentRoundTripTime != null)
          stats.rttMs = Math.round(entry.currentRoundTripTime * 1000)
        const local = report.get(entry.localCandidateId)
        if (local?.candidateType) stats.path = local.candidateType
      }
      if (entry.type === 'inbound-rtp' && entry.kind === 'audio') {
        stats.jitterMs = Math.round((entry.jitter ?? 0) * 1000)
        stats.packetsLost = entry.packetsLost
      }
    })
    set({ browserStats: stats })
  }

  /** Negotiates the browser leg; always with a video transceiver so the camera can be
   * switched on later without renegotiating. */
  const connect = async (deviceId: string, call: CallInfo, withCamera: boolean) => {
    const ice = resolveCallIce(useCallIce.getState())
    pc = new RTCPeerConnection(ice.rtc)
    mic!.getAudioTracks().forEach((track) => pc!.addTrack(track, mic!))
    videoSender = pc.addTransceiver('video', { direction: 'sendrecv' }).sender
    if (withCamera) await videoSender.replaceTrack((await getCamera()).getVideoTracks()[0])
    remoteAudio ??= new Audio()
    remoteAudio.autoplay = true
    pc.ontrack = (event) => {
      if (event.track.kind === 'audio') {
        remoteAudio!.srcObject = new MediaStream([event.track])
        void remoteAudio!.play().catch(() => undefined)
      } else {
        set({ remoteStream: new MediaStream([event.track]) })
      }
    }
    await pc.setLocalDescription(await pc.createOffer())
    await new Promise<void>((resolve) => {
      if (pc!.iceGatheringState === 'complete') return resolve()
      pc!.addEventListener('icegatheringstatechange', () => {
        if (pc?.iceGatheringState === 'complete') resolve()
      })
      setTimeout(resolve, 3000)
    })
    const answer = await connectCallMedia(
      deviceId,
      call.call_id,
      pc.localDescription!.sdp,
      ice.gowa,
    )
    await pc.setRemoteDescription({ type: 'answer', sdp: answer.sdp })
    statsTimer = setInterval(() => void collectStats(), POLL_MS)
    set({ joined: true, localStream: withCamera ? camera : null, cameraOn: withCamera })
  }

  return {
    deviceId: null,
    call: null,
    joined: false,
    busy: false,
    muted: false,
    cameraOn: false,
    error: null,
    localStream: null,
    remoteStream: null,
    browserStats: {},
    open: false,

    setOpen: (open) => set({ open }),

    start: async (deviceId, phone, video) => {
      if (get().call?.live) {
        set({ error: 'A call is already in progress', open: true })
        return
      }
      set({ busy: true, error: null, open: true, deviceId })
      let call: CallInfo | null = null
      try {
        mic = await getMicrophone()
        if (video) await getCamera()
        call = await startCall(deviceId, { phone, video })
        set({ call })
        poll()
        await connect(deviceId, call, video)
      } catch (error) {
        set({ error: errorMessage(error) })
        if (call?.live) await endCall(deviceId, call.call_id).catch(() => undefined)
        stopMedia()
        set({
          joined: false,
          call: call ? { ...call, live: false, state: 'ended' } : null,
          localStream: null,
        })
      } finally {
        set({ busy: false })
      }
    },

    join: async () => {
      const { deviceId, call } = get()
      if (!deviceId || !call?.live) return
      set({ busy: true, error: null })
      try {
        mic = await getMicrophone()
        await connect(deviceId, call, call.video)
      } catch (error) {
        stopMedia()
        poll()
        set({ error: errorMessage(error), joined: false })
      } finally {
        set({ busy: false })
      }
    },

    hangUp: async () => {
      const { deviceId, call } = get()
      if (!deviceId || !call) return
      try {
        update(await endCall(deviceId, call.call_id))
      } catch (error) {
        set({ error: errorMessage(error) })
      }
    },

    toggleMute: () => {
      const muted = !get().muted
      mic?.getAudioTracks().forEach((track) => (track.enabled = !muted))
      set({ muted })
    },

    toggleCamera: async () => {
      const { deviceId, call, cameraOn } = get()
      if (!deviceId || !call || !videoSender) return
      try {
        const next = !cameraOn
        await videoSender.replaceTrack(next ? (await getCamera()).getVideoTracks()[0] : null)
        update(await setCallVideo(deviceId, call.call_id, next))
        set({ cameraOn: next, localStream: next ? camera : null })
      } catch (error) {
        set({ error: errorMessage(error) })
      }
    },

    resume: async (deviceId) => {
      const current = get()
      if (current.call?.live && current.deviceId === deviceId) return
      if (current.call?.live && current.deviceId !== deviceId) return // keep the other device's call
      try {
        const active = await getActiveCall(deviceId)
        if (active?.live) {
          set({ deviceId, call: active, joined: false, open: true })
          poll()
        }
      } catch {
        // Calls disabled or device not ready: nothing to resume.
      }
    },

    answer: async (video) => {
      const { deviceId, call } = get()
      if (!deviceId || !call?.live || call.direction !== 'incoming') return
      set({ busy: true, error: null, open: true })
      try {
        if (!get().joined) {
          mic = await getMicrophone()
          await connect(deviceId, call, video)
        }
        update(await answerCall(deviceId, call.call_id))
      } catch (error) {
        set({ error: errorMessage(error) })
      } finally {
        set({ busy: false })
      }
    },

    decline: async () => {
      const { deviceId, call } = get()
      if (!deviceId || !call?.live) return
      try {
        update(await rejectLiveCall(deviceId, call.call_id))
      } catch (error) {
        set({ error: errorMessage(error) })
      }
    },

    dismiss: () => {
      if (get().call?.live) return
      set({ call: null, error: null, open: false })
    },
  }
})
