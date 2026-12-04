/**
 * 送检顺位单（盲样 + 平行样合并送检）领域模型。
 *
 * 一条送检批次（如 B30）拥有多个「单据版本」；每个版本包含同一批四行顺位，
 * 其中盲样位只保留不透明送检编码与内部保密信息，平行样位带平行瓶序号与
 * 本版分瓶指派的实体瓶。核销签发产生不可变的签发记录，永久绑定实际签发版本。
 */

/** 顺位行对应的样品角色：盲样位不参与分瓶，平行样位对号签发实体瓶。 */
export type PositionRole = 'blind' | 'parallel'

/** 物理实体瓶（分瓶员实际领取、发出的那一只）。 */
export interface BottleEntity {
  /** 实体瓶全局唯一编号，例如 BTL-B30-03B。 */
  bottleId: string
  /** 界面与单据上展示的瓶号/标签。 */
  bottleLabel: string
  /** 瓶体当前存放地点（可选）。 */
  location?: string
  note?: string
}

/** 送检顺位单中的一行（一个顺位）。 */
export interface ManifestPosition {
  /** 顺位号，同一批次同一版本内唯一（1..N）。 */
  seq: number
  role: PositionRole
  /** 发给送检经办/实验室的不透明送检编码，例如 SJ-B30-02。 */
  submissionCode: string
  /** 内部业务编号（盲样编号 / 平行编号），仅内部追溯，绝不进入对外文件。 */
  internalRef?: string
  /** 标准值等盲样保密信息，仅保存在内部数据层，绝不导出。 */
  standardValue?: string
  /** 平行瓶序号（平行样位才有，例如 PB-B30-3）；盲样位为空。 */
  parallelBottleSeq?: string
  /** 本版指派的物理实体瓶编号；版本之间可以不同（B30 第 3 位更正即改这里）。 */
  assignedBottleId?: string
  /** 指派实体瓶的展示标签快照。 */
  assignedBottleLabel?: string
  /** 行备注（内部）。 */
  note?: string
}

/** 送检文件 / 送检顺位单的一个不可变版本快照。 */
export interface ManifestVersion {
  /** 版本主键，例如 B30-V1。 */
  id: string
  /** 所属送检批次，例如 B30。 */
  batchId: string
  /** 版本序号，从 1 开始单调递增。 */
  versionNo: number
  /** 版本短码，例如 B30-V1，会出现在导出文件名与文件内容中。 */
  versionCode: string
  /** 版本可读名称，例如「B30 第1版送检顺位单（旧版）」。 */
  label: string
  /** 生成时间（ISO 字符串）。 */
  createdAt: string
  /** 制单人。 */
  createdBy: string
  /** 更正/生成原因。 */
  reason?: string
  /** 顺位行，按 seq 升序。 */
  positions: ManifestPosition[]
}

/** 送检批次。 */
export interface SubmissionBatch {
  batchId: string
  name: string
  desc?: string
}

/** 核销签发记录：一次「同一批同一版同一顺位」的成功占用，不可变、不可重发。 */
export interface IssuanceRecord {
  /** 记录主键。 */
  recordId: string
  /** 签发号，全局唯一且稳定，重导只回显不重新生成。 */
  issueNo: string
  batchId: string
  /** 实际签发所用版本（追溯的核心依据）。 */
  versionId: string
  versionCode: string
  versionLabel: string
  seq: number
  role: PositionRole
  submissionCode: string
  parallelBottleSeq?: string
  /** 实际发出的实体瓶（取签发版本当时的指派快照）。 */
  bottleId: string
  bottleLabel: string
  /** 提交核销的分瓶员。 */
  operator: string
  /** 提交地点（支持两个地点同时核销的场景）。 */
  location: string
  issuedAt: string
}

/** 送检顺位单持久化状态。 */
export interface SubmissionState {
  schema: number
  batches: SubmissionBatch[]
  /** 物理实体瓶台账。 */
  bottles: BottleEntity[]
  versions: ManifestVersion[]
  issuances: IssuanceRecord[]
  /** 签发号全局流水，保证签发号不重号。 */
  issueSerial: number
  /** 记录主键流水。 */
  recordSerial: number
}

/** 核销签发请求。 */
export interface IssueRequest {
  batchId: string
  versionId: string
  seq: number
  operator?: string
  location?: string
  /** 可选：显式指定实体瓶；缺省使用该版本该顺位的指派瓶。 */
  bottleId?: string
  /** 可注入时间（测试用）。 */
  now?: string
}

export type IssueOutcome =
  | { ok: true; record: IssuanceRecord }
  | {
      ok: false
      code:
        | 'STATE_INVALID'
        | 'BATCH_NOT_FOUND'
        | 'VERSION_NOT_FOUND'
        | 'POSITION_NOT_FOUND'
        | 'NOT_PARALLEL_POSITION'
        | 'BOTTLE_NOT_FOUND'
        | 'ALREADY_ISSUED'
      message: string
      existing?: IssuanceRecord
    }

/** 生成更正新版的请求：以某个版本为底稿，覆盖指定顺位的分瓶指派。 */
export interface CreateRevisionRequest {
  batchId: string
  /** 底稿版本 id；缺省取该批次最新版本。 */
  basedVersionId?: string
  /** 顺位 -> 新指派实体瓶编号。 */
  bottleChanges: Record<number, string>
  reason: string
  createdBy?: string
  now?: string
}

export interface RevisionOutcome {
  ok: boolean
  message: string
  version?: ManifestVersion
}

/** 导出文件投影行（只含可发给送检经办的安全字段）。 */
export interface ExportRow {
  送检批次: string
  单据版本: string
  版本说明: string
  顺位: number
  送检编码: string
  平行瓶序号: string
  分瓶指派瓶号: string
  核销签发号: string
  签发时间: string
}

export interface ExportArtifact {
  filename: string
  content: string
  versionId: string
  rowCount: number
}

/** 盲样批次待办中单个顺位的核对视图。 */
export interface BatchTodoItem {
  batchId: string
  seq: number
  role: PositionRole
  submissionCode: string
  parallelBottleSeq: string
  /** 以最新版本为准的本版指派。 */
  latestVersionId: string
  latestVersionCode: string
  latestBottleId: string
  latestBottleLabel: string
  /** 该顺位在所有版本上的签发记录（按时间升序），用于分清用过哪一版。 */
  issuances: IssuanceRecord[]
  status: '已签发' | '待核销' | '盲样待送检'
  summary: string
}
