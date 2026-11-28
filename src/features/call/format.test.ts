import { describe, expect, it } from 'vitest'
import {
  describeCall,
  dialableNumber,
  formatCallDuration,
  isUnsuccessfulCall,
  parseCallMetadata,
} from '@/features/call/format'

describe('formatCallDuration', () => {
  it.each([
    [0, '0:00'],
    [5.4, '0:05'],
    [65, '1:05'],
    [3725, '1:02:05'],
    [undefined, '0:00'],
  ])('%s -> %s', (input, expected) => {
    expect(formatCallDuration(input)).toBe(expected)
  })
})

describe('describeCall', () => {
  it('summarises answered outgoing calls with their duration', () => {
    const meta = {
      call_id: 'A',
      auto_rejected: false,
      direction: 'outgoing' as const,
      video: true,
      state: 'ended' as const,
      accepted_at: '2026-11-28T10:00:00Z',
      duration_sec: 125,
    }
    expect(describeCall(meta, true)).toBe('Outgoing video call · 2:05')
    expect(isUnsuccessfulCall(meta, true)).toBe(false)
  })

  it('names the reason of unanswered outgoing calls', () => {
    const meta = {
      call_id: 'B',
      auto_rejected: false,
      direction: 'outgoing' as const,
      state: 'ended' as const,
      reason: 'no_answer',
    }
    expect(describeCall(meta, true)).toBe('Outgoing call · No answer')
    expect(isUnsuccessfulCall(meta, true)).toBe(true)
  })

  it('treats legacy incoming rows (no direction) by is_from_me', () => {
    expect(describeCall({ call_id: 'C', auto_rejected: true }, false)).toBe(
      'Incoming call · auto-rejected',
    )
    expect(describeCall({ call_id: 'D', auto_rejected: false }, false)).toBe(
      'Incoming call · Missed',
    )
  })

  it('shows the live state of a call in progress', () => {
    expect(
      describeCall(
        { call_id: 'E', auto_rejected: false, direction: 'outgoing', state: 'ringing' },
        true,
      ),
    ).toBe('Outgoing call · Ringing…')
  })
})

describe('parseCallMetadata', () => {
  it('parses JSON and tolerates garbage', () => {
    expect(parseCallMetadata('{"call_id":"X","auto_rejected":false}')?.call_id).toBe('X')
    expect(parseCallMetadata('nope')).toBeNull()
    expect(parseCallMetadata(undefined)).toBeNull()
  })
})

describe('dialableNumber', () => {
  it.each([
    ['5511999999999@s.whatsapp.net', '5511999999999'],
    ['5511999999999:12@s.whatsapp.net', '5511999999999'],
    ['123456789012345@lid', '123456789012345'],
    ['120363000000000@g.us', ''],
    ['status@broadcast', ''],
  ])('%s -> %s', (jid, expected) => {
    expect(dialableNumber(jid)).toBe(expected)
  })
})

describe('incoming live calls', () => {
  it('summarises answered incoming calls with their duration', () => {
    const answered = {
      call_id: 'F',
      auto_rejected: false,
      direction: 'incoming' as const,
      state: 'ended' as const,
      accepted_at: '2026-11-28T10:00:00Z',
      duration_sec: 61,
    }
    expect(describeCall(answered, false)).toBe('Incoming call · 1:01')
    expect(isUnsuccessfulCall(answered, false)).toBe(false)
  })

  it('names calls answered or declined on another device', () => {
    const elsewhere = {
      call_id: 'G',
      auto_rejected: false,
      direction: 'incoming' as const,
      state: 'ended' as const,
      reason: 'answered_elsewhere',
    }
    expect(describeCall(elsewhere, false)).toBe('Incoming call · Answered on another device')
    expect(isUnsuccessfulCall(elsewhere, false)).toBe(true)
  })

  it('shows a ringing incoming call', () => {
    expect(
      describeCall(
        { call_id: 'H', auto_rejected: false, direction: 'incoming', state: 'ringing' },
        false,
      ),
    ).toBe('Incoming call · Ringing…')
  })
})
