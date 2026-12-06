import test from 'node:test';
import assert from 'node:assert/strict';
import { sampleRecipes, sampleRecipeCategories } from '../sample-recipes.js';
import { sampleProductionPlans } from '../sample-production-plans.js';
import { sampleBatches, sampleShortages } from '../sample-production.js';
import { sampleProductionDate, sampleNextProductionDate } from '../sample-scenario.js';

const recipeFor = reference => sampleRecipes.find(recipe => recipe.reference === reference);
const planFor = reference => sampleProductionPlans.find(plan => plan.reference === reference);
const approximately = (actual, expected) => assert(Math.abs(actual - expected) < 1e-8, `${actual} differs from ${expected}`);

test('all recipe, category, plan, demand and batch references resolve', () => {
  for (const recipe of sampleRecipes) assert(sampleRecipeCategories.some(category => category.id === recipe.categoryId));
  for (const plan of sampleProductionPlans) {
    for (const target of plan.targets) assert(recipeFor(target.recipeReference));
    for (const demand of plan.demands) assert(plan.targets.some(target => target.recipeReference === demand.recipeReference));
  }
  assert.equal(new Set(sampleBatches.map(batch => batch.reference)).size, sampleBatches.length);
  for (const batch of sampleBatches) {
    const plan = planFor(batch.planReference);
    const recipe = recipeFor(batch.recipeReference);
    assert(plan && recipe);
    assert(plan.targets.some(target => target.recipeReference === batch.recipeReference));
    assert.equal(batch.product, recipe.productName);
    assert.equal(batch.unit, recipe.yieldUnit);
    assert.equal(batch.quantity, recipe.yieldQuantity);
    assert.equal(batch.startTime, plan.startTime);
  }
});

test('plans, demand, requests and dashboard share scenario dates', () => {
  assert(sampleNextProductionDate > sampleProductionDate);
  for (const plan of sampleProductionPlans) {
    assert([sampleProductionDate, sampleNextProductionDate].includes(plan.date));
    for (const demand of plan.demands) assert.equal(demand.requiredDate, plan.date);
    if (plan.shortageRequest) assert.equal(plan.shortageRequest.neededBy, plan.date);
  }
  for (const batch of sampleBatches) {
    assert.equal(batch.date, sampleProductionDate);
    assert.equal(batch.date, planFor(batch.planReference).date);
  }
});

test('material fixtures cover complete recipe requirements without cross-unit aggregation', () => {
  for (const plan of sampleProductionPlans) {
    const expected = new Map();
    for (const target of plan.targets) {
      const recipe = recipeFor(target.recipeReference);
      assert.equal(target.unit, recipe.yieldUnit);
      approximately(target.quantity, recipe.yieldQuantity * target.batches);
      for (const ingredient of recipe.ingredients) {
        const key = `${ingredient.name}|${ingredient.unit}`;
        expected.set(key, (expected.get(key) || 0) + ingredient.quantity * target.batches);
      }
    }
    assert.equal(plan.materials.length, expected.size);
    assert.equal(new Set(plan.materials.map(material => material.ingredientKey)).size, plan.materials.length);
    for (const material of plan.materials) {
      approximately(material.required, expected.get(material.ingredientKey));
      if (material.available == null) assert.equal(material.shortage, null);
      else approximately(material.shortage, Math.max(0, material.required - material.available));
    }
  }
});

test('batch quantities and counts reconcile with each represented plan target', () => {
  for (const reference of new Set(sampleBatches.map(batch => batch.planReference))) {
    const plan = planFor(reference);
    for (const target of plan.targets) {
      const batches = sampleBatches.filter(batch => batch.planReference === reference && batch.recipeReference === target.recipeReference);
      assert.equal(batches.length, target.batches);
      approximately(batches.reduce((total, batch) => total + batch.quantity, 0), target.quantity);
    }
  }
  for (const batch of sampleBatches.filter(batch => ['Ready', 'In progress', 'Completed'].includes(batch.status))) {
    assert(planFor(batch.planReference).materials.every(material => material.available != null && material.shortage === 0));
  }
});

test('dashboard shortage alerts match planning rows and affected held batches exactly', () => {
  const expectedKeys = new Set();
  for (const plan of sampleProductionPlans) {
    const held = sampleBatches.filter(batch => batch.planReference === plan.reference && batch.status === 'On hold');
    if (!held.length) continue;
    for (const material of plan.materials.filter(material => material.shortage > 0)) expectedKeys.add(`${plan.reference}|${material.ingredientKey}`);
  }
  assert.deepEqual(new Set(sampleShortages.map(alert => `${alert.planReference}|${alert.ingredientKey}`)), expectedKeys);
  assert.equal(sampleShortages.length, expectedKeys.size);
  for (const alert of sampleShortages) {
    const material = planFor(alert.planReference).materials.find(item => item.ingredientKey === alert.ingredientKey);
    for (const field of ['required', 'available', 'shortage', 'unit', 'name']) assert.equal(alert[field], material[field]);
    assert.deepEqual(alert.batches, sampleBatches.filter(batch => batch.planReference === alert.planReference && batch.status === 'On hold').map(batch => batch.reference));
  }
});
