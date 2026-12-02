// Compare every priced forge route; a missing quote does not mean zero cost.
export function cheapestForgeCost(plan) {
  const costs = [plan.purchaseCost, plan.cost].filter(x => Number.isFinite(x) && x >= 0);
  return costs.length ? Math.min(...costs) : null;
}
