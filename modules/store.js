/* Centralized state, persistence bindings, filtering, sorting, and hash routing. */
window.Waraqa = window.Waraqa || {};

Waraqa.Store = (() => {
  const Progress = Waraqa.Progress;
  const defaultSort = () => 'newest';

  const store = {
    catalog: window.CATALOG,
    index: null,
    favorites: new Set(Progress.read('waraqa-favorites', [])),
    done: new Set(Progress.read('waraqa-done', [])),
    recent: Progress.read('waraqa-recent', []),
    viewMode: Progress.read('waraqa-view-mode', 'grid'),
    dirFilter: 'all',
    state: {
      view: 'subjects',
      subject: null,
      type: 'all',
      q: '',
      year: '',
      kind: '',
      sort: defaultSort(),
      page: 1
    },
    filtered: []
  };

  function setCatalog(data) {
    store.catalog = data;
    store.index = new Waraqa.Catalog(data);
    return store.index;
  }

  function reloadProgress() {
    store.favorites = new Set(Progress.read('waraqa-favorites', []));
    store.done = new Set(Progress.read('waraqa-done', []));
    store.recent = Progress.read('waraqa-recent', []);
    store.viewMode = Progress.read('waraqa-view-mode', 'grid');
  }

  function toggleFav(id) {
    store.favorites.has(id) ? store.favorites.delete(id) : store.favorites.add(id);
    Progress.write('waraqa-favorites', [...store.favorites]);
    return store.favorites.has(id);
  }

  function toggleDone(id) {
    store.done.has(id) ? store.done.delete(id) : store.done.add(id);
    Progress.write('waraqa-done', [...store.done]);
    return store.done.has(id);
  }

  function recordRecent(id) {
    store.recent = [id, ...store.recent.filter(x => x !== id)].slice(0, 100);
    Progress.write('waraqa-recent', store.recent);
  }

  function setViewMode(mode) {
    store.viewMode = mode === 'list' ? 'list' : 'grid';
    Progress.write('waraqa-view-mode', store.viewMode);
  }

  function parseHash(hash) {
    const parts = (hash || '').replace(/^#\/?/, '').split('/');
    const topic = parts[0] === 'subject' ? store.index.topic(Number(parts[1])) : null;
    store.state = {
      view: topic ? 'all' : (['favorites', 'done', 'recent', 'review'].includes(parts[0]) ? parts[0] : 'subjects'),
      subject: topic?.id || null,
      type: 'all',
      q: '',
      year: '',
      kind: '',
      sort: defaultSort(),
      page: 1
    };
    return store.state;
  }

  function resetFilters() {
    store.state = {
      ...store.state,
      type: 'all',
      q: '',
      year: '',
      kind: '',
      sort: defaultSort(),
      page: 1
    };
  }

  function computeFiltered() {
    const { state } = store;
    const words = Waraqa.Utils.norm(state.q).split(' ').filter(Boolean);
    const list = store.index.files(state.subject).filter(f =>
      (!state.subject || f.topicId === state.subject) &&
      (state.type === 'all' || f.type === state.type) &&
      (!state.year || (state.year === 'unknown' ? !f.year : f.year === Number(state.year))) &&
      (!state.kind || f.kind === state.kind) &&
      (state.view !== 'favorites' || store.favorites.has(f.id)) &&
      (state.view !== 'done' || store.done.has(f.id)) &&
      (state.view !== 'recent' || store.recent.includes(f.id)) &&
      (state.view !== 'review' || !f.year) &&
      words.every(w => f.search.includes(w))
    );

    list.sort((a, b) => {
      if (state.view === 'recent') return store.recent.indexOf(a.id) - store.recent.indexOf(b.id);
      if (state.sort === 'name') return a.title.localeCompare(b.title, 'ar');
      if (state.sort === 'added') return (b.date || '').localeCompare(a.date || '') || b.id - a.id;
      const ay = a.year ?? (state.sort === 'oldest' ? 9999 : -1);
      const by = b.year ?? (state.sort === 'oldest' ? 9999 : -1);
      return (state.sort === 'oldest' ? ay - by : by - ay) || a.title.localeCompare(b.title, 'ar') || a.id - b.id;
    });

    store.filtered = list;
    return { list, words };
  }

  return {
    data: store,
    defaultSort,
    setCatalog,
    reloadProgress,
    toggleFav,
    toggleDone,
    recordRecent,
    setViewMode,
    parseHash,
    resetFilters,
    computeFiltered
  };
})();
