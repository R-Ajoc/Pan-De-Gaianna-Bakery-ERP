import { initializeLayout } from '../components/operations-layout.js';
import { icon } from '../components/icons.js';
import { getApprovedRecipes, sampleRecipeCategories } from '../data/sample-recipes.js';
import { getRecipeWorkspace, saveRecipeDraft, submitRecipeForReview } from '../data/recipe-workflow.js';
import { recipeWorkflowKey } from '../data/recipe-seeds.js';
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

  const yieldText=recipe=>`${formatQuantity(recipe.yieldQuantity)} ${recipe.yieldQuantity===1?({cakes:'cake',loaves:'loaf',packs:'pack',slices:'slice'}[recipe.yieldUnit]||recipe.yieldUnit):recipe.yieldUnit}`;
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

  const statusTones = {
    Draft: 'info',
    'Awaiting Manager approval': 'warning',
    Approved: 'success',
    Rejected: 'danger',
  };
  function statusBadge(status) {
    return element('span', status, `status-badge ${statusTones[status] || 'muted'}`);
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
    const published=getApprovedRecipes().find(item=>item.reference===recipe.reference);
    // Status is a badge beside the title (as on Orders and Results); the line below keeps only the review details.
    find('#recipe-status-badge').replaceChildren(statusBadge(recipe.status||'Approved'));
    const reviewDetails=[recipe.status==='Awaiting Manager approval'&&recipe.submissionReference?`Submitted · ${recipe.submissionReference}`:'',recipe.reviewReason?`${recipe.status==='Rejected'?'Manager note':'Previous Manager note'}: ${recipe.reviewReason}`:'',recipe.status!=='Approved'&&published?`Approved revision ${published.revision} remains in production.`:''].filter(Boolean).join(' · ');
    find('#recipe-review-status').textContent=reviewDetails;find('#recipe-review-status').hidden=!reviewDetails;
    find('#recipe-source-note').replaceChildren();
    if(recipe.isMockFormula)find('#recipe-source-note').append(document.createTextNode('Mock formula and yield. '+(recipe.sourceNote||'')));
    if(recipe.sourceUrl){const link=element('a',' Recipe reference');link.href=recipe.sourceUrl;link.target='_blank';link.rel='noopener noreferrer';find('#recipe-source-note').append(link);}
    find('#edit-recipe').disabled=recipe.status==='Awaiting Manager approval';
    find('#edit-recipe').onclick=()=>editRecipe(recipe);
    find('#submit-recipe').hidden=!['Draft','Rejected'].includes(recipe.status);
    find('#submit-recipe').onclick=()=>{try{submitRecipeForReview(recipe.reference);refreshRecipes();openRecipe(recipes.find(item=>item.reference===recipe.reference));}catch(error){find('#recipe-feedback').hidden=false;find('#recipe-feedback').textContent=error.message;}};
    find('#recipe-detail-title').textContent = recipe.name;
    find('#detail-reference').textContent = recipe.reference;
    find('#detail-product').textContent = recipe.productName;
    find('#detail-category').textContent = categoryName(recipe);
    const batchYield = yieldText(recipe);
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
    document.title = `${recipe.name} | Recipe Management | Pan De Gianna ERP`;
    window.scrollTo(0, 0);
    find('#recipe-detail-title').focus({ preventScroll: true });
  }

  function showList() {
    const wasDetail = !detail.hidden;
    detail.hidden = true;
    list.hidden = false;
    find('#recipe-list-heading').hidden = false;
    document.title = 'Recipe Management | Pan De Gianna ERP';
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
        cell(yieldText(recipe), 'numeric'),
        cell(String(recipe.ingredients.length), 'numeric'),
        cell(statusBadge(recipe.status||'Approved')),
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
  function refreshRecipes(){recipes=getRecipeWorkspace();renderList();}
  const editor=find('#recipe-editor');let editingReference,editorOpener;
  function ingredientRow(line={name:'',quantity:'',unit:'g'}){
    const tr=document.createElement('tr');
    const name=document.createElement('input');name.value=line.name||'';name.required=true;name.maxLength=80;name.setAttribute('aria-label','Ingredient name');
    const amount=document.createElement('input');amount.type='number';amount.min='0.000001';amount.step='any';amount.value=line.quantity??'';amount.required=true;amount.setAttribute('aria-label','Ingredient quantity');
    const unit=document.createElement('select');unit.setAttribute('aria-label','Ingredient unit');for(const text of ['g','kg','mL','L','pcs']){const option=element('option',text);option.value=text;unit.append(option);}unit.value=line.unit||'g';
    const remove=element('button','Remove','recipe-button secondary-button');remove.type='button';remove.setAttribute('aria-label',`Remove ingredient ${line.name||'row'}`);remove.onclick=()=>tr.remove();
    for(const input of [name,amount,unit,remove])tr.append(cell(input));find('#draft-ingredient-rows').append(tr);
  }
  function editRecipe(recipe){
    editingReference=recipe?.reference;editorOpener=document.activeElement;find('#recipe-editor-feedback').hidden=true;
    find('#recipe-editor-title').textContent=recipe?'Edit recipe draft':'Create recipe';
    // A recipe creates its product, so the name is set once and locked on existing recipes.
    const name=find('#draft-recipe-name');name.value=recipe?.name||'';name.readOnly=Boolean(recipe);
    find('#draft-recipe-name-hint').textContent=recipe?'The recipe name is the product name and cannot be changed here.':'Becomes the product name when the Manager approves this recipe.';find('#draft-recipe-yield').value=recipe?.yieldQuantity||'';find('#draft-recipe-unit').value=recipe?.yieldUnit||'pcs';
    for(const [id,key]of [['mixing','mixing'],['proofing','proofing'],['temperature','bakingTemperature'],['duration','bakingDuration'],['finishing','finishing']])find('#draft-recipe-'+id).value=recipe?.instructions?.[key]||'';
    find('#draft-ingredient-rows').replaceChildren();for(const line of recipe?.ingredients||[{}])ingredientRow(line);
    editor.showModal();(recipe?find('#draft-recipe-yield'):name).focus();
  }
  find('#create-recipe').onclick=()=>editRecipe();
  find('#close-recipe-editor').onclick=find('#cancel-recipe-edit').onclick=()=>editor.close();
  editor.addEventListener('close',()=>editorOpener?.isConnected&&editorOpener.focus());
  find('#add-recipe-ingredient').onclick=()=>ingredientRow();
  find('#recipe-draft-form').onsubmit=event=>{
    event.preventDefault();try{
      const original=recipes.find(item=>item.reference===editingReference);
      const input={...original,name:find('#draft-recipe-name').value,yieldQuantity:Number(find('#draft-recipe-yield').value),yieldUnit:find('#draft-recipe-unit').value,
        ingredients:[...find('#draft-ingredient-rows').rows].map(row=>({name:row.cells[0].firstChild.value,quantity:Number(row.cells[1].firstChild.value),unit:row.cells[2].firstChild.value})),
        instructions:Object.fromEntries([['mixing','mixing'],['proofing','proofing'],['temperature','bakingTemperature'],['duration','bakingDuration'],['finishing','finishing']].map(([id,key])=>[key,find('#draft-recipe-'+id).value]))};
      const reference=saveRecipeDraft(editingReference,input);editor.close();refreshRecipes();openRecipe(recipes.find(item=>item.reference===reference),true);
    }catch(error){find('#recipe-editor-feedback').hidden=false;find('#recipe-editor-feedback').textContent=error.message;}
  };
  window.addEventListener('storage',event=>{if(event.key===recipeWorkflowKey)location.reload();});
  window.addEventListener('popstate', route);
  renderList();
  route();
}

try{mountRecipeList(getRecipeWorkspace());}catch(error){document.querySelector('#recipe-feedback').hidden=false;document.querySelector('#recipe-feedback').textContent=error.message;}
