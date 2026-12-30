let geographyPromise;
const CUSTOM_KEY = 'awari.custom-geography.v1';
const ADD_VALUE = '__awari_add_item__';
const levels = ['province', 'district', 'llg', 'ward'];
const prompts = {
  province: 'Add a province',
  district: 'Add a district',
  llg: 'Add an LLG',
  ward: 'Add a ward'
};

async function getGeography() {
  geographyPromise ||= fetch('./data/png-geolist.json').then(async response => {
    if (!response.ok) throw new Error('PNG geographic reference could not be loaded.');
    const data = await response.json();
    for (const item of readCustomItems()) addToTree(data, item);
    return data;
  });
  return geographyPromise;
}

function readCustomItems() {
  try {
    const value = JSON.parse(localStorage.getItem(CUSTOM_KEY) || '[]');
    return Array.isArray(value) ? value : [];
  } catch { return []; }
}

function saveCustomItem(item) {
  const items = readCustomItems();
  if (!items.some(existing => levels.every(level => existing[level] === item[level]))) items.push(item);
  localStorage.setItem(CUSTOM_KEY, JSON.stringify(items));
}

function addToTree(data, item) {
  let province = data.provinces.find(node => node.province === item.province);
  if (!province) {
    province = { province: item.province, districts: [] };
    data.provinces.push(province);
  }
  if (!item.district) return;
  let district = province.districts.find(node => node.district === item.district);
  if (!district) {
    district = { district: item.district, llgs: [] };
    province.districts.push(district);
  }
  if (!item.llg) return;
  let llg = district.llgs.find(node => node.llg === item.llg);
  if (!llg) {
    llg = { llg: item.llg, wards: [] };
    district.llgs.push(llg);
  }
  if (item.ward && !llg.wards.some(node => node.ward === item.ward)) {
    llg.wards.push({ ward: item.ward, wardNumber: null });
  }
}

function option(label, value = '') {
  const item = document.createElement('option');
  item.value = value;
  item.textContent = label;
  return item;
}

function replaceOptions(select, values, placeholder) {
  select.replaceChildren(option(placeholder));
  for (const value of [...new Set(values)].sort((a, b) => a.localeCompare(b))) {
    select.append(option(value, value));
  }
  select.append(option(`＋ Add a ${select.dataset.level}…`, ADD_VALUE));
  select.value = '';
  select.disabled = false;
}

function clearOptions(select, placeholder) {
  select.replaceChildren(option(placeholder));
  select.disabled = true;
}

function childrenFor(data, path, level) {
  if (level === 'province') return data.provinces.map(item => item.province);
  const province = data.provinces.find(item => item.province === path.province);
  if (level === 'district') return (province?.districts || []).map(item => item.district);
  const district = province?.districts.find(item => item.district === path.district);
  if (level === 'llg') return (district?.llgs || []).map(item => item.llg);
  const llg = district?.llgs.find(item => item.llg === path.llg);
  return (llg?.wards || []).map(item => item.ward);
}

export async function setupGeography(form) {
  const geography = await getGeography();
  const selects = Object.fromEntries(levels.map(level => [level, form.elements.namedItem(level)]));
  const path = { province: '', district: '', llg: '', ward: '' };
  let addBox;

  for (const level of levels) {
    const select = selects[level];
    select.dataset.level = level;
    select.setAttribute('aria-label', `Select ${level}`);
  }
  replaceOptions(selects.province, childrenFor(geography, path, 'province'), 'Select province');
  clearOptions(selects.district, 'Select district');
  clearOptions(selects.llg, 'Select LLG');
  clearOptions(selects.ward, 'Select ward');

  function closeAddBox() {
    addBox?.remove();
    addBox = null;
  }
  function renderChildrenFrom(level) {
    const index = levels.indexOf(level);
    for (let i = index + 1; i < levels.length; i++) {
      path[levels[i]] = '';
      clearOptions(selects[levels[i]], `Select ${levels[i] === 'llg' ? 'LLG' : levels[i]}`);
    }
    if (index < levels.length - 1) {
      const next = levels[index + 1];
      if (path[level]) replaceOptions(selects[next], childrenFor(geography, path, next), `Select ${next === 'llg' ? 'LLG' : next}`);
      else clearOptions(selects[next], `Select ${next === 'llg' ? 'LLG' : next}`);
    }
  }
  function openAddBox(level) {
    closeAddBox();
    const select = selects[level];
    addBox = document.createElement('div');
    addBox.className = 'geo-add';
    const input = document.createElement('input');
    input.type = 'text';
    input.maxLength = 100;
    input.required = true;
    input.setAttribute('aria-label', prompts[level]);
    input.placeholder = prompts[level];
    const save = document.createElement('button');
    save.type = 'button';
    save.textContent = 'Add to list';
    const cancel = document.createElement('button');
    cancel.type = 'button';
    cancel.textContent = 'Cancel';
    addBox.append(input, save, cancel);
    select.insertAdjacentElement('afterend', addBox);
    input.focus();
    save.addEventListener('click', () => {
      const value = input.value.trim();
      if (!value) { input.focus(); return; }
      if (childrenFor(geography, path, level).some(name => name.toLocaleLowerCase() === value.toLocaleLowerCase())) {
        replaceOptions(select, childrenFor(geography, path, level), `Select ${level === 'llg' ? 'LLG' : level}`);
        select.value = childrenFor(geography, path, level).find(name => name.toLocaleLowerCase() === value.toLocaleLowerCase());
        path[level] = select.value;
        renderChildrenFrom(level);
        closeAddBox();
        return;
      }
      path[level] = value;
      const item = Object.fromEntries(levels.map(key => [key, path[key] || '']));
      addToTree(geography, item);
      saveCustomItem(item);
      replaceOptions(select, childrenFor(geography, path, level === 'province' ? 'province' : level), `Select ${level === 'llg' ? 'LLG' : level}`);
      select.value = value;
      renderChildrenFrom(level);
      closeAddBox();
      if(form.id==='grantForm')select.dispatchEvent(new Event('change'));
    });
    cancel.addEventListener('click', () => {
      select.value = path[level];
      closeAddBox();
    });
    input.addEventListener('keydown', event => {
      if (event.key === 'Enter') { event.preventDefault(); save.click(); }
      if (event.key === 'Escape') cancel.click();
    });
  }

  for (const level of levels) {
    selects[level].addEventListener('change', event => {
      const select = event.currentTarget;
      if (select.value === ADD_VALUE) {
        select.value = path[level];
        openAddBox(level);
        return;
      }
      path[level] = select.value;
      closeAddBox();
      renderChildrenFrom(level);
    });
  }
  form.addEventListener('reset', () => queueMicrotask(() => {
    for (const level of levels) path[level] = '';
    selects.province.value = '';
    renderChildrenFrom('province');
  }));

  return {
    async setValues(values) {
      const areaPath = Object.fromEntries(levels.map(level => [level, values[level] || '']));
      if (areaPath.province && areaPath.district && areaPath.llg) {
        addToTree(geography, areaPath);
        saveCustomItem(areaPath);
      }
      for (const level of levels) {
        const select = selects[level];
        const parentReady = level === 'province' || !!path[levels[levels.indexOf(level) - 1]];
        if (!parentReady) {
          path[level] = '';
          clearOptions(select, `Select ${level === 'llg' ? 'LLG' : level}`);
          continue;
        }
        const limited=level==='ward' && form.id==='personForm' && Array.isArray(values.wards);
        const items=limited?values.wards:childrenFor(geography,path,level);
        replaceOptions(select, items, `Select ${level === 'llg' ? 'LLG' : level}`);
        if(limited)select.querySelector('option[value="'+ADD_VALUE+'"]')?.remove();
        select.value = values[level] || '';
        path[level] = select.value;
      }
    }
  };
}

export async function setupGeographyForms(forms) {
  return Promise.all(forms.map(async form => [form.id, await setupGeography(form)]));
}
