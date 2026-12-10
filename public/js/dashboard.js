const state = {
  stack: [],
  rootName: null,
};

const el = {
  breadcrumbs: document.getElementById('breadcrumbs'),
  folders: document.getElementById('folders'),
  files: document.getElementById('files'),
  stateMsg: document.getElementById('state-msg'),
  spinner: document.getElementById('spinner'),
  state: document.getElementById('state'),
  connectBtn: document.getElementById('connect-btn'),
  lightbox: document.getElementById('lightbox'),
  lightboxBody: document.getElementById('lightbox-body'),
  lightboxClose: document.getElementById('lightbox-close'),
};

function showLoading(msg) {
  el.state.hidden = false;
  el.spinner.hidden = false;
  el.stateMsg.textContent = msg || 'Loading…';
  el.folders.hidden = true;
  el.files.hidden = true;
}

function hideLoading() {
  el.state.hidden = true;
  el.spinner.hidden = true;
  el.folders.hidden = false;
  el.files.hidden = false;
}

function renderBreadcrumbs() {
  el.breadcrumbs.innerHTML = '';
  const home = document.createElement('button');
  home.className = 'crumb';
  home.textContent = state.rootName || 'My Drive';
  home.addEventListener('click', goToRoot);
  el.breadcrumbs.appendChild(home);

  state.stack.forEach((s, i) => {
    const sep = document.createElement('span');
    sep.className = 'sep';
    sep.textContent = '/';
    el.breadcrumbs.appendChild(sep);

    const b = document.createElement('button');
    b.className = 'crumb';
    b.textContent = s.name;
    b.addEventListener('click', () => {
      state.stack = state.stack.slice(0, i + 1);
      loadFolder();
    });
    el.breadcrumbs.appendChild(b);
  });
}

function mediaType(mimeType) {
  if (mimeType.startsWith('image/')) return 'image';
  if (mimeType.startsWith('video/')) return 'video';
  if (mimeType.startsWith('audio/')) return 'audio';
  return 'other';
}

function renderFolder(f) {
  const card = document.createElement('button');
  card.className = 'card folder';
  const icon = document.createElement('span');
  icon.className = 'folder-icon';
  icon.textContent = '▸';
  const name = document.createElement('span');
  name.className = 'name';
  name.textContent = f.name;
  card.appendChild(icon);
  card.appendChild(name);
  card.addEventListener('click', () => {
    state.stack.push({ id: f.id, name: f.name });
    loadFolder();
  });
  return card;
}

function renderFile(f) {
  const type = mediaType(f.mimeType);
  const card = document.createElement('button');
  card.className = `card file ${type}`;

  if (type === 'image' || type === 'video') {
    const thumb = document.createElement('img');
    thumb.className = 'thumb';
    thumb.src = `/api/media?id=${encodeURIComponent(f.id)}`;
    thumb.alt = f.name;
    thumb.loading = 'lazy';
    card.appendChild(thumb);
  } else {
    const icon = document.createElement('span');
    icon.className = 'file-icon';
    icon.textContent = type === 'audio' ? '♪' : '⬇';
    card.appendChild(icon);
  }

  const name = document.createElement('span');
  name.className = 'name';
  name.textContent = f.name;
  card.appendChild(name);

  card.addEventListener('click', () => openFile(f, type));
  return card;
}

function openFile(f, type) {
  if (type === 'image' || type === 'video' || type === 'audio') {
    openLightbox(f, type);
  } else if (f.webViewLink) {
    window.open(f.webViewLink, '_blank', 'noopener');
  }
}

function openLightbox(f, type) {
  el.lightboxBody.innerHTML = '';
  const url = `/api/media?id=${encodeURIComponent(f.id)}`;
  let node;
  if (type === 'image') {
    node = document.createElement('img');
  } else if (type === 'video') {
    node = document.createElement('video');
    node.controls = true;
    node.autoplay = true;
  } else {
    node = document.createElement('audio');
    node.controls = true;
    node.autoplay = true;
  }
  node.src = url;
  el.lightboxBody.appendChild(node);

  const caption = document.createElement('p');
  caption.className = 'lightbox-caption';
  caption.textContent = f.name;
  el.lightboxBody.appendChild(caption);

  el.lightbox.hidden = false;
}

async function api(url) {
  const res = await fetch(url);
  if (res.status === 401) {
    let data = null;
    try {
      data = await res.json();
    } catch (e) {
      data = null;
    }
    if (data && data.error === 'Not logged in') {
      location.replace('/index.html');
      throw new Error('redirecting');
    }
    el.connectBtn.hidden = false;
    throw new Error(data && data.error ? data.error : 'Google not connected');
  }
  if (!res.ok) {
    throw new Error(`Error ${res.status}`);
  }
  return res.json();
}

async function loadFolder() {
  showLoading();
  const id = state.stack.length ? state.stack[state.stack.length - 1].id : 'root';
  try {
    const data = await api(`/api/drive?id=${encodeURIComponent(id)}`);
    el.connectBtn.hidden = true;
    if (data.root) {
      state.rootName = data.root.name;
    }
    renderBreadcrumbs();
    el.folders.innerHTML = '';
    el.files.innerHTML = '';

    if (!data.folders.length && !data.files.length) {
      el.state.hidden = false;
      el.spinner.hidden = true;
      el.stateMsg.textContent = 'This folder is empty.';
      el.folders.hidden = true;
      el.files.hidden = true;
      return;
    }

    data.folders.forEach((f) => el.folders.appendChild(renderFolder(f)));
    data.files.forEach((f) => el.files.appendChild(renderFile(f)));
    hideLoading();
  } catch (e) {
    if (e.message === 'redirecting') return;
    el.spinner.hidden = true;
    el.state.hidden = false;
    el.stateMsg.textContent = e.message || 'Something went wrong.';
    el.folders.hidden = true;
    el.files.hidden = true;
  }
}

function goToRoot() {
  state.stack = [];
  loadFolder();
}

el.connectBtn.addEventListener('click', () => {
  location.href = '/api/auth';
});

el.lightboxClose.addEventListener('click', () => {
  el.lightbox.hidden = true;
  el.lightboxBody.innerHTML = '';
});

el.lightbox.addEventListener('click', (e) => {
  if (e.target === el.lightbox) {
    el.lightbox.hidden = true;
    el.lightboxBody.innerHTML = '';
  }
});

loadFolder();
