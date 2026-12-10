// Keep scoring arithmetic shared by completed audits and optimistic bounds.
export function auditMetrics(a,b){return {a,b,minimum:Math.min(a,b),balanced:Math.min(a,b)/(Math.max(a,b)||1),threshold:.02,passed:a>=.02&&b>=.02&&Math.min(a,b)/(Math.max(a,b)||1)>=.08,kind:'parent-structure ablation',resolution:96};}
export function auditScore(audit,{penalty,preference}){return (audit.passed?1:0)+audit.minimum+.015*audit.balanced-.04*penalty+preference;}
// For any nonnegative second contribution b: min(a,b)<=a and balance<=1.
// If a is below threshold, no b can make this candidate pass. Use the exact
// scoring operation order, including the already-known preference/penalty.
export function auditScoreUpperBound(a,terms){if(!Number.isFinite(a)||a<0)return Infinity;return auditScore({passed:a>=.02,minimum:a,balanced:1},terms);}
