import { initializeLayout } from '../components/operations-layout.js';
import { sampleRecipes, sampleRecipeCategories } from '../data/sample-recipes.js';
import { filterRecipes, formatQuantity, getInstructionEntries } from './recipe-list.js';

initializeLayout('recipes', 'Recipe Management');

// Accept a collection explicitly so empty states can be verified without services.
export function mountRecipeList(recipes, categories = sampleRecipeCategories) {
  const search = document.querySelector('#recipe-search');
  const category = document.querySelector('#recipe-category');
  const rows = document.querySelector('#recipe-rows');
  const dialog = document.querySelector('#recipe-dialog');
  const closeButton = document.querySelector('#close-recipe');
  const clearButton = document.querySelector('#clear-filters');
  const emptyClearButton = document.querySelector('#empty-clear-filters');
  const ingredientRows = document.querySelector('#ingredient-rows');
  const notes = document.querySelector('#recipe-instructions');
  const instructionList = document.querySelector('#instruction-list');
  let opener;

  category.replaceChildren();
  for (const item of [{ id: '', label: 'All categories' }, ...categories]) {
    const option = document.createElement('option');
    option.value = item.id;
    option.textContent = item.label;
    category.append(option);
  }
  category.value = '';

  function cell(value, className) {
    const element = document.createElement('td');
    element.textContent = value;
    if (className) element.className = className;
    return element;
  }

  function openRecipe(recipe, trigger) {
    opener = trigger;
    document.querySelector('#recipe-detail-title').textContent = recipe.name;
    document.querySelector('#detail-reference').textContent = recipe.reference;
    document.querySelector('#detail-product').textContent = recipe.productName;
    document.querySelector('#detail-category').textContent = categories.find(item => item.id === recipe.categoryId)?.label || 'Uncategorized';
    document.querySelector('#detail-yield').textContent = `${formatQuantity(recipe.yieldQuantity)} ${recipe.yieldUnit}`;
    ingredientRows.replaceChildren();
    for (const ingredient of recipe.ingredients) {
      const row = document.createElement('tr');
      row.append(cell(ingredient.name), cell(formatQuantity(ingredient.quantity)), cell(ingredient.unit));
      ingredientRows.append(row);
    }
    document.querySelector('#ingredient-table-region').hidden = recipe.ingredients.length === 0;
    document.querySelector('#ingredient-empty').hidden = recipe.ingredients.length > 0;
    document.querySelector('#ingredient-note').hidden = recipe.ingredients.length === 0;
    const instructions = getInstructionEntries(recipe.instructions);
    instructionList.replaceChildren();
    for (const instruction of instructions) {
      const group = document.createElement('div');
      const label = document.createElement('dt');
      const value = document.createElement('dd');
      label.textContent = instruction.label;
      value.textContent = instruction.value;
      group.append(label, value);
      instructionList.append(group);
    }
    notes.hidden = instructions.length === 0;
    // Native modal dialog contains focus, makes the background inert, and handles Escape.
    dialog.showModal();
    closeButton.focus();
  }

  function renderList() {
    const matches = filterRecipes(recipes, search.value, category.value);
    const hasFilters = search.value.length > 0 || category.value !== '';
    document.querySelector('#recipe-count').textContent = hasFilters
      ? `${matches.length} of ${recipes.length} recipes`
      : `${matches.length} ${matches.length === 1 ? 'recipe' : 'recipes'}`;
    clearButton.hidden = !hasFilters;
    rows.replaceChildren();
    for (const recipe of matches) {
      const row = document.createElement('tr');
      row.append(cell(recipe.reference, 'recipe-reference'), cell(recipe.productName), cell(recipe.name),
        cell(`${formatQuantity(recipe.yieldQuantity)} ${recipe.yieldUnit}`, 'recipe-yield'), cell(recipe.ingredients.length));
      const actionCell = document.createElement('td');
      const action = document.createElement('button');
      action.type = 'button';
      action.className = 'recipe-button view-recipe';
      action.textContent = 'View recipe';
      action.setAttribute('aria-label', `View recipe: ${recipe.name}`);
      action.setAttribute('aria-haspopup', 'dialog');
      action.addEventListener('click', () => openRecipe(recipe, action));
      actionCell.append(action);
      row.append(actionCell);
      rows.append(row);
    }
    document.querySelector('#recipe-table-region').hidden = matches.length === 0;
    document.querySelector('#recipe-empty').hidden = matches.length > 0;
    document.querySelector('#recipe-empty-title').textContent = recipes.length ? 'No recipes found' : 'No recipes available';
    document.querySelector('#recipe-empty-description').textContent = recipes.length ? 'Try another search or bread category.' : 'There are no recipes to display.';
    emptyClearButton.hidden = !hasFilters;
  }

  function clearFilters() {
    search.value = '';
    category.value = '';
    renderList();
    search.focus();
  }

  search.addEventListener('input', renderList);
  category.addEventListener('change', renderList);
  clearButton.addEventListener('click', clearFilters);
  emptyClearButton.addEventListener('click', clearFilters);
  closeButton.addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => {
    if (opener?.isConnected) opener.focus();
  });
  renderList();
}

mountRecipeList(sampleRecipes);
