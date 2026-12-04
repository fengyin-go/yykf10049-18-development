import {
  buildExportArtifact,
  createRevisionInState,
  tryIssue,
} from '@/domain/submission'
import {
  loadSubmissionState,
  resetSubmissionState,
  saveSubmissionState,
} from '@/data/submission-store'
import type {
  CreateRevisionRequest,
  ExportArtifact,
  IssueOutcome,
  IssueRequest,
  RevisionOutcome,
  SubmissionState,
} from '@/data/submission-types'

/**
 * 送检顺位单本地服务：UI 与（可能的）外部验收脚本统一走这里。
 * 所有写动作都经过串行队列 + 跨标签页锁，保证「两个地点同时提交核销」时
 * 同一批同一版同一顺位只有一次成功占用。
 */

let writeQueue: Promise<unknown> = Promise.resolve()

/** 同 realm 内把写操作排成串行，read-check-write 临界区不与其他写动作交错。 */
function enqueue<T>(job: () => T | Promise<T>): Promise<T> {
  const run = writeQueue.then(async () => job())
  writeQueue = run.then(
    () => undefined,
    () => undefined,
  )
  return run
}

/** 跨标签页/跨地点的最佳努力互斥（同源 Web Locks）；不支持或被拒绝时退化为直接执行。 */
function withCrossTabLock<T>(job: () => T): Promise<T> {
  const locks = typeof navigator !== 'undefined' ? navigator.locks : undefined
  if (locks && typeof locks.request === 'function') {
    try {
      return new Promise<T>((resolve, reject) => {
        locks.request('field-sampler-submission-write', () => {
          try {
            resolve(job())
          } catch (error) {
            reject(error)
          }
        }).catch(() => {
          // 锁不可用（如非安全上下文）时直接在当前 realm 执行，串行队列仍保证同页互斥。
          try {
            resolve(job())
          } catch (error) {
            reject(error)
          }
        })
      })
    } catch {
      return Promise.resolve().then(job)
    }
  }
  return Promise.resolve().then(job)
}

export function getSubmissionState(): SubmissionState {
  return loadSubmissionState()
}

/** 同步核销签发核心（单次调用本身即原子完成 read-check-write）。 */
export function issueSequenceBottleSync(request: IssueRequest): IssueOutcome {
  const state = loadSubmissionState()
  const { outcome, next } = tryIssue(state, request)
  if (outcome.ok && next) {
    saveSubmissionState(next)
  }
  return outcome
}

/** 异步核销签发：并发调用也只会有一个请求成功占用该顺位。 */
export function issueSequenceBottle(request: IssueRequest): Promise<IssueOutcome> {
  return enqueue(() =>
    withCrossTabLock(() => issueSequenceBottleSync(request)),
  )
}

export function createSubmissionRevision(request: CreateRevisionRequest): Promise<RevisionOutcome> {
  return enqueue(() =>
    withCrossTabLock(() => {
      const state = loadSubmissionState()
      const { outcome, next } = createRevisionInState(state, request)
      if (outcome.ok && next) saveSubmissionState(next)
      return outcome
    }),
  )
}

export function resetSubmission(): SubmissionState {
  return resetSubmissionState()
}

/** 只生成安全导出文件内容，不触碰签发记录（重导不会重发已办号）。 */
export function exportSubmissionFile(batchId: string, versionId: string): ExportArtifact {
  return buildExportArtifact(loadSubmissionState(), batchId, versionId)
}

/** 触发浏览器下载送检文件，返回产物元信息。 */
export function downloadSubmissionFile(batchId: string, versionId: string): ExportArtifact {
  const artifact = exportSubmissionFile(batchId, versionId)
  const blob = new Blob([artifact.content], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = artifact.filename
  document.body.appendChild(anchor)
  anchor.click()
  document.body.removeChild(anchor)
  URL.revokeObjectURL(url)
  return artifact
}
