const root = document.documentElement;

// Light and dark. The page head sets the first value.
const system = matchMedia('(prefers-color-scheme: dark)');
const setTheme = name => {
  root.dataset.theme = name;
  dispatchEvent(new Event('themechange'));
};
document.querySelector('.theme').addEventListener('click', () => {
  const name = root.dataset.theme === 'dark' ? 'light' : 'dark';
  try { localStorage.setItem('theme', name); } catch {}
  setTheme(name);
});
system.addEventListener('change', () => {
  let choice;
  try { choice = localStorage.getItem('theme'); } catch {}
  if (!choice) setTheme(system.matches ? 'dark' : 'light');
});

// Search. The text of all posts comes from search.json, which loads when the search opens.
const search = document.getElementById('search');
const input = search.querySelector('input');
const status = search.querySelector('[role=status]');
const list = search.querySelector('ul');
const ids = /(?:, )?((?:CVE-\d{4}|ZDI-CAN)-\d+)/g;
let posts;

const load = () => {
  posts = posts || fetch(search.dataset.index).then(answer => answer.json()).then(all => all.map(post => ({
    url: post.url,
    title: post.title.replace(ids, '').replace(/ \(\)/, '').replace(/^: /, '').replace(/ -- /g, ' – '),
    about: [...post.categories || [], ...post.title.match(ids) || []].map(text => text.replace(', ', '')),
    names: `${post.title} ${[...post.categories || [], ...post.tags || []].join(' ')}`.toLowerCase(),
    text: post.content.replace(/\s+/g, ' ')
  })));
  posts.catch(() => { posts = null; });
  return posts;
};

const element = (name, className, text) => {
  const item = document.createElement(name);
  if (className) item.className = className;
  if (text) item.textContent = text;
  return item;
};

// The part of the text around the first of the words, with the words marked
const part = (text, words) => {
  const places = words.map(word => text.toLowerCase().indexOf(word)).filter(place => place >= 0);
  let start = Math.max(0, Math.min(...places, text.length) - 60);
  if (!places.length) start = 0;
  if (start) start = text.indexOf(' ', start) + 1;
  const line = element('p');
  const pattern = new RegExp(`(${words.map(word => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`, 'gi');
  text.slice(start, start + 170).replace(/\s\S*$/, '').split(pattern).forEach((piece, number) => {
    line.append(number % 2 ? element('mark', '', piece) : piece);
  });
  if (start) line.prepend('… ');
  line.append(' …');
  return line;
};

const find = async () => {
  const query = input.value;
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const all = words.length ? await load().catch(() => null) : [];
  if (query !== input.value) return;
  if (!all) { status.textContent = 'The search data did not load. Try again.'; return; }
  const found = all.map(post => {
    const text = post.text.toLowerCase();
    if (!words.every(word => post.names.includes(word) || text.includes(word))) return null;
    // A word in the title or in a tag counts more than a word in the text.
    const score = words.reduce((sum, word) => sum + (post.title.toLowerCase().includes(word) ? 1000 : 0)
      + (post.names.includes(word) ? 200 : 0) + Math.min(text.split(word).length - 1, 100), 0);
    return { post, score };
  }).filter(Boolean).sort((a, b) => b.score - a.score);
  status.textContent = words.length ? found.length === 1 ? '1 post' : `${found.length || 'No'} posts` : '';
  list.replaceChildren(...found.map(({ post }) => {
    const link = element('a');
    link.href = post.url;
    link.append(element('strong', '', post.title), element('small', '', post.about.join(' · ')), part(post.text, words));
    const item = element('li');
    item.append(link);
    return item;
  }));
  search.scrollTop = 0;
};

const open = () => { search.showModal(); input.select(); load(); };
document.querySelector('[data-open=search]').addEventListener('click', open);
addEventListener('keydown', event => {
  const typing = event.target.closest?.('input, textarea, [contenteditable]');
  if (event.key === '/' && !typing && !event.metaKey && !event.ctrlKey && !event.altKey) { event.preventDefault(); open(); }
});
search.addEventListener('click', event => { if (event.target === search) search.close(); });
search.querySelector('form').addEventListener('submit', event => {
  event.preventDefault();
  list.querySelector('a')?.click();
});
input.addEventListener('input', find);

// Mark the part of the post that the reader sees in the contents list
const contents = document.querySelector('.contents');
if (contents) {
  const links = new Map([...contents.querySelectorAll('a')].map(link => [decodeURIComponent(link.hash.slice(1)), link]));
  const heads = [...links.keys()].map(id => document.getElementById(id)).filter(Boolean);
  let current;
  const mark = () => {
    const link = links.get(heads.findLast(head => head.getBoundingClientRect().top < innerHeight / 4)?.id);
    if (link === current) return;
    current?.removeAttribute('aria-current');
    link?.setAttribute('aria-current', 'true');
    current = link;
    contents.scrollTop = link ? link.offsetTop - contents.clientHeight / 2 : 0;
  };
  addEventListener('scroll', mark, { passive: true });
  mark();
}

// A Copy button on each block of code
document.querySelectorAll('.text pre:not(.mermaid)').forEach(block => {
  const button = element('button', '', 'Copy');
  button.type = 'button';
  button.addEventListener('click', async () => {
    await navigator.clipboard.writeText(block.textContent);
    button.textContent = 'Copied';
    setTimeout(() => { button.textContent = 'Copy'; }, 1500);
  });
  const frame = element('div', 'code');
  block.replaceWith(frame);
  frame.append(block, button);
});

// Diagrams
if (window.mermaid) {
  const diagrams = [...document.querySelectorAll('.mermaid')].map(box => ({ box, text: box.textContent }));
  const draw = () => {
    diagrams.forEach(({ box, text }) => { box.textContent = text; box.removeAttribute('data-processed'); });
    mermaid.initialize({ startOnLoad: false, theme: root.dataset.theme === 'dark' ? 'dark' : 'default' });
    mermaid.run();
  };
  addEventListener('themechange', draw);
  draw();
}
