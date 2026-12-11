/**
 * 给 LLM 的唯一输出：单行 JSON 事实包，放在代码块里。
 *
 * 不使用摘要、标题或角色中文名；备注作为顶层 note 字段。
 */

function fenceFor(json) {
  const runs = json.match(/`+/g) || [];
  const longest = runs.reduce((max, run) => Math.max(max, run.length), 0);
  return '`'.repeat(Math.max(4, longest + 1));
}

export function buildOutput(facts, options = {}) {
  if (!facts) return '';

  const payload = { ...facts };
  if (options.note) payload.note = options.note;

  const json = JSON.stringify(payload);
  if (options.includeFence === false) return json;

  const fence = fenceFor(json);
  return `${fence}json\n${json}\n${fence}`;
}
