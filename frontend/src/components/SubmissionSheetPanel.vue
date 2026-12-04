<template>
  <section class="submission-panel" data-testid="submission-panel" :data-batch="batchId">
    <div class="sub-head">
      <div class="sub-head-text">
        <h3 class="sub-title">
          送检顺位单 · {{ batchId }}
          <span class="sub-badge">盲样 + 平行样合并送检</span>
        </h3>
        <p class="sub-desc">
          同一批同一版的顺位只允许占用一次；平行样品按实际领取的版本对号核销分瓶，
          签发记录永久绑定实际版本与实体瓶。发给送检经办的文件只含送检编码与平行瓶序号，
          不含标准值或可反推盲样身份的明文。
        </p>
      </div>
      <div class="sub-head-actions">
        <button class="btn" data-testid="submission-refresh" type="button" @click="reload">刷新核对</button>
        <button class="btn ghost" data-testid="submission-reset" type="button" @click="onReset">恢复 B30 场景</button>
      </div>
    </div>

    <div class="sub-stats" data-testid="submission-stats">
      <span class="sub-stat"><strong>{{ stats.versionCount }}</strong> 个单据版本</span>
      <span class="sub-stat"><strong>{{ stats.issuanceCount }}</strong> 条签发记录</span>
      <span class="sub-stat">平行顺位 <strong>{{ stats.parallelPositionCount }}</strong> 个</span>
      <span class="sub-stat hint">当前选中：{{ selectedVersion?.versionCode ?? '—' }}</span>
    </div>

    <p v-if="message" class="sub-message" :class="message.type" data-testid="submission-message" role="status">
      {{ message.text }}
    </p>

    <div class="version-block">
      <div class="version-tabs" role="tablist" aria-label="送检单据版本" data-testid="version-tabs">
        <button
          v-for="version in batchVersions"
          :key="version.id"
          class="version-tab"
          :class="{ active: version.id === selectedVersionId }"
          type="button"
          role="tab"
          :aria-selected="version.id === selectedVersionId"
          :data-testid="`version-tab-${version.id}`"
          :data-version-no="version.versionNo"
          @click="selectVersion(version.id)"
        >
          <span class="version-code">{{ version.versionCode }}</span>
          <span class="version-name">{{ versionLabelShort(version) }}</span>
          <span v-if="issuedCount(version.id)" class="version-badge">已签发 {{ issuedCount(version.id) }}</span>
        </button>
      </div>

      <div v-if="selectedVersion" class="version-meta" data-testid="version-meta">
        <span>制单：{{ selectedVersion.createdBy }}</span>
        <span>生成：{{ formatTime(selectedVersion.createdAt) }}</span>
        <span v-if="selectedVersion.reason" class="version-reason">说明：{{ selectedVersion.reason }}</span>
        <div class="version-export-row">
          <button
            class="btn primary"
            data-testid="export-selected-version"
            type="button"
            @click="onExportVersion(selectedVersion.id)"
          >
            导出 {{ selectedVersion.versionCode }} 送检文件（四行 CSV）
          </button>
          <button
            v-for="version in batchVersions"
            :key="`quick-export-${version.id}`"
            class="btn"
            type="button"
            :data-testid="`export-manifest-${version.id}`"
            @click="onExportVersion(version.id)"
          >
            直接导出 {{ version.versionCode }}
          </button>
        </div>
      </div>
    </div>

    <div class="table-scroll">
      <table class="data-table submission-table">
        <thead>
          <tr>
            <th>顺位</th>
            <th>送检编码</th>
            <th>角色</th>
            <th>平行瓶序号</th>
            <th>本版分瓶指派实体瓶</th>
            <th>核销签发</th>
            <th>操作</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="position in selectedVersion?.positions ?? []"
            :key="`${selectedVersion?.id ?? 'none'}-${position.seq}`"
            :data-testid="`manifest-row-${selectedVersion?.id ?? 'none'}-${position.seq}`"
            :data-batch="batchId"
            :data-version="selectedVersion?.id ?? ''"
            :data-seq="position.seq"
            :data-role="position.role"
          >
            <td class="seq-cell" data-testid="pos-seq">{{ position.seq }}</td>
            <td class="code-cell" data-testid="pos-code">{{ position.submissionCode }}</td>
            <td>
              <span class="role-tag" :class="position.role">{{ position.role === 'blind' ? '盲样位' : '平行样' }}</span>
            </td>
            <td :data-testid="`pos-parallel-${position.seq}`">{{ position.parallelBottleSeq || '—' }}</td>
            <td :data-testid="`pos-bottle-${position.seq}`">
              <template v-if="position.assignedBottleId">
                <strong class="bottle-id">{{ position.assignedBottleId }}</strong>
                <span class="bottle-label">{{ position.assignedBottleLabel }}</span>
              </template>
              <span v-else class="muted">盲样不分瓶</span>
            </td>
            <td :data-testid="`pos-issue-${position.seq}`">
              <template v-if="currentIssue(position.seq)">
                <span class="issue-no">{{ currentIssue(position.seq)?.issueNo }}</span>
                <span class="issue-time">{{ formatTime(currentIssue(position.seq)?.issuedAt ?? '') }}</span>
              </template>
              <span v-else class="muted">未核销</span>
            </td>
            <td class="row-actions">
              <button
                v-if="position.role === 'parallel' && selectedVersion"
                class="btn primary small"
                type="button"
                :data-testid="`issue-button-${selectedVersion.id}-${position.seq}`"
                :disabled="Boolean(currentIssue(position.seq)) || busyKey === issueKey(position.seq)"
                @click="onIssue(position)"
              >
                {{ currentIssue(position.seq) ? '已核销签发' : busyKey === issueKey(position.seq) ? '核销中…' : '核销签发分瓶' }}
              </button>
              <span v-else class="muted">盲样位无分瓶动作</span>
            </td>
          </tr>
          <tr v-if="!selectedVersion || !selectedVersion.positions.length">
            <td colspan="7" class="empty-state">该批次还没有送检顺位单版本</td>
          </tr>
        </tbody>
      </table>
    </div>

    <div class="issue-console">
      <label class="console-field">
        <span>核销地点 / 提交方</span>
        <input v-model="issueLocation" data-testid="issue-location" placeholder="如：一号分瓶点 / 二号分瓶点" />
      </label>
      <label class="console-field">
        <span>分瓶员</span>
        <input v-model="issueOperator" data-testid="issue-operator" placeholder="分瓶员姓名" />
      </label>
      <p class="concurrency-note" data-testid="concurrency-note">
        并发保护：同一批同一版同一顺位只允许一次成功占用。即便两个地点同时提交核销，
        也只给一只实体瓶发出同一顺位，后到提交收到「已占用」回执；重导只回显既有签发号，不会重发已办号。
      </p>
    </div>

    <form class="revision-form" data-testid="revision-form" @submit.prevent="onCreateRevision">
      <h4>更换第 3 瓶 / 更正分瓶指派并生成新版</h4>
      <p class="form-hint">
        以当前选中版本「{{ selectedVersion?.versionCode }}」为底稿，更换某个平行顺位的实体瓶后生成不可变新版本；
        旧版文件原样保留，已经按旧版签发的瓶仍用旧版追溯。
      </p>
      <div class="revision-fields">
        <label class="console-field">
          <span>更正顺位</span>
          <select v-model.number="revSeq" data-testid="rev-seq">
            <option v-for="position in parallelPositions" :key="position.seq" :value="position.seq">
              第 {{ position.seq }} 位（{{ position.parallelBottleSeq }}，现指派 {{ position.assignedBottleId }}）
            </option>
          </select>
        </label>
        <label class="console-field">
          <span>更正为另一只实体瓶</span>
          <select v-model="revBottleId" data-testid="rev-bottle">
            <option v-for="bottle in state.bottles" :key="bottle.bottleId" :value="bottle.bottleId">
              {{ bottle.bottleId }} · {{ bottle.bottleLabel }}
            </option>
          </select>
        </label>
        <label class="console-field rev-reason-field">
          <span>更正原因</span>
          <input v-model="revReason" data-testid="rev-reason" placeholder="如：第3瓶封签异常，更正为另一只实体" />
        </label>
        <button class="btn primary" type="submit" data-testid="create-revision" :disabled="revBusy">
          {{ revBusy ? '生成中…' : '生成更正新版' }}
        </button>
      </div>
    </form>

    <div class="todo-block" data-testid="blind-batch-todo">
      <div class="block-head">
        <h4>盲样批次待办 · {{ batchId }}</h4>
        <span class="sync-tag">签发结果实时同步</span>
      </div>
      <div class="table-scroll">
        <table class="data-table todo-table">
          <thead>
            <tr>
              <th>顺位</th>
              <th>送检编码</th>
              <th>平行瓶序号</th>
              <th>待办状态</th>
              <th>实际版本与瓶号核对（回查用）</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="item in todos" :key="`todo-${item.seq}`" :data-testid="`todo-row-${item.seq}`" :data-status="item.status">
              <td class="seq-cell">{{ item.seq }}</td>
              <td class="code-cell">{{ item.submissionCode }}</td>
              <td>{{ item.parallelBottleSeq || '—' }}</td>
              <td>
                <span class="todo-status" :class="todoStatusClass(item.status)" data-testid="todo-status">
                  {{ item.status }}
                </span>
              </td>
              <td class="todo-summary" :data-testid="`todo-summary-${item.seq}`">{{ item.summary }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <div class="audit-block" data-testid="issuance-audit">
      <div class="block-head">
        <h4>签发追溯（按实际签发版）</h4>
        <span class="sync-tag">重导不挪用旧签发号</span>
      </div>
      <div class="table-scroll">
        <table class="data-table audit-table">
          <thead>
            <tr>
              <th>签发号</th>
              <th>批次 / 实际版本</th>
              <th>顺位</th>
              <th>送检编码</th>
              <th>平行瓶序号</th>
              <th>实际发出实体瓶</th>
              <th>分瓶员 / 地点</th>
              <th>签发时间</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="record in state.issuances"
              :key="record.recordId"
              :data-testid="`issuance-row-${record.issueNo}`"
              :data-version="record.versionId"
              :data-seq="record.seq"
            >
              <td class="issue-no code-cell">{{ record.issueNo }}</td>
              <td>
                <strong>{{ record.batchId }} / {{ record.versionCode }}</strong>
                <span class="bottle-label">{{ record.versionLabel }}</span>
              </td>
              <td>第 {{ record.seq }} 位</td>
              <td class="code-cell">{{ record.submissionCode }}</td>
              <td>{{ record.parallelBottleSeq || '—' }}</td>
              <td>
                <strong class="bottle-id">{{ record.bottleId }}</strong>
                <span class="bottle-label">{{ record.bottleLabel }}</span>
              </td>
              <td>{{ record.operator }} / {{ record.location }}</td>
              <td>{{ formatTime(record.issuedAt) }}</td>
            </tr>
            <tr v-if="!state.issuances.length">
              <td colspan="8" class="empty-state">尚无核销签发记录：按版本选择顺位后点击「核销签发分瓶」。</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'

import {
  createSubmissionRevision,
  downloadSubmissionFile,
  getSubmissionState,
  issueSequenceBottle,
  resetSubmission,
} from '@/api/submission-service'
import { SUBMISSION_STORAGE_KEY } from '@/data/submission-store'
import type {
  IssuanceRecord,
  ManifestPosition,
  ManifestVersion,
  SubmissionState,
} from '@/data/submission-types'
import { batchIssueStats, selectBatchTodo } from '@/domain/submission'

const props = withDefaults(defineProps<{ batchId?: string }>(), {
  batchId: 'B30',
})

const state = ref<SubmissionState>(getSubmissionState())
const selectedVersionId = ref<string>('')
const message = ref<{ type: 'ok' | 'err'; text: string } | null>(null)
const busyKey = ref<string | null>(null)
const revBusy = ref(false)
const issueLocation = ref('一号分瓶点')
const issueOperator = ref('分瓶员·周')
const revSeq = ref(3)
const revBottleId = ref('BTL-B30-03B')
const revReason = ref('第3顺位原实体瓶封签异常，更正为另一只实体瓶')

const batchVersions = computed<ManifestVersion[]>(() =>
  state.value.versions
    .filter((version) => version.batchId === props.batchId)
    .sort((a, b) => a.versionNo - b.versionNo),
)

const selectedVersion = computed<ManifestVersion | undefined>(() => {
  const matched = batchVersions.value.find((version) => version.id === selectedVersionId.value)
  return matched ?? batchVersions.value[batchVersions.value.length - 1]
})

const parallelPositions = computed<ManifestPosition[]>(() =>
  (selectedVersion.value?.positions ?? []).filter((position) => position.role === 'parallel'),
)

const todos = computed(() => selectBatchTodo(state.value, props.batchId))

const stats = computed(() => batchIssueStats(state.value, props.batchId))

function formatTime(value: string): string {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleString('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  })
}

function versionLabelShort(version: ManifestVersion): string {
  return version.label.replace(`${props.batchId} 第${version.versionNo}版送检顺位单`, '').replace(/[（）]/g, '')
}

function issuedCount(versionId: string): number {
  return state.value.issuances.filter(
    (record) => record.batchId === props.batchId && record.versionId === versionId,
  ).length
}

function currentIssue(seq: number): IssuanceRecord | undefined {
  const version = selectedVersion.value
  if (!version) return undefined
  return state.value.issuances.find(
    (record) =>
      record.batchId === props.batchId && record.versionId === version.id && record.seq === seq,
  )
}

function issueKey(seq: number): string {
  return `${selectedVersion.value?.id ?? 'none'}-${seq}`
}

function todoStatusClass(status: string): string {
  if (status === '已签发') return 'done'
  if (status === '待核销') return 'pending'
  return 'blind'
}

function syncSelection(): void {
  const exists = batchVersions.value.some((version) => version.id === selectedVersionId.value)
  if (!exists) {
    selectedVersionId.value = batchVersions.value[batchVersions.value.length - 1]?.id ?? ''
  }
}

function reload(): void {
  state.value = getSubmissionState()
  syncSelection()
}

function selectVersion(versionId: string): void {
  selectedVersionId.value = versionId
  message.value = null
}

function onStorage(event: StorageEvent): void {
  if (event.key === SUBMISSION_STORAGE_KEY) reload()
}

function onExportVersion(versionId: string): void {
  message.value = null
  try {
    const artifact = downloadSubmissionFile(props.batchId, versionId)
    selectVersion(versionId)
    message.value = {
      type: 'ok',
      text: `已导出 ${artifact.filename}：${artifact.rowCount} 行顺位（仅送检编码/平行瓶序号等安全列，不含标准值与盲样内部编号；导出不会生成或改动签发号）。`,
    }
  } catch (error) {
    message.value = { type: 'err', text: error instanceof Error ? error.message : '导出送检文件失败' }
  }
}

async function onIssue(position: ManifestPosition): Promise<void> {
  const version = selectedVersion.value
  if (!version) return
  if (currentIssue(position.seq)) return
  const key = issueKey(position.seq)
  busyKey.value = key
  message.value = null
  try {
    const outcome = await issueSequenceBottle({
      batchId: props.batchId,
      versionId: version.id,
      seq: position.seq,
      operator: issueOperator.value,
      location: issueLocation.value,
    })
    reload()
    if (outcome.ok) {
      message.value = {
        type: 'ok',
        text: `核销成功：第 ${position.seq} 顺位已按 ${version.versionCode} 向实体瓶 ${outcome.record.bottleId} 发出，签发号 ${outcome.record.issueNo}。结果已同步到盲样批次待办。`,
      }
    } else {
      message.value = { type: 'err', text: outcome.message }
    }
  } catch (error) {
    message.value = { type: 'err', text: error instanceof Error ? error.message : '核销签发失败' }
  } finally {
    busyKey.value = null
  }
}

async function onCreateRevision(): Promise<void> {
  revBusy.value = true
  message.value = null
  try {
    const outcome = await createSubmissionRevision({
      batchId: props.batchId,
      basedVersionId: selectedVersion.value?.id,
      bottleChanges: { [revSeq.value]: revBottleId.value },
      reason: revReason.value,
      createdBy: issueOperator.value,
    })
    if (!outcome.ok || !outcome.version) {
      message.value = { type: 'err', text: outcome.message }
      return
    }
    reload()
    selectedVersionId.value = outcome.version.id
    message.value = {
      type: 'ok',
      text: `已生成更正新版 ${outcome.version.versionCode}：第 ${revSeq.value} 位分瓶指派改为 ${revBottleId.value}；旧版与旧签发记录原样保留，导出新旧版本可分别核对。`,
    }
  } catch (error) {
    message.value = { type: 'err', text: error instanceof Error ? error.message : '生成更正新版失败' }
  } finally {
    revBusy.value = false
  }
}

function onReset(): void {
  state.value = resetSubmission()
  selectedVersionId.value = batchVersions.value[batchVersions.value.length - 1]?.id ?? ''
  message.value = { type: 'ok', text: '已恢复 B30 初始场景：保留 V1（第3瓶旧指派 A）与 V2（第3瓶更正指派 B）两版，清空全部签发记录。' }
}

onMounted(() => {
  reload()
  window.addEventListener('storage', onStorage)
})

onUnmounted(() => {
  window.removeEventListener('storage', onStorage)
})
</script>

<style scoped>
.submission-panel {
  margin: 18px 0 28px;
  padding: 18px;
  background: #fff;
  border: 1px solid var(--border);
  border-radius: 12px;
  box-shadow: 0 8px 24px rgb(23 60 50 / 6%);
}
.sub-head {
  display: flex;
  justify-content: space-between;
  gap: 16px;
  align-items: flex-start;
  flex-wrap: wrap;
}
.sub-title {
  margin: 0;
  font-size: 20px;
  color: #163e32;
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}
.sub-badge {
  font-size: 12px;
  font-weight: 600;
  color: #175849;
  background: #dce9cc;
  border-radius: 999px;
  padding: 3px 10px;
}
.sub-desc {
  margin: 8px 0 0;
  font-size: 13px;
  line-height: 1.7;
  color: var(--muted);
  max-width: 920px;
}
.sub-head-actions {
  display: flex;
  gap: 8px;
  flex-shrink: 0;
}
.sub-stats {
  display: flex;
  flex-wrap: wrap;
  gap: 14px;
  margin: 14px 0 10px;
  font-size: 13px;
  color: #344e40;
}
.sub-stat strong {
  font-size: 17px;
  color: #175849;
  margin: 0 2px;
}
.sub-stat.hint {
  color: var(--muted);
  margin-left: auto;
}
.sub-message {
  margin: 8px 0 12px;
  padding: 10px 12px;
  border-radius: 8px;
  font-size: 13px;
  line-height: 1.6;
  border: 1px solid transparent;
}
.sub-message.ok {
  background: #e9f5ec;
  border-color: #bfe3c8;
  color: #1c6b35;
}
.sub-message.err {
  background: #fdeceb;
  border-color: #f3c2bd;
  color: #b42318;
}
.version-block {
  margin-bottom: 14px;
}
.version-tabs {
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
}
.version-tab {
  text-align: left;
  border: 1px solid var(--border);
  background: #fafbf9;
  border-radius: 10px;
  padding: 10px 14px;
  cursor: pointer;
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 190px;
}
.version-tab.active {
  border-color: #175849;
  box-shadow: 0 0 0 2px rgb(23 88 73 / 18%);
  background: #f1f7ee;
}
.version-code {
  font-weight: 700;
  font-family: 'IBM Plex Mono', ui-monospace, monospace;
  color: #163e32;
  font-size: 14px;
}
.version-name {
  font-size: 12px;
  color: var(--muted);
}
.version-badge {
  align-self: flex-start;
  font-size: 11px;
  background: #175849;
  color: #fff;
  border-radius: 999px;
  padding: 1px 8px;
}
.version-meta {
  margin-top: 10px;
  padding: 10px 12px;
  background: #f6f8f4;
  border: 1px dashed var(--border);
  border-radius: 8px;
  font-size: 12px;
  color: #50665e;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.version-reason {
  line-height: 1.6;
}
.version-export-row {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
  margin-top: 4px;
}
.submission-table .seq-cell {
  font-weight: 700;
  text-align: center;
}
.code-cell {
  font-family: 'IBM Plex Mono', ui-monospace, monospace;
  font-size: 12.5px;
  white-space: nowrap;
}
.role-tag {
  display: inline-block;
  font-size: 12px;
  border-radius: 999px;
  padding: 2px 9px;
}
.role-tag.parallel {
  background: #e7eefc;
  color: #1f4fa8;
}
.role-tag.blind {
  background: #f3e8fd;
  color: #6b21a8;
}
.bottle-id {
  display: block;
  font-family: 'IBM Plex Mono', ui-monospace, monospace;
  font-size: 12.5px;
  color: #163e32;
}
.bottle-label {
  display: block;
  font-size: 12px;
  color: var(--muted);
  margin-top: 2px;
}
.issue-no {
  display: block;
  font-family: 'IBM Plex Mono', ui-monospace, monospace;
  font-size: 12px;
  color: #175849;
  font-weight: 700;
  word-break: break-all;
}
.issue-time {
  display: block;
  font-size: 11px;
  color: var(--muted);
  margin-top: 2px;
}
.muted {
  color: var(--muted);
  font-size: 12px;
}
.btn.small {
  min-height: 32px;
  padding: 4px 10px;
  font-size: 12.5px;
}
.issue-console {
  display: flex;
  gap: 12px;
  flex-wrap: wrap;
  align-items: flex-end;
  margin: 14px 0;
  padding: 12px;
  background: #f6f8f4;
  border: 1px solid var(--border);
  border-radius: 10px;
}
.console-field {
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 12px;
  color: var(--muted);
  min-width: 200px;
  flex: 0 1 260px;
}
.console-field input,
.console-field select {
  font: inherit;
  border: 1px solid #9eafa4;
  border-radius: 6px;
  padding: 8px;
  background: #fff;
  color: #192e27;
}
.concurrency-note {
  flex: 1 1 320px;
  margin: 0;
  font-size: 12px;
  line-height: 1.7;
  color: #50665e;
}
.revision-form,
.todo-block,
.audit-block {
  margin-top: 18px;
  padding-top: 16px;
  border-top: 1px solid var(--border);
}
.revision-form h4,
.todo-block h4,
.audit-block h4 {
  margin: 0 0 6px;
  font-size: 15px;
  color: #163e32;
}
.form-hint {
  margin: 0 0 12px;
  font-size: 12.5px;
  line-height: 1.7;
  color: var(--muted);
}
.revision-fields {
  display: flex;
  gap: 12px;
  flex-wrap: wrap;
  align-items: flex-end;
}
.rev-reason-field {
  flex: 1 1 280px;
}
.block-head {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 8px;
  flex-wrap: wrap;
}
.sync-tag {
  font-size: 11.5px;
  color: #175849;
  background: #dce9cc;
  border-radius: 999px;
  padding: 2px 10px;
}
.todo-status {
  display: inline-block;
  font-size: 12px;
  border-radius: 999px;
  padding: 2px 10px;
  white-space: nowrap;
}
.todo-status.done {
  background: #e9f5ec;
  color: #1c6b35;
}
.todo-status.pending {
  background: #fff3e0;
  color: #9a5b06;
}
.todo-status.blind {
  background: #f3e8fd;
  color: #6b21a8;
}
.todo-summary {
  font-size: 12.5px;
  line-height: 1.7;
  color: #344e40;
  min-width: 320px;
}
.audit-table .issue-no {
  min-width: 190px;
}
@media (max-width: 720px) {
  .submission-panel {
    padding: 12px;
  }
  .sub-stat.hint {
    margin-left: 0;
  }
  .console-field {
    flex: 1 1 100%;
  }
  .todo-summary {
    min-width: 0;
  }
}
</style>
