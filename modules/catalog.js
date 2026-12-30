/* Indexed, read-only catalog access with ranked Arabic search. */
window.Waraqa = window.Waraqa || {};
Waraqa.fileUrl = path => path.startsWith('/api/contributions?')
  ? path
  : path.split('/').map(encodeURIComponent).join('/');

Waraqa.Catalog = class {
  constructor(data) {
    this.data = data;
    this.byId = new Map();
    this.byTopic = new Map(data.topics.map(topic => [topic.id, []]));
    this.topicById = new Map(data.topics.map(topic => [topic.id, topic]));
    this.byPath = new Map();
    this.topicMeta = new Map();

    const norm = Waraqa.Utils ? Waraqa.Utils.norm : (s => String(s ?? '').toLowerCase());
    const classify = Waraqa.Utils ? Waraqa.Utils.classifyTopic : (() => ({ id: 'general', label: 'عامة', icon: '' }));

    for (const file of data.files) {
      file.search = norm([file.subject, file.title, file.caption, file.originalName, file.yearLabel, file.kind].join(' '));
      file.titleNorm = norm(file.title);
      this.byId.set(file.id, file);
      if (!this.byTopic.has(file.topicId)) this.byTopic.set(file.topicId, []);
      this.byTopic.get(file.topicId).push(file);
      this.byPath.set(Waraqa.fileUrl(file.path), file);
    }

    for (const topic of data.topics) {
      const files = this.byTopic.get(topic.id) || [];
      const years = files.map(f => f.year).filter(Boolean);
      const category = classify(topic);
      this.topicMeta.set(topic.id, {
        nameNorm: norm(topic.name),
        category,
        minYear: years.length ? Math.min(...years) : null,
        maxYear: years.length ? Math.max(...years) : null,
        hasPdf: files.some(f => f.type === 'pdf'),
        hasImg: files.some(f => f.type === 'image'),
        hasArc: files.some(f => f.type === 'archive')
      });
    }
  }

  files(topicId) { return topicId ? (this.byTopic.get(topicId) || []) : this.data.files; }
  file(id) { return this.byId.get(id); }
  topic(id) { return this.topicById.get(id) || null; }
  meta(topicId) { return this.topicMeta.get(topicId); }
  recent(ids, limit = 6) { return ids.map(id => this.byId.get(id)).filter(Boolean).slice(0, limit); }

  searchTopics(words, limit = 6) {
    if (!words.length) return this.data.topics.slice(0, limit);
    return this.data.topics
      .filter(t => words.every(w => this.topicMeta.get(t.id).nameNorm.includes(w)))
      .sort((a, b) => {
        const aStarts = this.topicMeta.get(a.id).nameNorm.startsWith(words[0]) ? 0 : 1;
        const bStarts = this.topicMeta.get(b.id).nameNorm.startsWith(words[0]) ? 0 : 1;
        return aStarts - bStarts || a.name.localeCompare(b.name, 'ar');
      })
      .slice(0, limit);
  }

  searchFiles(words, limit = 14) {
    if (!words.length) return [];
    const scored = [];
    for (const f of this.data.files) {
      if (!words.every(w => f.search.includes(w))) continue;
      let score = 0;
      if (words.every(w => f.titleNorm.includes(w))) score += 3;
      if (f.year) score += f.year / 10000;
      scored.push({ f, score });
    }
    scored.sort((a, b) => b.score - a.score || a.f.title.localeCompare(b.f.title, 'ar'));
    return scored.slice(0, limit).map(x => x.f);
  }
};
