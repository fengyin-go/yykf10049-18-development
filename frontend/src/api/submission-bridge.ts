import * as submissionService from './submission-service'

declare global {
  interface Window {
    __SUBMISSION__?: SubmissionBridge
  }
}

/**
 * 本地验收桥：把送检顺位单的只读/写动作挂到 window.__SUBMISSION__，
 * 便于仓外验收脚本在页面上下文里直接驱动并发核销与导出核对；
 * 普通用户仍只通过界面操作。
 */
export interface SubmissionBridge {
  getState: () => ReturnType<typeof submissionService.getSubmissionState>
  exportCsv: (batchId: string, versionId: string) => ReturnType<typeof submissionService.exportSubmissionFile>
  download: (batchId: string, versionId: string) => ReturnType<typeof submissionService.downloadSubmissionFile>
  issue: (request: Parameters<typeof submissionService.issueSequenceBottle>[0]) => ReturnType<typeof submissionService.issueSequenceBottle>
  issueSync: (request: Parameters<typeof submissionService.issueSequenceBottleSync>[0]) => ReturnType<typeof submissionService.issueSequenceBottleSync>
  createRevision: (request: Parameters<typeof submissionService.createSubmissionRevision>[0]) => ReturnType<typeof submissionService.createSubmissionRevision>
  reset: () => ReturnType<typeof submissionService.resetSubmission>
}

export function installSubmissionBridge(): void {
  if (typeof window === 'undefined') return
  const bridge: SubmissionBridge = {
    getState: submissionService.getSubmissionState,
    exportCsv: submissionService.exportSubmissionFile,
    download: submissionService.downloadSubmissionFile,
    issue: submissionService.issueSequenceBottle,
    issueSync: submissionService.issueSequenceBottleSync,
    createRevision: submissionService.createSubmissionRevision,
    reset: submissionService.resetSubmission,
  }
  ;(window as unknown as { __SUBMISSION__?: SubmissionBridge }).__SUBMISSION__ = bridge
}
