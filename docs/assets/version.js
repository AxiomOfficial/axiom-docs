(() => {
  const script = document.currentScript;
  const root = new URL('../', script.src);
  const toggle = document.createElement('button');
  toggle.textContent = 'Light / dark'; toggle.className = 'axiom-theme';
  toggle.onclick = () => {document.documentElement.classList.toggle('axiom-dark');localStorage.setItem('axiom-dark',document.documentElement.classList.contains('axiom-dark')?'1':'0');};
  if (localStorage.getItem('axiom-dark') === '1') document.documentElement.classList.add('axiom-dark');
  document.body.append(toggle);
  fetch(new URL('versions.json',root)).then(r=>r.json()).then(data=>{
    const select=document.createElement('select');select.setAttribute('aria-label','Documentation version');select.className='axiom-version';
    const current=location.pathname.slice(root.pathname.length).split('/')[0];
    for (const version of data.versions) {const option=document.createElement('option');option.value=version;option.textContent=version;option.selected=current===version;select.append(option);}
    select.onchange=()=>{location.href=new URL(select.value+'/',root).href;};document.body.append(select);
  }).catch(()=>{});
  document.querySelectorAll('pre > code').forEach(code=>{const button=document.createElement('button');button.textContent='Copy';button.className='axiom-copy';button.onclick=async()=>{try {await navigator.clipboard.writeText(code.textContent);button.textContent='Copied';}catch {button.textContent='Select code to copy';}};code.parentElement.prepend(button);});
})();
