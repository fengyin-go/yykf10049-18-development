import type {
  BatchTodoItem,
  CreateRevisionRequest,
  ExportArtifact,
  ExportRow,
  IssuanceRecord,
  IssueOutcome,
  IssueRequest,
  ManifestPosition,
  ManifestVersion,
  RevisionOutcome,
  SubmissionState,
} from '@/data/submission-types'

/** 送检顺位单持久化结构版本。 */
export const SUBMISSION_SCHEMA = 1

/** 对外送检文件中永远不允许出现的保密字段名（含其值投影）。 */
export const FORBIDDEN_EXPORT_TOKENS = ['标准值', 'standardValue', '盲样编号', 'internalRef'] as const

function pad2(value: number): string {
  return String(value).padStart(2, '0')
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}

/**
 * B30 初始场景（验收主线）：
 * - 批次 B30 合并 4 个顺位：1/3/4 为平行样（带平行瓶序号与指派实体瓶），
 *   第 2 位为盲样，对外只见不透明送检编码 SJ-B30-02，标准值只留内部；
 * - 同一批存在两版送检文件：V1（旧版）第 3 位指派实体瓶 BTL-B30-03A，
 *   V2（第 3 瓶更正版）第 3 位改派另一只实体 BTL-B30-03B；
 * - 初始没有任何签发记录，等待分瓶员按实际领取的版本核销。
 */
export function buildSeedState(): SubmissionState {
  const bottles = [
    { bottleId: 'BTL-B30-01', bottleLabel: 'B30 第1顺位实体瓶（P1）', location: '一号分瓶点' },
    { bottleId: 'BTL-B30-03A', bottleLabel: 'B30 第3顺位实体瓶·旧指派 A', location: '一号分瓶点' },
    { bottleId: 'BTL-B30-03B', bottleLabel: 'B30 第3顺位实体瓶·更正指派 B', location: '二号分瓶点' },
    { bottleId: 'BTL-B30-04', bottleLabel: 'B30 第4顺位实体瓶（P4）', location: '一号分瓶点' },
    { bottleId: 'BTL-B30-03C', bottleLabel: 'B30 第3顺位备用实体瓶 C', location: '瓶库' },
  ]

  const common: Array<Omit<ManifestPosition, 'assignedBottleId' | 'assignedBottleLabel'>> = [
    {
      seq: 1,
      role: 'parallel',
      submissionCode: 'SJ-B30-01',
      internalRef: 'DUPL-B30-1',
      parallelBottleSeq: 'PB-B30-1',
    },
    {
      seq: 2,
      role: 'blind',
      submissionCode: 'SJ-B30-02',
      internalRef: 'BLIN-B30-2',
      standardValue: '7.770 mg/L',
      note: '盲样插入位；标准值与盲样身份映射仅限内部核对，禁止进入送检经办文件',
    },
    {
      seq: 3,
      role: 'parallel',
      submissionCode: 'SJ-B30-03',
      internalRef: 'DUPL-B30-3',
      parallelBottleSeq: 'PB-B30-3',
    },
    {
      seq: 4,
      role: 'parallel',
      submissionCode: 'SJ-B30-04',
      internalRef: 'DUPL-B30-4',
      parallelBottleSeq: 'PB-B30-4',
    },
  ]

  const bottleLabelOf = (id: string) => bottles.find((b) => b.bottleId === id)?.bottleLabel ?? id

  const v1Positions: ManifestPosition[] = common.map((position) => {
    if (position.seq === 1) {
      return { ...position, assignedBottleId: 'BTL-B30-01', assignedBottleLabel: bottleLabelOf('BTL-B30-01') }
    }
    if (position.seq === 3) {
      return {
        ...position,
        assignedBottleId: 'BTL-B30-03A',
        assignedBottleLabel: bottleLabelOf('BTL-B30-03A'),
        note: '旧版第3位分瓶指派',
      }
    }
    if (position.seq === 4) {
      return { ...position, assignedBottleId: 'BTL-B30-04', assignedBottleLabel: bottleLabelOf('BTL-B30-04') }
    }
    return { ...position }
  })

  const v2Positions: ManifestPosition[] = common.map((position) => {
    if (position.seq === 1) {
      return { ...position, assignedBottleId: 'BTL-B30-01', assignedBottleLabel: bottleLabelOf('BTL-B30-01') }
    }
    if (position.seq === 3) {
      return {
        ...position,
        assignedBottleId: 'BTL-B30-03B',
        assignedBottleLabel: bottleLabelOf('BTL-B30-03B'),
        note: '第3瓶刚更正为另一只实体',
      }
    }
    if (position.seq === 4) {
      return { ...position, assignedBottleId: 'BTL-B30-04', assignedBottleLabel: bottleLabelOf('BTL-B30-04') }
    }
    return { ...position }
  })

  const versions: ManifestVersion[] = [
    {
      id: 'B30-V1',
      batchId: 'B30',
      versionNo: 1,
      versionCode: 'B30-V1',
      label: 'B30 第1版送检顺位单（旧版）',
      createdAt: '2026-12-03T15:40:00+08:00',
      createdBy: '质控员·林',
      reason: 'B30 批次首次把盲样与平行样品合并到一个送检文件。',
      positions: v1Positions,
    },
    {
      id: 'B30-V2',
      batchId: 'B30',
      versionNo: 2,
      versionCode: 'B30-V2',
      label: 'B30 第2版送检顺位单（第3瓶更正版）',
      createdAt: '2026-12-04T08:42:00+08:00',
      createdBy: '质控员·林',
      reason: '第3顺位分瓶指派更正：BTL-B30-03A（旧实体）更换为 BTL-B30-03B（另一只实体）；旧版 B30-V1 原样保留，已打开的旧文件仍可按旧版核销。',
      positions: v2Positions,
    },
  ]

  return {
    schema: SUBMISSION_SCHEMA,
    batches: [
      {
        batchId: 'B30',
        name: 'B30 质控盲样合并送检批次',
        desc: '盲样插入批次 B30：四行顺位，第 2 位为盲样（只给送检编码），1/3/4 为平行样。',
      },
    ],
    bottles: clone(bottles),
    versions,
    issuances: [],
    issueSerial: 0,
    recordSerial: 0,
  }
}

export function listBatchVersions(state: SubmissionState, batchId: string): ManifestVersion[] {
  return state.versions
    .filter((version) => version.batchId === batchId)
    .sort((a, b) => a.versionNo - b.versionNo)
}

export function findVersion(
  state: SubmissionState,
  batchId: string,
  versionId: string,
): ManifestVersion | undefined {
  return state.versions.find((version) => version.batchId === batchId && version.id === versionId)
}

/** 同一批同一版内顺位号必须唯一：不允许一个顺位被两行占用。 */
export function assertUniqueSequences(positions: ManifestPosition[]): number[] {
  const seen = new Set<number>()
  const duplicates: number[] = []
  for (const position of positions) {
    if (seen.has(position.seq)) duplicates.push(position.seq)
    seen.add(position.seq)
  }
  return duplicates
}

export function findIssuance(
  state: SubmissionState,
  batchId: string,
  versionId: string,
  seq: number,
): IssuanceRecord | undefined {
  return state.issuances.find(
    (record) => record.batchId === batchId && record.versionId === versionId && record.seq === seq,
  )
}

/**
 * 核销签发的纯状态转移：校验「同一批同一版同一顺位只允许占用一次」，
 * 成功则追加不可变签发记录。不直接读写存储，便于并发串行化与测试。
 */
export function tryIssue(
  state: SubmissionState,
  request: IssueRequest,
): { outcome: IssueOutcome; next: SubmissionState | null } {
  const batch = state.batches.find((item) => item.batchId === request.batchId)
  if (!batch) {
    return {
      next: null,
      outcome: { ok: false, code: 'BATCH_NOT_FOUND', message: `没有找到送检批次 ${request.batchId}` },
    }
  }
  const version = findVersion(state, request.batchId, request.versionId)
  if (!version) {
    return {
      next: null,
      outcome: {
        ok: false,
        code: 'VERSION_NOT_FOUND',
        message: `没有找到 ${request.batchId} 的送检单据版本 ${request.versionId}`,
      },
    }
  }
  const position = version.positions.find((item) => item.seq === request.seq)
  if (!position) {
    return {
      next: null,
      outcome: {
        ok: false,
        code: 'POSITION_NOT_FOUND',
        message: `${version.versionCode} 没有第 ${request.seq} 顺位`,
      },
    }
  }
  if (position.role !== 'parallel') {
    return {
      next: null,
      outcome: {
        ok: false,
        code: 'NOT_PARALLEL_POSITION',
        message: `第 ${request.seq} 顺位是盲样位（送检编码 ${position.submissionCode}），不参与平行瓶分瓶签发`,
      },
    }
  }

  const existing = findIssuance(state, request.batchId, version.id, request.seq)
  if (existing) {
    return {
      next: null,
      outcome: {
        ok: false,
        code: 'ALREADY_ISSUED',
        existing,
        message:
          `${request.batchId} ${version.versionCode} 第 ${request.seq} 顺位已按该版核销签发 ` +
          `（签发号 ${existing.issueNo}，实体瓶 ${existing.bottleId}）。同一批同一版同一顺位不允许占用两次，` +
          `本次提交不再发出实体瓶。`,
      },
    }
  }

  const bottleId = request.bottleId ?? position.assignedBottleId
  const bottle = state.bottles.find((item) => item.bottleId === bottleId)
  if (!bottle) {
    return {
      next: null,
      outcome: {
        ok: false,
        code: 'BOTTLE_NOT_FOUND',
        message: `实体瓶台账中没有编号 ${String(bottleId)} 的实体瓶`,
      },
    }
  }

  const issueSerial = state.issueSerial + 1
  const recordSerial = state.recordSerial + 1
  const record: IssuanceRecord = {
    recordId: `ISS-${String(recordSerial).padStart(6, '0')}`,
    issueNo:
      `QF-${request.batchId}-V${version.versionNo}-S${pad2(request.seq)}-${String(issueSerial).padStart(4, '0')}`,
    batchId: request.batchId,
    versionId: version.id,
    versionCode: version.versionCode,
    versionLabel: version.label,
    seq: request.seq,
    role: position.role,
    submissionCode: position.submissionCode,
    parallelBottleSeq: position.parallelBottleSeq,
    bottleId: bottle.bottleId,
    bottleLabel: bottle.bottleLabel,
    operator: request.operator?.trim() || '分瓶员',
    location: request.location?.trim() || '默认分瓶点',
    issuedAt: request.now ?? new Date().toISOString(),
  }

  const next: SubmissionState = {
    ...state,
    issueSerial,
    recordSerial,
    issuances: [...state.issuances, record],
  }
  return { outcome: { ok: true, record }, next }
}

/**
 * 以某一版为底稿生成更正新版（更换第 3 瓶之类的分瓶指派更正）。
 * 旧版本快照保持不变，保证「旧文件打开后更换第 3 瓶」仍能区分新旧版本并各自追溯。
 */
export function createRevisionInState(
  state: SubmissionState,
  request: CreateRevisionRequest,
): { outcome: RevisionOutcome; next: SubmissionState | null } {
  const batch = state.batches.find((item) => item.batchId === request.batchId)
  if (!batch) {
    return { next: null, outcome: { ok: false, message: `没有找到送检批次 ${request.batchId}` } }
  }
  const versions = listBatchVersions(state, request.batchId)
  const base = request.basedVersionId
    ? findVersion(state, request.batchId, request.basedVersionId)
    : versions[versions.length - 1]
  if (!base) {
    return { next: null, outcome: { ok: false, message: `没有找到 ${request.batchId} 的底稿版本` } }
  }

  const changes = new Map<number, string>()
  for (const [rawSeq, bottleId] of Object.entries(request.bottleChanges)) {
    const seq = Number(rawSeq)
    if (!Number.isInteger(seq)) {
      return { next: null, outcome: { ok: false, message: `更正顺位号无效：${rawSeq}` } }
    }
    const position = base.positions.find((item) => item.seq === seq)
    if (!position) {
      return { next: null, outcome: { ok: false, message: `${base.versionCode} 没有第 ${seq} 顺位，不能更正` } }
    }
    if (position.role !== 'parallel') {
      return {
        next: null,
        outcome: { ok: false, message: `第 ${seq} 顺位是盲样位，没有分瓶指派可更正` },
      }
    }
    if (!state.bottles.some((bottle) => bottle.bottleId === bottleId)) {
      return { next: null, outcome: { ok: false, message: `实体瓶台账中没有 ${bottleId}` } }
    }
    changes.set(seq, bottleId)
  }
  if (changes.size === 0) {
    return { next: null, outcome: { ok: false, message: '没有需要更正的分瓶指派' } }
  }
  if (!request.reason.trim()) {
    return { next: null, outcome: { ok: false, message: '请填写更正原因，便于回查版本差异' } }
  }

  const positions: ManifestPosition[] = base.positions.map((position) => {
    const bottleId = changes.get(position.seq)
    if (!bottleId) return { ...position }
    const bottle = state.bottles.find((item) => item.bottleId === bottleId)
    return {
      ...position,
      assignedBottleId: bottleId,
      assignedBottleLabel: bottle?.bottleLabel ?? bottleId,
      note: `基于 ${base.versionCode} 更正分瓶实体`,
    }
  })

  const duplicates = assertUniqueSequences(positions)
  if (duplicates.length) {
    return {
      next: null,
      outcome: { ok: false, message: `新版本顺位重复：第 ${duplicates.join('、')} 位被占用两次` },
    }
  }

  const versionNo = versions.reduce((max, version) => Math.max(max, version.versionNo), 0) + 1
  const version: ManifestVersion = {
    id: `${request.batchId}-V${versionNo}`,
    batchId: request.batchId,
    versionNo,
    versionCode: `${request.batchId}-V${versionNo}`,
    label: `${request.batchId} 第${versionNo}版送检顺位单（分瓶更正版）`,
    createdAt: request.now ?? new Date().toISOString(),
    createdBy: request.createdBy?.trim() || '质控员',
    reason: request.reason.trim(),
    positions,
  }

  return {
    outcome: { ok: true, message: `已生成新版本 ${version.versionCode}`, version },
    next: { ...state, versions: [...state.versions, version] },
  }
}

function csvCell(value: unknown): string {
  let text = value === null || value === undefined ? '' : String(value)
  if (/^[=+@-]/.test(text)) text = `'${text}`
  return `"${text.replace(/"/g, '""')}"`
}

/**
 * 构造发给送检经办的安全导出投影：
 * 只取允许出现在对外文件里的列；标准值、内部盲样编号等一律不投影。
 * 已签发顺位回显既有签发号，导出动作本身绝不生成签发号（重导不重发）。
 */
export function buildExportRows(state: SubmissionState, version: ManifestVersion): ExportRow[] {
  return [...version.positions]
    .sort((a, b) => a.seq - b.seq)
    .map((position) => {
      const record = findIssuance(state, version.batchId, version.id, position.seq)
      return {
        送检批次: version.batchId,
        单据版本: version.versionCode,
        版本说明: version.versionNo === 1 ? '第1版（旧版）' : `第${version.versionNo}版（分瓶更正版）`,
        顺位: position.seq,
        送检编码: position.submissionCode,
        平行瓶序号: position.role === 'parallel' ? position.parallelBottleSeq ?? '' : '',
        分瓶指派瓶号: position.role === 'parallel' ? position.assignedBottleId ?? '' : '',
        核销签发号: record?.issueNo ?? '',
        签发时间: record?.issuedAt ?? '',
      }
    })
}

export const EXPORT_HEADERS: Array<keyof ExportRow> = [
  '送检批次',
  '单据版本',
  '版本说明',
  '顺位',
  '送检编码',
  '平行瓶序号',
  '分瓶指派瓶号',
  '核销签发号',
  '签发时间',
]

/** 生成送检文件（CSV，带 BOM）。不写状态、不产生签发号。 */
export function buildExportArtifact(
  state: SubmissionState,
  batchId: string,
  versionId: string,
): ExportArtifact {
  const version = findVersion(state, batchId, versionId)
  if (!version) throw new Error(`没有找到 ${batchId} 的送检单据版本 ${versionId}`)
  const rows = buildExportRows(state, version)
  const lines = [EXPORT_HEADERS.map((header) => csvCell(header)).join(',')]
  for (const row of rows) {
    lines.push(EXPORT_HEADERS.map((header) => csvCell(row[header])).join(','))
  }
  return {
    filename: `${batchId}-送检顺位单-${version.versionCode}.csv`,
    content: `\uFEFF${lines.join('\n')}`,
    versionId: version.id,
    rowCount: rows.length,
  }
}

/** 安全自检：导出文本不得包含标准值等保密明文或内部编号。 */
export function assertExportSafe(content: string): void {
  const leaked = FORBIDDEN_EXPORT_TOKENS.filter((token) => content.includes(token))
  if (leaked.length) throw new Error(`送检文件包含禁止外发的字段：${leaked.join('、')}`)
}

/**
 * 盲样批次待办：以最新版顺位为核对清单，汇总每个顺位在所有版本上的签发记录，
 * 使回查时能分清某只瓶实际是按哪一版签发的。
 */
export function selectBatchTodo(state: SubmissionState, batchId: string): BatchTodoItem[] {
  const versions = listBatchVersions(state, batchId)
  const latest = versions[versions.length - 1]
  if (!latest) return []
  return [...latest.positions]
    .sort((a, b) => a.seq - b.seq)
    .map((position) => {
      const records = state.issuances
        .filter((record) => record.batchId === batchId && record.seq === position.seq)
        .sort((a, b) => a.issuedAt.localeCompare(b.issuedAt) || a.versionCode.localeCompare(b.versionCode))
      const latestBottle = state.bottles.find((bottle) => bottle.bottleId === position.assignedBottleId)
      const status: BatchTodoItem['status'] = records.length
        ? '已签发'
        : position.role === 'blind'
          ? '盲样待送检'
          : '待核销'
      const summary = records.length
        ? records
            .map(
              (record) =>
                `第${record.seq}位按 ${record.versionCode}（${record.versionLabel}）签发：` +
                `实体瓶 ${record.bottleId}（${record.bottleLabel}），签发号 ${record.issueNo}，` +
                `核销方 ${record.operator}/${record.location}`,
            )
            .join(' ｜ ')
        : position.role === 'blind'
          ? `第${position.seq}位为盲样，对外仅见送检编码 ${position.submissionCode}，等待送检核对`
          : `第${position.seq}位平行样 ${position.parallelBottleSeq ?? ''} 等待按 ${latest.versionCode} 核销签发，指派实体瓶 ${position.assignedBottleId ?? '—'}`
      return {
        batchId,
        seq: position.seq,
        role: position.role,
        submissionCode: position.submissionCode,
        parallelBottleSeq: position.parallelBottleSeq ?? '',
        latestVersionId: latest.id,
        latestVersionCode: latest.versionCode,
        latestBottleId: position.assignedBottleId ?? '',
        latestBottleLabel: latestBottle?.bottleLabel ?? position.assignedBottleLabel ?? '',
        issuances: records,
        status,
        summary,
      }
    })
}

/** 批次签发进度统计。 */
export function batchIssueStats(state: SubmissionState, batchId: string) {
  const versions = listBatchVersions(state, batchId)
  const parallelSeqs = new Set<number>()
  for (const version of versions) {
    for (const position of version.positions) {
      if (position.role === 'parallel') parallelSeqs.add(position.seq)
    }
  }
  const issuedKeys = new Set(
    state.issuances.filter((r) => r.batchId === batchId).map((r) => `${r.versionId}:${r.seq}`),
  )
  return {
    versionCount: versions.length,
    issuanceCount: state.issuances.filter((r) => r.batchId === batchId).length,
    parallelPositionCount: parallelSeqs.size,
    occupiedKeys: issuedKeys.size,
  }
}
