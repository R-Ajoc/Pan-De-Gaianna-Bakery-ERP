import { initializeLayout } from '../components/operations-layout.js';
import { icon } from '../components/icons.js';
import { sampleRecipes, sampleRecipeCategories } from '../data/sample-recipes.js';
import { filterRecipes, formatQuantity, getInstructionEntries } from './recipe-list.js';

initializeLayout('recipes', 'Recipe Management');

// Accept a collection explicitly so empty states can be verified without services.
export function mountRecipeList(
  recipes,
  categories = sampleRecipeCategories,
) {
  const find = selector => document.querySelector(selector);
  const search = find('#recipe-search');
  const category = find('#recipe-category');
  const rows = find('#recipe-rows');
  const list = find('#recipe-list');
  const detail = find('#recipe-detail');
  const back = find('#back-to-recipes');
  const tabs = [...detail.querySelectorAll('[role="tab"]')];
  let returnReference;
  let listScroll = 0;

  function categoryName(recipe) {
    return categories.find(item => item.id === recipe.categoryId)?.label || 'Uncategorized';
  }

  function element(
    tag,
    text,
    className = '',
  ) {
    const node = document.createElement(tag);
    node.textContent = text;
    node.className = className;
    return node;
  }

  function cell(
    value,
    className = '',
  ) {
    const node = element('td', '', className);
    node.append(value);
    return node;
  }

  function recipeUrl(reference) {
    const url = new URL(location.href);
    url.searchParams.set('recipe', reference);
    url.searchParams.delete('tab');
    return url;
  }

  function listUrl() {
    const url = new URL(location.href);
    url.searchParams.delete('recipe');
    url.searchParams.delete('tab');
    return url;
  }

  function plainClick(event) {
    return (
      event.button === 0
      && !event.ctrlKey
      && !event.metaKey
      && !event.shiftKey
      && !event.altKey
    );
  }

  category.replaceChildren();
  for (const item of [{ id: '', label: 'All categories' }, ...categories]) {
    const option = element('option', item.label);
    option.value = item.id;
    category.append(option);
  }

  back.innerHTML = icon('back');
  back.append(element('span', 'Back to recipes'));
  for (const placeholder of detail.querySelectorAll('[data-recipe-icon]')) {
    placeholder.innerHTML = icon(placeholder.dataset.recipeIcon);
  }

  function selectTab(
    name,
    focus = false,
    updateUrl = false,
  ) {
    const active = name === 'method' ? 'method' : 'ingredients';
    for (const tab of tabs) {
      const selected = tab.dataset.recipeTab === active;
      tab.setAttribute('aria-selected', String(selected));
      tab.tabIndex = selected ? 0 : -1;
      find(`#${tab.getAttribute('aria-controls')}`).hidden = !selected;
      if (selected && focus) {
        tab.focus();
      }
    }
    if (updateUrl) {
      const url = new URL(location.href);
      if (active === 'method') {
        url.searchParams.set('tab', active);
      } else {
        url.searchParams.delete('tab');
      }
      history.replaceState(history.state, '', url);
    }
  }

  function renderMethod(recipe) {
    const entries = getInstructionEntries(recipe.instructions);
    const instructionList = find('#instruction-list');
    const bakingLabels = ['Baking temperature', 'Baking duration'];
    const stages = [
      { title: 'Mixing and handling', labels: ['Mixing & handling'] },
      { title: 'Proofing', labels: ['Proofing'] },
      { title: 'Baking', labels: bakingLabels },
      { title: 'Cooling and finishing', labels: ['Cooling & finishing'] },
    ];
    instructionList.replaceChildren();
    for (const stage of stages) {
      const instructions = entries.filter(entry => stage.labels.includes(entry.label));
      if (!instructions.length) {
        continue;
      }
      const section = element('section', '', 'recipe-method-stage');
      section.append(element('h2', stage.title));
      for (const instruction of instructions) {
        if (stage.title === 'Baking') {
          const group = element('div', '', 'recipe-baking-setting');
          group.append(
            element('span', instruction.label),
            element('strong', instruction.value),
          );
          section.append(group);
        } else {
          section.append(element('p', instruction.value));
        }
      }
      instructionList.append(section);
    }
    instructionList.hidden = !entries.length;
    find('#method-empty').hidden = entries.length > 0;
  }

  function openRecipe(
    recipe,
    navigate = false,
  ) {
    if (detail.hidden) {
      listScroll = window.scrollY;
    }
    if (navigate) {
      returnReference = recipe.reference;
      history.pushState({ recipeFromList: true }, '', recipeUrl(recipe.reference));
    }
    find('#recipe-feedback').hidden = true;
    find('#recipe-detail-title').textContent = recipe.name;
    find('#detail-reference').textContent = recipe.reference;
    find('#detail-product').textContent = recipe.productName;
    find('#detail-category').textContent = categoryName(recipe);
    const batchYield = `${formatQuantity(recipe.yieldQuantity)} ${recipe.yieldUnit}`;
    find('#detail-yield').textContent = batchYield;
    find('#ingredient-note').textContent = `Quantities for one standard batch yielding ${batchYield}.`;
    find('#ingredient-count').textContent = recipe.ingredients.length;
    const ingredientRows = find('#ingredient-rows');
    ingredientRows.replaceChildren();
    for (const ingredient of recipe.ingredients) {
      const row = document.createElement('tr');
      row.append(
        cell(ingredient.name),
        cell(`${formatQuantity(ingredient.quantity)} ${ingredient.unit}`, 'numeric'),
      );
      ingredientRows.append(row);
    }
    find('#ingredient-table-region').hidden = !recipe.ingredients.length;
    find('#ingredient-empty').hidden = recipe.ingredients.length > 0;
    find('#ingredient-note').hidden = !recipe.ingredients.length;
    renderMethod(recipe);
    back.href = listUrl().href;
    list.hidden = true;
    find('#recipe-list-heading').hidden = true;
    detail.hidden = false;
    selectTab(new URL(location.href).searchParams.get('tab'));
    document.title = `${recipe.name} | Recipe Management | Pan De Gaianna ERP`;
    window.scrollTo(0, 0);
    find('#recipe-detail-title').focus({ preventScroll: true });
  }

  function showList() {
    const wasDetail = !detail.hidden;
    detail.hidden = true;
    list.hidden = false;
    find('#recipe-list-heading').hidden = false;
    document.title = 'Recipe Management | Pan De Gaianna ERP';
    if (wasDetail) {
      const link = [...rows.querySelectorAll('[data-recipe-reference]')].find(item => (
        item.dataset.recipeReference === returnReference
      ));
      const target = link || find('#recipe-list-title');
      target.focus({ preventScroll: true });
      window.scrollTo(0, listScroll);
    }
  }

  function route() {
    const reference = new URL(location.href).searchParams.get('recipe');
    const recipe = recipes.find(item => item.reference === reference);
    if (recipe) {
      openRecipe(recipe);
    } else {
      showList();
      find('#recipe-feedback').hidden = !reference;
      find('#recipe-feedback').textContent = reference
        ? 'This recipe could not be found. Choose a recipe from the list.'
        : '';
    }
  }

  function renderList() {
    const matches = filterRecipes(recipes, search.value, category.value);
    const hasFilters = search.value.trim().length > 0 || category.value !== '';
    find('#recipe-count').textContent = hasFilters
      ? `${matches.length} of ${recipes.length} recipes`
      : `${matches.length} ${matches.length === 1 ? 'recipe' : 'recipes'}`;
    find('#clear-filters').hidden = !hasFilters;
    rows.replaceChildren();
    for (const recipe of matches) {
      const row = document.createElement('tr');
      row.className = 'recipe-navigation-row';
      const identity = element('div', '', 'recipe-identity');
      const link = element('a', recipe.name, 'recipe-link');
      link.href = recipeUrl(recipe.reference).href;
      link.dataset.recipeReference = recipe.reference;
      identity.append(
        link,
        element('small', `${recipe.reference} · ${recipe.productName}`, 'recipe-secondary-text'),
      );
      const arrow = element('span', '', 'recipe-row-chevron');
      arrow.innerHTML = icon('chevron');
      arrow.setAttribute('aria-hidden', 'true');
      row.append(
        cell(identity),
        cell(categoryName(recipe)),
        cell(`${formatQuantity(recipe.yieldQuantity)} ${recipe.yieldUnit}`, 'numeric'),
        cell(String(recipe.ingredients.length), 'numeric'),
        cell(arrow, 'recipe-navigation-cell'),
      );
      link.addEventListener('click', event => {
        if (plainClick(event)) {
          event.preventDefault();
          openRecipe(recipe, true);
        }
      });
      row.addEventListener('click', event => {
        if (
          !plainClick(event)
          || event.target.closest('a, button, input, select, textarea, [contenteditable]')
          || window.getSelection()?.toString()
        ) {
          return;
        }
        openRecipe(recipe, true);
      });
      rows.append(row);
    }
    find('#recipe-table-region').hidden = !matches.length;
    find('#recipe-empty').hidden = matches.length > 0;
    find('#recipe-empty-icon').innerHTML = icon(hasFilters ? 'search' : 'recipes');
    find('#recipe-empty-title').textContent = hasFilters ? 'No recipes found' : 'No recipes available';
    find('#recipe-empty-description').textContent = hasFilters
      ? 'Try another search or category, or clear your filters to see all recipes.'
      : 'Standard recipes, batch yields and preparation methods will appear here when recipes are added.';
    find('#empty-clear-filters').hidden = !hasFilters;
  }

  function clearFilters() {
    search.value = '';
    category.value = '';
    renderList();
    search.focus();
  }

  search.addEventListener('input', renderList);
  category.addEventListener('change', renderList);
  find('#clear-filters').addEventListener('click', clearFilters);
  find('#empty-clear-filters').addEventListener('click', clearFilters);
  back.addEventListener('click', event => {
    if (!plainClick(event)) {
      return;
    }
    event.preventDefault();
    if (history.state?.recipeFromList) {
      history.back();
    } else {
      history.pushState(null, '', listUrl());
      showList();
    }
  });
  for (const tab of tabs) {
    tab.addEventListener('click', () => selectTab(tab.dataset.recipeTab, false, true));
    tab.addEventListener('keydown', event => {
      const index = tabs.indexOf(tab);
      let nextIndex;
      if (event.key === 'ArrowRight') {
        nextIndex = (index + 1) % tabs.length;
      } else if (event.key === 'ArrowLeft') {
        nextIndex = (index - 1 + tabs.length) % tabs.length;
      } else if (event.key === 'Home') {
        nextIndex = 0;
      } else if (event.key === 'End') {
        nextIndex = tabs.length - 1;
      } else {
        return;
      }
      event.preventDefault();
      selectTab(tabs[nextIndex].dataset.recipeTab, true, true);
    });
  }
  window.addEventListener('popstate', route);
  renderList();
  route();
}

mountRecipeList(sampleRecipes);
