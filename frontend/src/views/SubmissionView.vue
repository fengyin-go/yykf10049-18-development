<template>
  <section class="page" data-module="submission">
    <header class="page-head">
      <div>
        <h2>送检顺位单</h2>
        <p class="page-desc">
          把盲样与平行样品合并到同一个送检文件：按批次维护带版本的顺位单，
          平行样品对号签发分瓶，核销结果同步到盲样批次待办，全程可按实际签发版追溯。
        </p>
      </div>
    </header>
    <SubmissionSheetPanel />
  </section>
</template>

<script setup lang="ts">
import SubmissionSheetPanel from '@/components/SubmissionSheetPanel.vue'
</script>
