import { buildSeedState } from '../domain/submission'
import type { SubmissionState } from './submission-types'

/**
 * 送检顺位单独立持久化键：与工作台通用记录 `field-sampler:entries` 分开，
 * 版本快照、签发记录与实体瓶台账整体落盘，刷新/重开浏览器仍在。
 */
export const SUBMISSION_STORAGE_KEY = 'field-sampler:submission-state:v1'

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}

function persist(state: SubmissionState): void {
  if (typeof window !== 'undefined' && window.localStorage) {
    window.localStorage.setItem(SUBMISSION_STORAGE_KEY, JSON.stringify(state))
  }
}

/** 读取送检顺位单状态；首次打开用 B30 场景播种并落盘。 */
export function loadSubmissionState(): SubmissionState {
  if (typeof window === 'undefined' || !window.localStorage) {
    return buildSeedState()
  }
  const raw = window.localStorage.getItem(SUBMISSION_STORAGE_KEY)
  if (!raw) {
    const seed = buildSeedState()
    persist(seed)
    return seed
  }
  try {
    const parsed = JSON.parse(raw) as SubmissionState
    if (
      !parsed ||
      parsed.schema !== 1 ||
      !Array.isArray(parsed.versions) ||
      !Array.isArray(parsed.issuances) ||
      !Array.isArray(parsed.bottles) ||
      !Array.isArray(parsed.batches)
    ) {
      throw new Error('送检顺位单数据结构不完整')
    }
    return parsed
  } catch {
    const seed = buildSeedState()
    persist(seed)
    return seed
  }
}

export function saveSubmissionState(state: SubmissionState): void {
  persist(state)
}

/** 回到 B30 初始两版场景（清空签发记录），供验收重复演练。 */
export function resetSubmissionState(): SubmissionState {
  const seed = clone(buildSeedState())
  persist(seed)
  return seed
}
