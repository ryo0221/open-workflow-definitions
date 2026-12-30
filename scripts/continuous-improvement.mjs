// 共通の構造検査を通った見本で、実施→計画→基準観測の固定版を照合する。
// 過去版の本文を取得できない場合は現在版で代用しない。
export function checkImprovementLinks(fx) {
  const items = stage => fx.deliverables[stage + '-doc'].items ?? [];
  const index = stage => new Map(items(stage).map(it => [it.id + '@' + (it.version ?? 1), it]));
  const changes = index('implement'), plans = index('plan'), observations = index('observe');
  const issues = [];
  if (fx.exceptions?.some(x => x.rule === 'observe-covered') && fx.deliverables['detect-doc'].skipped) {
    issues.push('候補なしの判断には工程4の記録が必要です');
  }
  const refs = (item, prefix) => new Set(item.cites.filter(ref => ref.startsWith(prefix + '-')));
  const equal = (a, b) => a.size === b.size && [...a].every(x => b.has(x));
  for (const outcome of items('evaluate')) {
    const expectedPlans = new Set(), expectedObservations = new Set();
    for (const ref of refs(outcome, 'CH')) {
      const change = changes.get(ref);
      if (!change) issues.push(outcome.id + ': 実施版を照合できない ' + ref);
      else for (const p of refs(change, 'PL')) expectedPlans.add(p);
    }
    for (const ref of expectedPlans) {
      const plan = plans.get(ref);
      if (!plan) issues.push(outcome.id + ': 計画版を照合できない ' + ref);
      else for (const o of refs(plan, 'OB')) {
        if (!observations.has(o)) issues.push(outcome.id + ': 観測版を照合できない ' + o);
        expectedObservations.add(o);
      }
    }
    if (!equal(expectedPlans, refs(outcome, 'PL'))) issues.push(outcome.id + ': 計画不一致');
    if (!equal(expectedObservations, refs(outcome, 'OB'))) issues.push(outcome.id + ': 基準観測不一致');
  }
  return issues;
}
